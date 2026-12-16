#!/usr/bin/env node
// Downloads county population from the Census Bureau's Population Estimates
// Program (PEP) into data/raw/census/. Plain CSV files, no API key.
// (The Census data API now requires a key for every request.)
//
//   - U.S. counties, newest vintage (finds the newest 2020-20XX folder)
//   - Puerto Rico municipios, same vintage (published separately)
//   - Vintage 2021 U.S. counties: the last release with Connecticut's 8 old
//     counties. The map's county outlines (us-atlas) still use those; newer
//     vintages report Connecticut by 9 planning regions.
// Cached: a file already on disk isn't downloaded again.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'data', 'raw', 'census');
const BASE = 'https://www2.census.gov/programs-surveys/popest/datasets';
const UA = 'public-housing-data-story/0.1 (+https://briandaviddavidson.com/housing/)';
const log = (...a) => console.log('[population]', ...a);
await fs.mkdir(DIR, { recursive: true });

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const text = await res.text();
  if (!text.length) throw new Error(`Empty response for ${url}`);
  return text;
}

async function save(url, name, mustStartWith) {
  const file = path.join(DIR, name);
  try { await fs.access(file); log(`${name}: cached`); return; } catch { /* download */ }
  const text = await get(url);
  if (!text.startsWith(mustStartWith)) throw new Error(`${url} didn't look like the expected CSV: ${text.slice(0, 120)}`);
  await fs.writeFile(file, text);
  log(`${name}: saved (${(text.length / 1e6).toFixed(1)} MB)`);
}

// Newest vintage folder, e.g. 2020-2025/.
const index = await get(`${BASE}/`);
const vintages = [...index.matchAll(/href="(2020-(20\d\d))\/"/g)].map((m) => +m[2]).sort((a, b) => b - a);
if (!vintages.length) throw new Error('No 2020-20XX vintage folders found on the Census site.');
let year = null;
for (const v of vintages) {
  try {
    await save(`${BASE}/2020-${v}/counties/totals/co-est${v}-alldata.csv`, `co-est${v}-alldata.csv`, 'SUMLEV');
    year = v;
    break;
  } catch (err) { log(`vintage ${v} counties not available (${err.message.slice(0, 80)})`); }
}
if (!year) throw new Error('No county population file could be downloaded.');
await save(`${BASE}/2020-${year}/puerto-rico/asrh/cc-est${year}-agesex-72.csv`, `cc-est${year}-agesex-72.csv`, 'SUMLEV');
await save(`${BASE}/2020-2021/counties/totals/co-est2021-alldata.csv`, 'co-est2021-alldata.csv', 'SUMLEV');
log(`done: vintage ${year} (July 1, ${year}), Connecticut from vintage 2021`);
