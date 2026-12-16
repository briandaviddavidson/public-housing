#!/usr/bin/env node
// Computes every number the story's captions use into data/findings.json.
// Captions are written from these values; nothing in the text is asserted
// without being computed here.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (f) => path.join(ROOT, 'data', 'processed', f);
const read = async (f) => JSON.parse(await fs.readFile(P(f), 'utf8'));

const trend = await read('national_trend.json');
const stock = await read('stock_summary.json');

// ---- trend
const peak = trend.reduce((a, b) => (b.units > a.units ? b : a));
const latest = trend[trend.length - 1];
const lost = peak.units - latest.units;

// Average annual change over a span, using the points that exist.
const rate = (from, to) => {
  const a = trend.find((r) => r.year === from), b = trend.find((r) => r.year === to);
  return Math.round((b.units - a.units) / (to - from));
};
// RAD (Rental Assistance Demonstration) was authorized in the FY2012
// appropriations act; first conversions closed in 2013.
const pre = { from: 2004, to: 2013, perYear: rate(2004, 2013) };
const post = { from: 2013, to: latest.year, perYear: rate(2013, latest.year) };

let steepest = null;
for (let i = 1; i < trend.length; i++) {
  const a = trend[i - 1], b = trend[i];
  if (b.year - a.year !== 1) continue;
  const d = b.units - a.units;
  if (!steepest || d < steepest.change) steepest = { from: a.year, to: b.year, change: d };
}

// ---- residents (2004 is the first year with resident data in this series)
const firstRes = trend.find((r) => r.pctAge62Plus != null);
const residents = {
  from: firstRes.year, to: latest.year,
  pctAge62Plus: [firstRes.pctAge62Plus, latest.pctAge62Plus],
  pctAge62PlusLow: Math.min(...trend.filter((r) => r.pctAge62Plus != null).map((r) => r.pctAge62Plus)),
  monthsWaiting: [firstRes.monthsWaiting, latest.monthsWaiting],
  monthsSinceMoveIn: [firstRes.monthsSinceMoveIn, latest.monthsSinceMoveIn],
  hhIncome: [firstRes.hhIncome, latest.hhIncome],
  pctLt30Median: latest.pctLt30Median,
  people: latest.people,
};

// ---- age of the stock (units in active + pipeline buildings, by year opened)
const dec = stock.byDecade.map((d) => ({ ...d, total: d.active + d.pipeline }));
const totalDated = dec.reduce((s, d) => s + d.total, 0);
const before1980 = dec.filter((d) => d.decade < 1980).reduce((s, d) => s + d.total, 0);
const since1990 = dec.filter((d) => d.decade >= 1990).reduce((s, d) => s + d.total, 0);
const biggestDecade = dec.reduce((a, b) => (b.total > a.total ? b : a));
// Units-weighted median decade opened.
let acc = 0, medianDecade = null;
for (const d of dec) { acc += d.total; if (acc >= totalDated / 2) { medianDecade = d.decade; break; } }

// ---- building types
const activeUnits = stock.byType.reduce((s, t) => s + t.units, 0);
const activeBuildings = stock.byType.reduce((s, t) => s + t.buildings, 0);
const elev = stock.byType.find((t) => t.type === 'ES');

// ---- size, agencies, states
const geo = await read('size_geo_summary.json');
const bins = geo.sizeBins;
const devTotal = bins.reduce((s, b) => s + b.developments, 0);
const unitTotal = bins.reduce((s, b) => s + b.units, 0);
const small = bins.filter((b) => b.hi != null && b.hi < 100);
const big = bins.filter((b) => b.lo >= 200);
const largestBin = bins[bins.length - 1];
const nycha = geo.agencies.find((a) => a.code === 'NY005');
const pr = geo.agencies.find((a) => a.code === 'RQ005');
const top10 = geo.agencies.slice(0, 10).reduce((s, a) => s + a.units, 0);
const agencyUnits = [...geo.agencyUnits].sort((a, b) => a - b);
const smallAgencies = agencyUnits.filter((u) => u < 250).length;

// ---- residents, as small multiples
const resSeries = trend.filter((r) => r.pctAge62Plus != null).map((r) => ({
  year: r.year, pctAge62Plus: r.pctAge62Plus, monthsWaiting: r.monthsWaiting,
  yearsInPlace: r.monthsSinceMoveIn != null ? +(r.monthsSinceMoveIn / 12).toFixed(1) : null,
}));

const findings = {
  generatedAt: new Date().toISOString().slice(0, 10),
  trend: {
    peak: { year: peak.year, units: peak.units, edition: peak.edition },
    latest: { year: latest.year, units: latest.units },
    lost, pctLost: Math.round((lost / peak.units) * 100),
    yearsSincePeak: latest.year - peak.year,
    perYearBeforeRad: pre, perYearSinceRad: post,
    steepestYear: steepest,
  },
  residents,
  stock: {
    asOf: stock.asOf,
    activeUnits: stock.activeUnits, pipelineUnits: stock.pipelineUnits,
    buildings: stock.buildings, developments: stock.developments, agencies: stock.agencies,
    pctOpenedBefore1980: Math.round((before1980 / totalDated) * 100),
    unitsOpenedSince1990: since1990, pctOpenedSince1990: Math.round((since1990 / totalDated) * 100),
    biggestDecade: { decade: biggestDecade.decade, units: biggestDecade.total },
    pct60s70s: Math.round((dec.filter((d) => d.decade === 1960 || d.decade === 1970).reduce((s, d) => s + d.total, 0) / totalDated) * 100),
    units2010s: dec.find((d) => d.decade === 2010)?.total ?? 0,
    pipelinePctBefore1980: Math.round((dec.filter((d) => d.decade < 1980).reduce((s, d) => s + d.pipeline, 0) / dec.reduce((s, d) => s + d.pipeline, 0)) * 100),
    medianDecadeOpened: medianDecade,
    elevator: { buildings: elev.buildings, units: elev.units, pctBuildings: +((elev.buildings / activeBuildings) * 100).toFixed(1), pctUnits: Math.round((elev.units / activeUnits) * 100) },
  },
  size: {
    developments: devTotal, units: unitTotal,
    under100: { developments: small.reduce((s, b) => s + b.developments, 0), units: small.reduce((s, b) => s + b.units, 0) },
    pctDevsUnder100: Math.round((small.reduce((s, b) => s + b.developments, 0) / devTotal) * 100),
    pctUnitsUnder100: Math.round((small.reduce((s, b) => s + b.units, 0) / unitTotal) * 100),
    pctDevs200Plus: Math.round((big.reduce((s, b) => s + b.developments, 0) / devTotal) * 100),
    pctUnits200Plus: Math.round((big.reduce((s, b) => s + b.units, 0) / unitTotal) * 100),
    thousandPlus: { developments: largestBin.developments, units: largestBin.units },
  },
  agencies: {
    count: geo.agencyCount,
    nycha: { units: nycha.units, pct: Math.round((nycha.units / geo.totalUnits) * 100), oneIn: Math.round(geo.totalUnits / nycha.units) },
    puertoRico: { units: pr.units, pct: Math.round((pr.units / geo.totalUnits) * 100) },
    top10Pct: Math.round((top10 / geo.totalUnits) * 100),
    under250: smallAgencies, pctUnder250: Math.round((smallAgencies / agencyUnits.length) * 100),
    medianUnits: agencyUnits[Math.floor(agencyUnits.length / 2)],
  },
  states: geo.states.slice(0, 5),
  residentSeries: resSeries,
  counties: await (async () => {
    const c = await read('counties.json');
    const withUnits = c.counties.filter((x) => x.units > 0);
    const popTotal = Object.values(c.population ?? {}).reduce((t, v) => t + v, 0);
    const unitsWithPop = withUnits.filter((x) => x.population).reduce((t, x) => t + x.units, 0);
    const rated = withUnits.filter((x) => x.population).map((x) => ({ ...x, perThousand: +((x.units / x.population) * 1000).toFixed(1) }))
      .sort((a, b) => b.perThousand - a.perThousand);
    const top20 = rated.slice(0, 20);
    return {
      withPublicHousing: withUnits.length, total: c.totalCounties, top: withUnits.slice(0, 5),
      populationVintage: c.populationSource?.vintage ?? null,
      nationalPerThousand: popTotal ? +((unitsWithPop / popTotal) * 1000).toFixed(1) : null,
      topRate: rated.slice(0, 5).map(({ name, st, units, population, perThousand }) => ({ name, st, units, population, perThousand })),
      top20Under25k: top20.filter((x) => x.population < 25000).length,
      top20PuertoRico: top20.filter((x) => x.st === 'PR').length,
      largeCountyTop: rated.filter((x) => x.population >= 1000000).slice(0, 3).map(({ name, st, perThousand }) => ({ name, st, perThousand })),
      noPopulation: c.totalCounties - Object.keys(c.population ?? {}).length,
    };
  })(),
  closing: await (async () => {
    const d = await read('developments.json');
    const g = (k) => d.fields.indexOf(k);
    const pipe = d.rows.filter((x) => x[g('pipeline')] > 0);
    return {
      developments: pipe.length,
      units: pipe.reduce((s, x) => s + x[g('pipeline')], 0),
      entirelySlated: pipe.filter((x) => x[g('pipeline')] >= x[g('units')]).length,
    };
  })(),
};

await fs.writeFile(path.join(ROOT, 'data', 'findings.json'), JSON.stringify(findings, null, 2));
console.log(JSON.stringify(findings, null, 2));
