#!/usr/bin/env node
// Downloads county population (ACS 5-year, table B01003 total population) from
// the Census Bureau API into data/raw/census/. No key needed at this volume.
//
// Two vintages:
//   - the latest available 5-year release (tries the newest year first), and
//   - 2021, the last release that reported Connecticut's 8 old counties. The
//     map's county outlines (us-atlas) still use those; from 2022 the Census
//     reports Connecticut by 9 planning regions instead.
// Cached: a vintage already on disk isn't downloaded again.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'data', 'raw', 'census');
const UA = 'public-housing-data-story/0.1 (+https://briandaviddavidson.com/housing/)';
const log = (...a) => console.log('[population]', ...a);
await fs.mkdir(DIR, { recursive: true });

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const text = await res.text();
  if (!text.trim().startsWith('[')) throw new Error(`Unexpected response for ${url}: ${text.slice(0, 120)}`);
  return JSON.parse(text);
}

async function fetchYear(year) {
  const file = path.join(DIR, `acs5_${year}_county_population.json`);
  try { await fs.access(file); log(`${year}: cached`); return year; } catch { /* download */ }
  const base = `https://api.census.gov/data/${year}/acs/acs5?get=NAME,B01003_001E`;
  const rows = await getJson(`${base}&for=county:*`);
  // Puerto Rico's municipios are sometimes only returned when asked for by state.
  if (!rows.some((r) => r[2] === '72')) {
    const pr = await getJson(`${base}&for=county:*&in=state:72`);
    rows.push(...pr.slice(1));
  }
  await fs.writeFile(file, JSON.stringify({ year, source: base, retrievedAt: new Date().toISOString(), rows }));
  log(`${year}: saved ${rows.length - 1} counties`);
  return year;
}

let latest = null;
for (let y = new Date().getUTCFullYear() - 1; y >= 2021 && !latest; y--) {
  try { latest = await fetchYear(y); } catch (err) { log(`${y}: not available (${err.message.slice(0, 80)})`); }
}
if (!latest) throw new Error('No ACS 5-year county population release could be downloaded.');
if (latest !== 2021) await fetchYear(2021);
log(`done: latest ${latest}, Connecticut fallback 2021`);
