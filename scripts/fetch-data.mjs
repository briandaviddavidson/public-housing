#!/usr/bin/env node
// Downloads the raw HUD data behind the story into data/raw/.
//
// Idempotent: every file and every API page is cached on disk, so a rerun only
// fetches what is missing. Pass --refresh to re-download the ArcGIS layers
// (they update quarterly); Picture files are year-stamped and never change.
//
// Sources (see data/SOURCES.md):
//   1. HUD eGIS "Public Housing Buildings" feature layer (ArcGIS REST)
//   2. HUD eGIS "Public Housing Developments" feature layer (ArcGIS REST)
//   3. HUD USER "Picture of Subsidized Households" summary files, discovered
//      from the dataset page so new years are picked up automatically.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data', 'raw');
const UA = 'public-housing-data-story/0.1 (+https://briandaviddavidson.com/public-housing/)';
const REFRESH = process.argv.includes('--refresh');

const ARCGIS_BASE = 'https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services';

// Only the fields the story uses. This keeps the raw cache small and leaves out
// the housing-agency staff phone numbers and emails the layers also carry.
const COMMON_FIELDS = [
  'OBJECTID', 'PARTICIPANT_CODE', 'FORMAL_PARTICIPANT_NAME', 'DEVELOPMENT_CODE', 'PROJECT_NAME',
  'TOTAL_DWELLING_UNITS', 'ACC_UNITS', 'TOTAL_OCCUPIED', 'REGULAR_VACANT', 'TOTAL_UNITS', 'PCT_OCCUPIED',
  'NUMBER_REPORTED', 'PCT_REPORTED', 'PEOPLE_TOTAL', 'PEOPLE_PER_UNIT', 'RENT_PER_MONTH', 'SPENDING_PER_MONTH',
  'HH_INCOME', 'PCT_MEDIAN', 'PCT_LT30_MEDIAN', 'PCT_AGE62PLUS', 'PCT_DISABLED_ALL', 'CHLDRN_MBR_CNT',
  'MONTHS_WAITING', 'MONTHS_FROM_MOVEIN', 'PCT_BED1', 'PCT_BED2', 'PCT_BED3',
  'STD_ADDR', 'STD_CITY', 'STD_ST', 'STD_ZIP5', 'STATE2KX', 'CURCNTY_NM', 'PLACE_NM2KX', 'CBSA_NM',
  'LAT', 'LON', 'LVL2KX', 'LAST_UPDT_DTTM', 'PHA_TOTAL_UNITS',
];

const LAYERS = [
  {
    name: 'buildings',
    url: `${ARCGIS_BASE}/Public_Housing_Buildings/FeatureServer/0`,
    fields: [
      ...COMMON_FIELDS, 'BUILDING_NAME', 'BUILDING_NUMBER', 'BUILDING_TYPE_CODE',
      'BUILDING_STATUS_TYPE_CODE', 'NATIONAL_BLDG_ID', 'CONSTRUCT_DATE', 'DOFA_ACTUAL_DT',
      'RAD_CHAP_INDR', 'RAD_TYPE',
    ],
  },
  {
    name: 'developments',
    url: `${ARCGIS_BASE}/Public_Housing_Developments/FeatureServer/0`,
    fields: [...COMMON_FIELDS, 'SCATTERED_SITE_IND', 'PD_STATUS_TYPE_CODE'],
  },
];

const PICTURE_PAGE = 'https://www.huduser.gov/portal/datasets/assthsg.html';
// Summary levels to keep. Project files are only needed for the latest year.
const PICTURE_LEVELS = /(^|\/)(US|STATE|PHA)_\d{4}|\/\d{4}_(us|state|pha)\.xlsx$/i;
const PICTURE_PROJECT = /(^|\/)PROJECT_\d{4}/i;
// Legacy editions (1977, 1993, 1996-98, 2000) ship as zips with fixed URLs.
const PICTURE_LEGACY = [
  'https://www.huduser.gov/portal/datasets/assthsg/pic77.zip',
  'https://www.huduser.gov/portal/datasets/assthsg/pic77doc.txt',
  'https://www.huduser.gov/portal/sites/default/files/zip/hud1.zip',
  'https://www.huduser.gov/portal/datasets/assthsg/statedata96/HUD2US1.zip',
  'https://www.huduser.gov/portal/datasets/assthsg/statedata97/HUD3US1.zip',
  'https://www.huduser.gov/portal/datasets/assthsg/statedata98/HUD4US1.zip',
  'https://www.huduser.gov/portal/picture2000/all_pha_2000.zip',
];

const log = (...a) => console.log('[fetch]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exists = (p) => fs.access(p).then(() => true, () => false);

async function get(url, { attempts = 4, as = 'json' } = {}) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      if (as === 'json') return await res.json();
      // huduser.gov answers scripted clients with 200 and an empty body, so an
      // empty response is a failure, never a valid file.
      if (as === 'text') {
        const t = await res.text();
        if (!t.length) throw new Error(`empty body for ${url}`);
        return t;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length) throw new Error(`empty body for ${url}`);
      return buf;
    } catch (err) {
      lastErr = err;
      await sleep(1000 * 2 ** i);
    }
  }
  throw lastErr;
}

async function fetchLayer({ name, url, fields }) {
  const dir = path.join(RAW, 'arcgis', name);
  if (REFRESH) await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });

  const meta = await get(`${url}?f=json`);
  const pageSize = Math.min(meta.maxRecordCount || 1000, 2000);
  const { count } = await get(`${url}/query?where=1%3D1&returnCountOnly=true&f=json`);
  await fs.writeFile(
    path.join(dir, '_meta.json'),
    JSON.stringify({
      url, retrievedAt: new Date().toISOString(), count, pageSize,
      lastEditDate: meta.editingInfo?.lastEditDate ?? null,
      dataLastEditDate: meta.editingInfo?.dataLastEditDate ?? null,
      description: meta.description,
    }, null, 2),
  );
  log(`${name}: ${count} records, ${pageSize} per page`);

  let fetched = 0;
  for (let offset = 0, page = 0; offset < count; offset += pageSize, page++) {
    const file = path.join(dir, `page-${String(page).padStart(4, '0')}.json`);
    if (await exists(file)) { fetched += pageSize; continue; }
    const params = new URLSearchParams({
      where: '1=1',
      outFields: fields.join(','),
      returnGeometry: 'false',
      orderByFields: 'OBJECTID ASC',
      resultOffset: String(offset),
      resultRecordCount: String(pageSize),
      f: 'json',
    });
    const body = await get(`${url}/query?${params}`);
    if (body.error) throw new Error(`${name} page ${page}: ${JSON.stringify(body.error)}`);
    await fs.writeFile(file, JSON.stringify(body.features.map((f) => f.attributes)));
    fetched += body.features.length;
    if (page % 10 === 0) log(`${name}: page ${page} (${Math.min(fetched, count)}/${count})`);
    await sleep(250); // be polite to HUD's server
  }
}

async function fetchPicture() {
  const dir = path.join(RAW, 'picture');
  await fs.mkdir(dir, { recursive: true });

  const html = await get(PICTURE_PAGE, { as: 'text' });
  await fs.writeFile(path.join(dir, '_page.html'), html);
  const links = [...new Set(
    [...html.matchAll(/href="([^"]+\.xlsx)"/gi)].map((m) => new URL(m[1], PICTURE_PAGE).href),
  )];
  const years = links.map((u) => +(u.match(/(\d{4})/g) || []).find((y) => +y > 1990 && +y < 2100)).filter(Boolean);
  const latest = Math.max(...years);
  log(`Picture: ${links.length} xlsx links on the page, latest year ${latest}`);

  const wanted = links.filter((u) => {
    const file = new URL(u).pathname;
    if (PICTURE_LEVELS.test(file)) return true;
    return PICTURE_PROJECT.test(file) && file.includes(String(latest));
  });

  for (const url of [...wanted, ...PICTURE_LEGACY]) {
    const u = new URL(url);
    // Keep the folder for the 2004-2008 files (/picture2008/2008_us.xlsx) so names stay unique.
    const name = u.pathname.replace(/^\/(portal\/)?/, '').replace(/\//g, '__');
    const file = path.join(dir, name);
    if (await exists(file)) continue;
    try {
      const buf = await get(url, { as: 'buffer' });
      await fs.writeFile(file, buf);
      log(`Picture: saved ${name} (${(buf.length / 1e6).toFixed(1)} MB)`);
    } catch (err) {
      // Logged, not fatal: transform reports any missing year in the quality report.
      log(`Picture: FAILED ${url}: ${err.message}`);
      await fs.appendFile(path.join(dir, '_failures.log'), `${new Date().toISOString()} ${url} ${err.message}\n`);
    }
    await sleep(250);
  }
  await fs.writeFile(path.join(dir, '_manifest.json'), JSON.stringify({ retrievedAt: new Date().toISOString(), latest, wanted, legacy: PICTURE_LEGACY }, null, 2));
}

for (const layer of LAYERS) await fetchLayer(layer);
try {
  await fetchPicture();
} catch (err) {
  // Expected today: huduser.gov blocks scripted downloads. The national series
  // is kept in data/extracts/ and refreshed with scripts/browser/picture-extract.js.
  log(`Picture: skipped (${err.message}). Use scripts/browser/picture-extract.js in a browser to refresh data/extracts/.`);
}
log('done');
