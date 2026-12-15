// Sheet 1: public housing units over time, with the units lost since the peak
// shaded between the peak line and the actual count (the hero's dashed squares,
// drawn as an area).
import * as Plot from '@observablehq/plot';
import trend from '../../data/processed/national_trend.json';

const fmt = new Intl.NumberFormat('en-US');
const compact = (n) => (n === 0 ? '0' : n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1000)}K`);

export const trendSource =
  'HUD, A Picture of Subsidized Households (1996–98, 2000, 2004–2025 editions). Indian Housing excluded throughout.';

export function trendAlt(f) {
  return `Line chart of public housing units from ${f.trend.peak.year} to ${f.trend.latest.year}. It starts at ${fmt.format(f.trend.peak.units)} in ${f.trend.peak.year}, declines slowly to about 1.15 million by 2013, then falls faster to ${fmt.format(f.trend.latest.units)} in ${f.trend.latest.year}. A table of every value follows the chart.`;
}

export function renderTrend(el, f) {
  const peak = f.trend.peak;
  const data = trend.filter((d) => d.year >= peak.year);
  const width = Math.min(el.clientWidth || 880, 880);
  const narrow = width < 520;

  const chart = Plot.plot({
    width,
    height: narrow ? 300 : 380,
    marginLeft: 44,
    marginRight: narrow ? 16 : 24,
    marginTop: 28,
    style: { fontFamily: 'Archivo, system-ui, sans-serif', fontSize: '13px', color: '#1b1f24', background: 'transparent' },
    x: { label: null, tickFormat: (d) => String(d), ticks: narrow ? 4 : 7, domain: [peak.year - 0.5, f.trend.latest.year + 0.5] },
    y: { label: null, domain: [0, 1400000], ticks: [0, 400000, 800000, 1200000], tickFormat: compact, grid: true },
    marks: [
      // Units no longer public housing: between the peak level and the count.
      Plot.areaY(data, { x: 'year', y1: 'units', y2: peak.units, fill: '#a8432f', fillOpacity: 0.1, curve: 'linear' }),
      Plot.ruleY([peak.units], { stroke: '#a8432f', strokeWidth: 1.5, strokeDasharray: '6 4', x1: peak.year, x2: f.trend.latest.year }),
      Plot.ruleX([2013], { stroke: '#5d6164', strokeWidth: 1.5, strokeDasharray: '6 4', y1: 0, y2: 1150000 }),
      Plot.text([2013], { x: (d) => d, y: 420000, text: () => 'First RAD\nconversions', textAnchor: 'end', dx: -6, fill: '#5d6164', fontSize: 12, lineHeight: 1.2 }),
      Plot.line(data, { x: 'year', y: 'units', stroke: '#1f3a5f', strokeWidth: 2, curve: 'linear' }),
      Plot.dot(data, { x: 'year', y: 'units', r: 4, fill: '#1f3a5f', stroke: 'white', strokeWidth: 2 }),
      // Direct labels: the peak and the latest value only.
      Plot.text([data[0]], { x: 'year', y: 'units', text: (d) => `${fmt.format(d.units)} in ${d.year}`, dy: -14, textAnchor: 'start', fontWeight: 600 }),
      Plot.text([data[data.length - 1]], { x: 'year', y: 'units', text: (d) => fmt.format(d.units), dy: 16, textAnchor: 'end', fontWeight: 600 }),
      Plot.text([{ year: narrow ? f.trend.latest.year : f.trend.latest.year - 4.5, units: peak.units - (narrow ? 150000 : 130000) }], {
        x: 'year', y: 'units',
        text: () => (narrow ? `${fmt.format(f.trend.lost)}\nno longer public\nhousing` : `${fmt.format(f.trend.lost)} units\nno longer public housing`),
        fill: '#a8432f', fontSize: 12, textAnchor: narrow ? 'end' : 'middle', lineHeight: 1.2,
      }),
      Plot.tip(data, Plot.pointerX({
        x: 'year', y: 'units',
        title: (d) => `${d.year}\n${fmt.format(d.units)} units\n${d.year === 1995 ? 'Units as of Sept. 1995 (1996 edition)' : `${d.edition} edition`}`,
      })),
    ],
  });
  chart.setAttribute('aria-hidden', 'true');

  const table = document.createElement('details');
  table.className = 'datatable';
  table.innerHTML = `<summary>Show the data</summary>
    <table><caption class="visually-hidden">Public housing units by year</caption>
      <thead><tr><th scope="col">Year</th><th scope="col">Units</th><th scope="col">Source file</th></tr></thead>
      <tbody>${data.map((d) => `<tr><td>${d.year}</td><td>${fmt.format(d.units)}</td><td>${d.source}</td></tr>`).join('')}</tbody>
    </table>`;

  const wrap = document.createElement('div');
  wrap.append(chart, table);
  return wrap;
}
