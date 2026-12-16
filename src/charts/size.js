// Sheet 3: share of developments vs share of units, by development size.
import * as Plot from '@observablehq/plot';
import geo from '../../data/processed/size_geo_summary.json';
import { C, fmt, plotStyle, dataTable, legend } from './theme.js';

export const sizeSource = 'HUD Public Housing Developments (eGIS). Size is ACC units per HUD project.';

export function sizeAlt(f) {
  return `Paired bar chart by development size. Developments under 100 units are ${f.size.pctDevsUnder100}% of developments but hold ${f.size.pctUnitsUnder100}% of units. Developments of 200 or more units are ${f.size.pctDevs200Plus}% of developments and hold ${f.size.pctUnits200Plus}% of units. A table follows.`;
}

export function renderSize(el) {
  const width = Math.min(el.clientWidth || 880, 880);
  const narrow = width < 520;
  const totD = geo.sizeBins.reduce((s, b) => s + b.developments, 0);
  const totU = geo.sizeBins.reduce((s, b) => s + b.units, 0);
  const DEV = 'Share of developments';
  const UNI = 'Share of units';
  const data = geo.sizeBins.flatMap((b) => [
    { size: b.label, measure: DEV, pct: (b.developments / totD) * 100, n: b.developments },
    { size: b.label, measure: UNI, pct: (b.units / totU) * 100, n: b.units },
  ]);
  const order = geo.sizeBins.map((b) => b.label);
  const max = Math.ceil(Math.max(...data.map((d) => d.pct)) / 5) * 5 + 2;

  // Grouped horizontal bars: one facet row per size band, two bars in each.
  const chart = Plot.plot({
    width, height: narrow ? 460 : 400, marginLeft: narrow ? 92 : 100, marginRight: 44,
    style: plotStyle,
    fy: { label: null, domain: order, padding: 0.12, tickFormat: (d) => `${d} units` },
    y: { axis: null, domain: [DEV, UNI] },
    x: { label: null, grid: true, tickFormat: (d) => `${d}%`, ticks: 4, domain: [0, max] },
    color: { domain: [DEV, UNI], range: [C.brick, C.series] },
    marks: [
      Plot.barX(data, { fy: 'size', y: 'measure', x: 'pct', fill: 'measure', inset: 1 }),
      Plot.text(data, { fy: 'size', y: 'measure', x: 'pct', text: (d) => `${Math.round(d.pct)}%`, dx: 4, textAnchor: 'start', fontSize: 11 }),
      Plot.tip(data, Plot.pointer({
        fy: 'size', y: 'measure', x: 'pct',
        title: (d) => `${d.size} units\n${d.measure}: ${Math.round(d.pct)}%\n${fmt.format(d.n)} ${d.measure === DEV ? 'developments' : 'units'}`,
      })),
      Plot.ruleX([0]),
    ],
  });
  chart.setAttribute('aria-hidden', 'true');
  const wrap = document.createElement('div');
  wrap.append(
    legend([{ label: DEV, color: C.brick }, { label: UNI, color: C.series }]),
    chart,
    dataTable('Developments and units by development size', ['Size', 'Developments', 'Units'],
      geo.sizeBins.map((b) => [`${b.label} units`, fmt.format(b.developments), fmt.format(b.units)])),
  );
  return wrap;
}
