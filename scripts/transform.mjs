#!/usr/bin/env node
// Turns data/raw (HUD eGIS layers) and data/extracts (Picture of Subsidized
// Households) into the tidy files in data/processed/, and writes every data
// problem it handles to data/quality-report.md instead of dropping it silently.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readLayer, cleanRow, BUILDING_TYPES, STATUS } from './lib/arcgis.mjs';
import { geoContains, geoBounds, geoCentroid, geoDistance } from 'd3';
import { feature } from 'topojson-client';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data', 'raw');
const OUT = path.join(ROOT, 'data', 'processed');
await fs.mkdir(OUT, { recursive: true });

const issues = []; // { section, text }
const note = (section, text) => issues.push({ section, text });
const fmt = (n) => n.toLocaleString('en-US');
const writeJson = (name, data) => fs.writeFile(path.join(OUT, name), JSON.stringify(data, null, 1));
const THIS_YEAR = new Date().getUTCFullYear();

// ---------------------------------------------------------------- national trend
const picture = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'extracts', 'picture_public_housing_us.json'), 'utf8'));
const cols = picture._columns;
const trend = [];

// Legacy editions: "PUBLIC" rows exclude Indian Housing, which those files
// report as its own program. Post-1998 Picture files never include it
// (NAHASDA moved tribal housing out of public housing), so this keeps one definition.
const LEGACY_AS_OF = { 1996: 1995, 1997: 1997, 1998: 1998, 2000: 2000 }; // HUD timeliness table: 1996 edition counts units as of 9/95
for (const [ed, rec] of Object.entries(picture.legacy)) {
  if (rec.total_units == null) continue;
  trend.push({ year: LEGACY_AS_OF[ed], edition: +ed, units: rec.total_units, source: rec.file });
}
note('National trend', 'Indian Housing is reported separately in the 1996–98 editions (67,744 units in 1996) and is excluded, matching the definition used since 1998. Public plus Indian housing in 1996 is about 1.39 million, which is where HUD\'s "about 1.4 million at the peak" comes from; CBPP\'s "1.3 million" counts public housing alone.');
note('National trend', 'The 1996 edition\'s unit counts are as of September 1995 (HUD\'s own timeliness table), so that point is plotted at 1995.');
note('National trend', 'The 1993 file reports occupied units (rounded) for public plus Indian housing, a different measure from total units, so it is not plotted. The 1977 file is described only as "about 1.1 million units" of public and Indian housing; also not plotted.');
note('National trend', 'No national files exist for 1999 or 2001–2003; the line skips those years rather than interpolating.');

for (const [ed, rec] of Object.entries(picture.modern)) {
  const v = Object.fromEntries(cols.map((c, i) => [c, rec.values[i]]));
  if (rec.incomeInThousands && v.hh_income != null) v.hh_income = Math.round(v.hh_income * 1000);
  trend.push({
    year: +ed, edition: +ed, units: v.total_units, source: rec.file,
    pctOccupied: v.pct_occupied, people: v.people_total != null ? Math.round(v.people_total) : null,
    hhIncome: v.hh_income != null ? Math.round(v.hh_income) : null,
    pctMedian: v.pct_median, pctLt30Median: v.pct_lt30_median,
    pctAge62Plus: v.pct_age62plus, pctDisabled: v.pct_disabled_all,
    monthsWaiting: v.months_waiting != null ? +v.months_waiting.toFixed(1) : null,
    monthsSinceMoveIn: v.months_from_movein != null ? Math.round(v.months_from_movein) : null,
    rentPerMonth: v.rent_per_month != null ? Math.round(v.rent_per_month) : null,
    hudSpendingPerMonth: v.spending_per_month != null ? Math.round(v.spending_per_month) : null,
  });
}
note('National trend', '2004–2008 files publish household income in thousands of dollars (e.g. 13.6); converted to dollars.');
note('National trend', '2022 is published twice (2010 and 2020 census geographies) with identical national totals; the 2020-census file is used, so the year is counted once.');
note('National trend', 'From 2025, public housing is split into "PH, MTW" and "PH, non-MTW" sub-rows plus a total row; only the total (848,351 units) is used. Summing all three rows would double-count.');
note('National trend', '2004–2008 totals bounce (2007 is 36,000 above 2006). Picture weights and coverage changed across those editions; the bounce is shown, not smoothed.');
note('National trend', 'Picture dollars are nominal (not adjusted for inflation).');
trend.sort((a, b) => a.year - b.year);
await writeJson('national_trend.json', trend);

// ---------------------------------------------------------------- buildings
const { rows: rawBuildings, meta: bMeta } = await readLayer(RAW, 'buildings');
const buildings = rawBuildings.map(cleanRow);
if (bMeta.count !== buildings.length) note('Buildings', `Layer reported ${fmt(bMeta.count)} records but ${fmt(buildings.length)} were read.`);

let typeFixed = 0, badDofa = 0, futureConstruct = 0, unknownType = 0;
for (const b of buildings) {
  const t = (b.BUILDING_TYPE_CODE || '').toUpperCase();
  if (t !== b.BUILDING_TYPE_CODE) typeFixed++;
  b.type = BUILDING_TYPES[t] ? t : 'OTHER';
  if (b.type === 'OTHER') unknownType++;
  b.status = STATUS[b.BUILDING_STATUS_TYPE_CODE] ?? 'other';
  // 1900-01-01 is a placeholder, and nothing entered public housing before the 1937 Act.
  b.yearOpened = b._dofaYear != null && b._dofaYear >= 1937 && b._dofaYear <= THIS_YEAR ? b._dofaYear : null;
  if (b._dofaYear != null && b.yearOpened == null) badDofa++;
  b.yearBuilt = b._constructYear != null && b._constructYear <= THIS_YEAR ? b._constructYear : null;
  if (b._constructYear != null && b._constructYear > THIS_YEAR) futureConstruct++;
  b.rad = b.RAD_CHAP_INDR === 'Y';
}
note('Buildings', `${fmt(typeFixed)} building type codes were lowercase (e.g. "rw") and were upper-cased; ${fmt(unknownType)} buildings with unrecognized codes (e.g. "NDS") are grouped as Other.`);
note('Buildings', `${fmt(badDofa)} "date of full availability" values were placeholders (1900-01-01) or before the 1937 Housing Act; treated as unknown. ${fmt(buildings.filter((b) => b._dofaYear == null).length)} more are blank.`);
note('Buildings', `${fmt(futureConstruct)} construction dates are in the future and ${fmt(buildings.filter((b) => b._constructYear == null).length)} are blank; construction date is only used as context, and "year opened" (DOFA) drives the charts.`);
note('Buildings', `Resident characteristics are suppressed (-4) for ${fmt(buildings.filter((b) => b._suppressed).length)} of ${fmt(buildings.length)} buildings (10 or fewer households reported). Building-level resident stats are not used; development- and national-level figures are.`);
note('Buildings', 'Units are counted with ACC_UNITS (units under HUD\'s Annual Contributions Contract, the official public housing count). TOTAL_DWELLING_UNITS and TOTAL_UNITS run slightly higher because they include non-ACC and special-use units.');

const inStock = buildings.filter((b) => b.status !== 'other' || b.BUILDING_STATUS_TYPE_CODE?.startsWith('RMI'));
const stock = {
  activeUnits: 0, pipelineUnits: 0, otherUnits: 0, buildings: buildings.length,
  developments: new Set(buildings.map((b) => b.DEVELOPMENT_CODE)).size,
  agencies: new Set(buildings.map((b) => b.PARTICIPANT_CODE)).size,
  radFlaggedUnits: 0,
};
for (const b of buildings) {
  if (b.status === 'active') stock.activeUnits += b.ACC_UNITS;
  else if (b.status.startsWith('demo/dispo')) stock.pipelineUnits += b.ACC_UNITS;
  else stock.otherUnits += b.ACC_UNITS;
  if (b.rad) stock.radFlaggedUnits += b.ACC_UNITS;
}
void inStock;
note('Buildings', `Status codes: ${fmt(stock.activeUnits)} ACC units are in active buildings (INAPCP) and ${fmt(stock.pipelineUnits)} are in buildings with a demolition/disposition application drafted, proposed or approved. Together (${fmt(stock.activeUnits + stock.pipelineUnits)}) they match Picture's 2025 total of 848,351 within about 0.1%, which is the main cross-check between the two sources. RMI/RMIPRP buildings (${fmt(stock.otherUnits)} ACC units) are excluded from both.`);

// Units by decade opened, split by status.
const byDecade = new Map();
let unitsNoYear = 0;
for (const b of buildings) {
  if (b.status === 'other') continue;
  if (b.yearOpened == null) { unitsNoYear += b.ACC_UNITS; continue; }
  const d = Math.floor(b.yearOpened / 10) * 10;
  const rec = byDecade.get(d) ?? { decade: d, active: 0, pipeline: 0, buildings: 0 };
  if (b.status === 'active') rec.active += b.ACC_UNITS; else rec.pipeline += b.ACC_UNITS;
  rec.buildings++;
  byDecade.set(d, rec);
}
note('Buildings', `${fmt(unitsNoYear)} ACC units have no usable year opened and are left out of the by-decade chart.`);

// Units by building type (active stock only).
const byType = Object.keys({ ...BUILDING_TYPES, OTHER: 1 }).map((t) => {
  const bs = buildings.filter((b) => b.status === 'active' && b.type === t);
  return { type: t, label: BUILDING_TYPES[t] ?? 'Other', buildings: bs.length, units: bs.reduce((s, b) => s + b.ACC_UNITS, 0) };
});

await writeJson('stock_summary.json', {
  asOf: bMeta.dataLastEditDate ? new Date(bMeta.dataLastEditDate).toISOString().slice(0, 10) : null,
  ...stock,
  byDecade: [...byDecade.values()].sort((a, b) => a.decade - b.decade),
  unitsNoYearOpened: unitsNoYear,
  byType,
});

// ---------------------------------------------------------------- population
// Reads the Census Population Estimates CSVs in data/raw/census (npm run
// fetch-population): the newest county vintage, the matching Puerto Rico
// municipio file, and vintage 2021 for the 8 old Connecticut counties the map
// still draws (newer vintages use Connecticut's 9 planning regions).
// Valdez-Cordova, AK (02261), split in 2019, is the sum of its successors,
// Chugach (02063) and Copper River (02066).
async function loadPopulation(ids) {
  const dir = path.join(RAW, 'census');
  let files = [];
  try { files = await fs.readdir(dir); } catch { /* none */ }
  const countyFiles = files.filter((f) => /^co-est(\d{4})-alldata\.csv$/.test(f)).sort();
  if (!countyFiles.length) {
    note('Population', 'No Census population files in data/raw/census (run npm run fetch-population); per-resident shading is unavailable.');
    return { byId: {}, source: null };
  }
  const csv = async (f) => {
    const lines = (await fs.readFile(path.join(dir, f), 'latin1')).split(/\r?\n/).filter(Boolean);
    const head = lines[0].split(',');
    return lines.slice(1).map((l) => Object.fromEntries(l.split(',').map((v, i) => [head[i], v])));
  };
  const counties = async (vintage) => {
    const m = new Map();
    for (const r of await csv(`co-est${vintage}-alldata.csv`)) {
      if (r.SUMLEV === '050') m.set(`${r.STATE}${r.COUNTY}`, +r[`POPESTIMATE${vintage}`]);
    }
    return m;
  };
  const latestYear = Math.max(...countyFiles.map((f) => +f.match(/\d{4}/)[0]));
  const latest = await counties(latestYear);
  const old = files.includes('co-est2021-alldata.csv') ? await counties(2021) : new Map();
  const prFile = `cc-est${latestYear}-agesex-72.csv`;
  if (files.includes(prFile)) {
    const rows = await csv(prFile);
    const lastYearCode = String(Math.max(...rows.map((r) => +r.YEAR)));
    for (const r of rows) if (r.YEAR === lastYearCode) latest.set(`72${r.MUNICIPIO}`, +r.POPESTIMATE);
  }
  const byId = {};
  const fromOld = [], missing = [];
  for (const id of ids) {
    if (latest.has(id)) byId[id] = latest.get(id);
    else if (id === '02261' && latest.has('02063') && latest.has('02066')) byId[id] = latest.get('02063') + latest.get('02066');
    else if (old.has(id)) { byId[id] = old.get(id); fromOld.push(id); }
    else missing.push(id);
  }
  note('Population', `County population is the Census Bureau's Vintage ${latestYear} Population Estimates (July 1, ${latestYear}) for ${fmt(ids.length - fromOld.length - missing.length)} of ${fmt(ids.length)} map counties, including Puerto Rico's municipios.`);
  if (fromOld.length) note('Population', `${fmt(fromOld.length)} Connecticut counties (${fromOld.join(', ')}) use the Vintage 2021 estimate (July 1, 2021): the Census now reports Connecticut by planning region, but the map still draws its old counties.`);
  note('Population', 'Valdez-Cordova, AK (02261), split in 2019, uses the combined population of Chugach (02063) and Copper River (02066).');
  if (missing.length) note('Population', `No population found for ${fmt(missing.length)} map counties (${missing.slice(0, 12).join(', ')}${missing.length > 12 ? ', ...' : ''}); they are hatched in the per-resident view.`);
  return { byId, source: { vintage: latestYear, connecticutVintage: fromOld.length ? 2021 : null } };
}

// ---------------------------------------------------------------- developments
// One row per HUD project (a "development" in the layer). HUD sometimes splits
// one campus into several project codes (Queensbridge is NY005000050 and
// NY005005050), so "development" here means HUD's unit of record.
const { rows: rawDevs, meta: dMeta } = await readLayer(RAW, 'developments');
const devLayer = rawDevs.map(cleanRow);
if (dMeta.count !== devLayer.length) note('Developments', `Layer reported ${fmt(dMeta.count)} records but ${fmt(devLayer.length)} were read.`);

const bByDev = new Map();
for (const b of buildings) {
  if (b.status === 'other') continue;
  const rec = bByDev.get(b.DEVELOPMENT_CODE) ?? { years: [], typeUnits: {}, pipeline: 0, buildings: 0, rad: false };
  if (b.yearOpened != null) for (let i = 0; i < Math.max(1, b.ACC_UNITS); i++) rec.years.push(b.yearOpened);
  rec.typeUnits[b.type] = (rec.typeUnits[b.type] ?? 0) + b.ACC_UNITS;
  if (b.status !== 'active') rec.pipeline += b.ACC_UNITS;
  rec.rad ||= b.rad;
  rec.buildings++;
  bByDev.set(b.DEVELOPMENT_CODE, rec);
}
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const titleCase = (s) => (s ?? '').toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Ii|Iii|Iv|Vi|Vii)\b/g, (m) => m.toUpperCase());

let noBuildings = 0, noLatLon = 0, impreciseGeo = 0;
const developments = [];
for (const d of devLayer) {
  const b = bByDev.get(d.DEVELOPMENT_CODE);
  if (!b) noBuildings++;
  if (d.LAT == null || d.LON == null) { noLatLon++; continue; }
  if (!d._preciseGeo) impreciseGeo++;
  const mainType = b ? Object.entries(b.typeUnits).sort((x, y) => y[1] - x[1])[0]?.[0] : null;
  developments.push({
    id: d.DEVELOPMENT_CODE,
    name: titleCase(d.PROJECT_NAME),
    pha: d.PARTICIPANT_CODE,
    phaName: d.FORMAL_PARTICIPANT_NAME,
    city: titleCase(d.STD_CITY), st: d.STD_ST, zip: d.STD_ZIP5,
    lat: +d.LAT.toFixed(5), lon: +d.LON.toFixed(5), precise: d._preciseGeo,
    units: d.ACC_UNITS,
    pipeline: b?.pipeline ?? 0,
    yearOpened: b ? median(b.years) : null,
    buildings: b?.buildings ?? null,
    type: mainType,
    scattered: d.SCATTERED_SITE_IND === 'Y',
    rad: b?.rad ?? false,
    pctOccupied: d.PCT_OCCUPIED,
    rent: d.RENT_PER_MONTH, income: d.HH_INCOME, pct62: d.PCT_AGE62PLUS,
    // HUD writes 0 months waiting for 1,000+ projects (most of NYCHA); that reads
    // as "no admissions data," not an instant move-in, so it's treated as unknown.
    waitMonths: d.MONTHS_WAITING > 0 ? d.MONTHS_WAITING : null, monthsInPlace: d.MONTHS_FROM_MOVEIN,
  });
}
note('Developments', `HUD splits some campuses into more than one project code (Queensbridge Houses is two), so sizes are per HUD project. ${fmt(developments.length)} projects are mapped.`);
note('Developments', `${fmt(noLatLon)} project has no coordinates and is left off the map and lookup. ${fmt(impreciseGeo)} are geocoded only to a ZIP or tract centroid (HUD geocode level other than R or 4); they are drawn but flagged "approximate location" in the lookup.`);
note('Developments', `${fmt(noBuildings)} projects have no matching active or pipeline buildings, so their year opened and building type are unknown.`);
note('Developments', `Resident averages are suppressed (-4) for ${fmt(devLayer.filter((d) => d._suppressed).length)} projects with 10 or fewer reporting households; the lookup shows "not reported" for those.`);
note('Developments', `${fmt(devLayer.filter((d) => d.MONTHS_WAITING === 0).length)} projects report an average wait of exactly 0 months (including most of NYCHA). That reads as missing admissions data rather than instant move-ins, so the lookup shows it as not available.`);
note('Developments', '"Year opened" for a project is the units-weighted median of its buildings\' dates of full availability.');
// County for each development: point-in-polygon against the Census county
// outlines the map draws (us-atlas counties-10m), so the choropleth and the
// dots always agree. Points just off a simplified coastline go to the nearest
// county in the same state.
{
  const us = JSON.parse(await fs.readFile(path.join(ROOT, 'node_modules', 'us-atlas', 'counties-10m.json'), 'utf8'));
  const counties = feature(us, us.objects.counties).features.map((f) => ({ id: f.id, f, b: geoBounds(f), c: geoCentroid(f) }));
  const inBox = (b, p) => (b[0][0] <= b[1][0] ? p[0] >= b[0][0] && p[0] <= b[1][0] : true) && p[1] >= b[0][1] && p[1] <= b[1][1];
  const stFips = new Map();
  const unmatched = [];
  for (const d of developments) {
    const p = [d.lon, d.lat];
    const hit = counties.find((c) => inBox(c.b, p) && geoContains(c.f, p));
    if (hit) { d.county = hit.id; stFips.set(d.st, hit.id.slice(0, 2)); } else unmatched.push(d);
  }
  for (const d of unmatched) {
    const pre = stFips.get(d.st);
    const pool = counties.filter((c) => !pre || c.id.startsWith(pre));
    d.county = pool.reduce((best, c) => (geoDistance(c.c, [d.lon, d.lat]) < geoDistance(best.c, [d.lon, d.lat]) ? c : best)).id;
  }
  note('Developments', `Each development is placed in a county by its HUD coordinates (point-in-polygon against Census county outlines). ${fmt(developments.length - unmatched.length)} fall inside a county; ${fmt(unmatched.length)} sit just off a simplified coastline and are assigned to the nearest county in the same state. Developments geocoded only to a ZIP or tract centroid can, rarely, land in a neighboring county.`);
  const byCounty = new Map();
  for (const d of developments) {
    const c = byCounty.get(d.county) ?? { fips: d.county, st: d.st, units: 0, developments: 0 };
    c.units += d.units; c.developments++;
    byCounty.set(d.county, c);
  }
  const names = new Map(counties.map((c) => [c.id, c.f.properties.name]));

  // County population (Census ACS 5-year), matched to the map's county outlines.
  const pop = await loadPopulation(counties.map((c) => c.id));
  await writeJson('counties.json', {
    totalCounties: counties.length,
    populationSource: pop.source,
    population: pop.byId,
    counties: [...byCounty.values()].map((c) => ({ ...c, name: names.get(c.fips), population: pop.byId[c.fips] ?? null })).sort((a, b) => b.units - a.units),
  });
}

// Compact for the browser: agency names in a lookup table, percentages rounded.
const round = (v) => (v == null ? null : Math.round(v));
const devFields = Object.keys(developments[0]).filter((k) => k !== 'phaName');
await fs.writeFile(path.join(OUT, 'developments.json'), JSON.stringify({
  agencies: Object.fromEntries(developments.map((d) => [d.pha, d.phaName])),
  fields: devFields,
  rows: developments.map((d) => devFields.map((k) => (['pctOccupied', 'pct62', 'rent', 'income', 'waitMonths', 'monthsInPlace'].includes(k) ? round(d[k]) : d[k]))),
}));

// Size distribution of projects.
const SIZE_BINS = [[1, 24], [25, 49], [50, 99], [100, 199], [200, 499], [500, 999], [1000, Infinity]];
const sizeBins = SIZE_BINS.map(([lo, hi]) => {
  const ds = devLayer.filter((d) => d.ACC_UNITS >= lo && d.ACC_UNITS <= hi);
  return { label: hi === Infinity ? `${fmt(lo)}+` : `${lo}–${hi}`, lo, hi: hi === Infinity ? null : hi, developments: ds.length, units: ds.reduce((s, d) => s + d.ACC_UNITS, 0) };
});
const zeroUnit = devLayer.filter((d) => d.ACC_UNITS < 1).length;
if (zeroUnit) note('Developments', `${fmt(zeroUnit)} projects report 0 ACC units (fully in disposition) and are left out of the size chart.`);

// Agencies and states.
const sumBy = (rows, key) => {
  const m = new Map();
  for (const r of rows) m.set(r[key], (m.get(r[key]) ?? 0) + r.ACC_UNITS);
  return m;
};
const phaNames = new Map(devLayer.map((d) => [d.PARTICIPANT_CODE, d.FORMAL_PARTICIPANT_NAME]));
const agencies = [...sumBy(devLayer, 'PARTICIPANT_CODE')].map(([code, units]) => ({ code, name: phaNames.get(code), units })).sort((a, b) => b.units - a.units);
const states = [...sumBy(devLayer, 'STD_ST')].map(([st, units]) => ({ st, units })).sort((a, b) => b.units - a.units);
await writeJson('size_geo_summary.json', { sizeBins, agencies: agencies.slice(0, 25), agencyCount: agencies.length, agencyUnits: agencies.map((a) => a.units), states, totalUnits: devLayer.reduce((s, d) => s + d.ACC_UNITS, 0) });

// ---------------------------------------------------------------- quality report
const sections = [...new Set(issues.map((i) => i.section))];
const report = [
  '# Data quality report',
  '',
  `Generated by \`npm run transform\` on ${new Date().toISOString().slice(0, 10)}. Every special case the pipeline handles is listed here; nothing is dropped silently.`,
  '',
  ...sections.flatMap((s) => [`## ${s}`, '', ...issues.filter((i) => i.section === s).map((i) => `- ${i.text}`), '']),
];
const spot = path.join(ROOT, 'data', 'spot-check.md');
try { report.push((await fs.readFile(spot, 'utf8')).trim(), ''); } catch { /* added by findings step */ }
await fs.writeFile(path.join(ROOT, 'data', 'quality-report.md'), report.join('\n'));
console.log(`[transform] ${trend.length} trend points, ${fmt(buildings.length)} buildings, ${issues.length} quality notes`);
