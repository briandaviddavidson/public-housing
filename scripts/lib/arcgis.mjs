// Reads and cleans the cached HUD eGIS layers.
import fs from 'node:fs/promises';
import path from 'node:path';

// HUD writes -4 for resident characteristics when 10 or fewer households
// reported. That means "unknown", never zero.
export const SUPPRESSED = -4;

export const RESIDENT_FIELDS = [
  'PCT_REPORTED', 'PEOPLE_TOTAL', 'PEOPLE_PER_UNIT', 'RENT_PER_MONTH', 'SPENDING_PER_MONTH',
  'HH_INCOME', 'PCT_MEDIAN', 'PCT_LT30_MEDIAN', 'PCT_AGE62PLUS', 'PCT_DISABLED_ALL',
  'CHLDRN_MBR_CNT', 'MONTHS_WAITING', 'MONTHS_FROM_MOVEIN', 'PCT_BED1', 'PCT_BED2', 'PCT_BED3',
];

// From HUD's IMS/PIC building type codes.
export const BUILDING_TYPES = {
  SF: 'Single-family house',
  SD: 'Semi-detached',
  RW: 'Rowhouse / townhouse',
  WU: 'Walk-up apartments',
  ES: 'Elevator building',
};

// Building status codes seen in the layer. INAPCP is an active building
// ("in ACC, approved"); the DD* codes are buildings somewhere in the
// demolition/disposition pipeline (proposed, draft, approved).
export const STATUS = {
  INAPCP: 'active',
  DDPROP: 'demo/dispo proposed',
  DDDRFT: 'demo/dispo draft',
  DDAPRD: 'demo/dispo approved',
};

// Geocode levels precise enough to place a point on the right street.
export const PRECISE_GEOCODE = new Set(['R', '4']);

export async function readLayer(rawDir, name) {
  const dir = path.join(rawDir, 'arcgis', name);
  const files = (await fs.readdir(dir)).filter((f) => /^page-\d+\.json$/.test(f)).sort();
  const meta = JSON.parse(await fs.readFile(path.join(dir, '_meta.json'), 'utf8'));
  const rows = [];
  for (const f of files) rows.push(...JSON.parse(await fs.readFile(path.join(dir, f), 'utf8')));
  return { rows, meta };
}

const trim = (v) => (typeof v === 'string' ? v.trim() || null : v);
const yearOf = (ms) => (ms == null ? null : new Date(ms).getUTCFullYear());

export function cleanRow(r) {
  const out = {};
  for (const [k, v] of Object.entries(r)) out[k] = trim(v);
  let suppressed = false;
  for (const k of RESIDENT_FIELDS) {
    if (k in out && out[k] === SUPPRESSED) { out[k] = null; suppressed = true; }
  }
  out._suppressed = suppressed;
  if ('CONSTRUCT_DATE' in r) out._constructYear = yearOf(r.CONSTRUCT_DATE);
  if ('DOFA_ACTUAL_DT' in r) out._dofaYear = yearOf(r.DOFA_ACTUAL_DT);
  out._preciseGeo = PRECISE_GEOCODE.has(out.LVL2KX);
  return out;
}
