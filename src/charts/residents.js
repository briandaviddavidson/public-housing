// Sheet 5: three small multiples, one measure each (no shared or dual axis):
// share of household heads 62+, years since move-in, months on the waiting list.
import * as Plot from '@observablehq/plot';
import { C, plotStyle, dataTable } from './theme.js';

export const residentsSource = 'HUD, A Picture of Subsidized Households, national public housing averages, 2004–2025. Waiting time is for households admitted in the prior year.';

export function residentsAlt(f) {
  const r = f.residents;
  return `Three small line charts, ${r.from} to ${r.to}. Share of households headed by someone 62 or older: ${r.pctAge62Plus[0]}% to ${r.pctAge62Plus[1]}%. Average years since moving in: ${(r.monthsSinceMoveIn[0] / 12).toFixed(1)} to ${(r.monthsSinceMoveIn[1] / 12).toFixed(1)}. Average months on the waiting list for new residents: ${r.monthsWaiting[0]} to ${r.monthsWaiting[1]}. A table follows.`;
}

const PANELS = [
  { key: 'pctAge62Plus', title: 'Household head 62 or older', unit: (v) => `${v}%`, domain: [0, 45] },
  { key: 'yearsInPlace', title: 'Years since moving in', unit: (v) => `${v} yrs`, domain: [0, 14] },
  { key: 'monthsWaiting', title: 'Months on the waiting list', unit: (v) => `${Math.round(v)} mo`, domain: [0, 24] },
];

export function renderResidents(el, f) {
  const series = f.residentSeries;
  const total = el.clientWidth || 880;
  const cols = total < 620 ? 1 : 3;
  const w = Math.floor((Math.min(total, 880) - (cols - 1) * 24) / cols);
  const grid = document.createElement('div');
  grid.className = 'multiples';
  grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  for (const p of PANELS) {
    const data = series.filter((d) => d[p.key] != null);
    const first = data[0], last = data[data.length - 1];
    const cell = document.createElement('div');
    const h = document.createElement('p');
    h.className = 'multiples__title';
    h.textContent = p.title;
    const chart = Plot.plot({
      width: w, height: 190, marginLeft: 36, marginRight: 58, marginTop: 18,
      style: plotStyle,
      x: { label: null, ticks: [2005, 2015, 2025], tickFormat: (d) => String(d) },
      y: { label: null, domain: p.domain, grid: true, ticks: 3 },
      marks: [
        Plot.line(data, { x: 'year', y: p.key, stroke: C.series, strokeWidth: 2 }),
        Plot.dot([first, last], { x: 'year', y: p.key, fill: C.series, r: 4, stroke: 'white', strokeWidth: 1.5 }),
        Plot.text([first], { x: 'year', y: p.key, text: (d) => p.unit(d[p.key]), dy: 14, dx: 2, textAnchor: 'start', fontSize: 12 }),
        Plot.text([last], { x: 'year', y: p.key, text: (d) => p.unit(d[p.key]), dx: 8, textAnchor: 'start', fontSize: 12, fontWeight: 600 }),
        Plot.tip(data, Plot.pointerX({ x: 'year', y: p.key, title: (d) => `${d.year}: ${p.unit(d[p.key])}` })),
      ],
    });
    chart.setAttribute('aria-hidden', 'true');
    cell.append(h, chart);
    grid.append(cell);
  }
  const wrap = document.createElement('div');
  wrap.append(grid, dataTable('Public housing residents, national averages', ['Year', 'Head 62+ (%)', 'Years since move-in', 'Months waiting'],
    series.map((d) => [d.year, d.pctAge62Plus, d.yearsInPlace, d.monthsWaiting])));
  return wrap;
}
