// Sheet 2: units still in the stock, by decade opened. Units in buildings with
// a demolition or disposition application are stacked on top in brick.
import * as Plot from '@observablehq/plot';
import stock from '../../data/processed/stock_summary.json';
import { C, fmt, compact, plotStyle, dataTable, legend } from './theme.js';

export const decadesSource = `HUD Public Housing Buildings (eGIS), data as of ${stock.asOf}. Year opened is HUD's "date of full availability."`;

export function decadesAlt(f) {
  return `Bar chart of public housing units still standing, by the decade they opened. Bars rise from the 1930s to a peak in the ${f.stock.biggestDecade.decade}s at ${fmt.format(f.stock.biggestDecade.units)} units, then fall sharply; the 2010s add ${fmt.format(f.stock.units2010s)}. A table follows.`;
}

export function renderDecades(el) {
  const width = Math.min(el.clientWidth || 880, 880);
  const narrow = width < 520;
  const data = stock.byDecade.flatMap((d) => [
    { decade: `${d.decade}s`, part: 'Active', units: d.active },
    { decade: `${d.decade}s`, part: 'Slated for demolition or sale', units: d.pipeline },
  ]);
  const chart = Plot.plot({
    width, height: narrow ? 300 : 360, marginLeft: 44, marginTop: 24,
    style: plotStyle,
    x: { label: null, tickFormat: (d) => (narrow ? `'${d.slice(2, 4)}` : d), padding: 0.18 },
    y: { label: null, grid: true, tickFormat: compact, ticks: 4 },
    color: { domain: ['Active', 'Slated for demolition or sale'], range: [C.series, C.brick] },
    marks: [
      Plot.barY(data, Plot.stackY({ x: 'decade', y: 'units', fill: 'part', inset: 1, order: ['Active', 'Slated for demolition or sale'] })),
      Plot.text(stock.byDecade, {
        x: (d) => `${d.decade}s`, y: (d) => d.active + d.pipeline, text: (d) => compact(d.active + d.pipeline),
        dy: -8, fontSize: 11, fill: C.ink, filter: () => !narrow,
      }),
      Plot.tip(data, Plot.pointerX(Plot.stackY({ x: 'decade', y: 'units', fill: 'part', order: ['Active', 'Slated for demolition or sale'],
        title: (d) => `Opened in the ${d.decade}\n${d.part}: ${fmt.format(d.units)} units` }))),
      Plot.ruleY([0]),
    ],
  });
  chart.setAttribute('aria-hidden', 'true');
  const wrap = document.createElement('div');
  wrap.append(
    legend([{ label: 'Active units', color: C.series }, { label: 'In buildings slated for demolition or sale', color: C.brick }]),
    chart,
    dataTable('Units by decade opened', ['Decade opened', 'Active units', 'Slated for demolition or sale'],
      stock.byDecade.map((d) => [`${d.decade}s`, fmt.format(d.active), fmt.format(d.pipeline)])),
  );
  return wrap;
}
