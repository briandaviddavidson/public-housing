// Sheet 4: every public housing development, sized by units. Uses an Albers
// projection with Puerto Rico, the Virgin Islands and Guam inset, since Puerto
// Rico's housing agency is the second largest in the country.
import * as Plot from '@observablehq/plot';
import { feature, mesh } from 'topojson-client';
import us from 'us-atlas/states-10m.json';
import { geoAlbersUsaTerritories } from 'd3-composite-projections';
import { C, fmt, plotStyle, dataTable } from './theme.js';

export const mapSource = 'HUD Public Housing Developments (eGIS). One dot per HUD project, sized by ACC units; locations geocoded by HUD.';

export function mapAlt(f) {
  const s = f.states.map((x) => `${x.st} ${fmt.format(x.units)}`).join(', ');
  return `Dot map of ${fmt.format(f.size.developments)} public housing developments across the U.S. and territories, sized by units. The densest clusters are New York City, Puerto Rico, and the older cities of the Northeast and Midwest. States with the most units: ${s}. A table of the top states follows.`;
}

const states = feature(us, us.objects.states);
const borders = mesh(us, us.objects.states, (a, b) => a !== b);
const outline = mesh(us, us.objects.states, (a, b) => a === b);

export function renderMap(el, devs, f, geo) {
  const width = Math.min(el.clientWidth || 880, 880);
  const projection = geoAlbersUsaTerritories().fitSize([width, width * 0.62], states);
  const chart = Plot.plot({
    width, height: Math.round(width * 0.62), margin: 0,
    style: plotStyle,
    projection: { type: () => projection },
    r: { range: [0.5, width < 520 ? 7 : 12] },
    marks: [
      Plot.geo(states, { fill: '#f3f6f8' }),
      Plot.geo(borders, { stroke: '#c5d0d8', strokeWidth: 0.6 }),
      Plot.geo(outline, { stroke: '#9fb6cf', strokeWidth: 0.8 }),
      Plot.dot(devs, {
        x: 'lon', y: 'lat', r: 'units', fill: C.series, fillOpacity: 0.4, stroke: 'white', strokeWidth: 0.3,
        sort: { channel: 'r', order: 'descending' },
      }),
      Plot.tip(devs, Plot.pointer({
        x: 'lon', y: 'lat', maxRadius: 30,
        title: (d) => `${d.name}\n${d.city}, ${d.st}\n${fmt.format(d.units)} units${d.yearOpened ? ` · opened ${d.yearOpened}` : ''}`,
      })),
    ],
  });
  chart.setAttribute('aria-hidden', 'true');
  const wrap = document.createElement('div');
  wrap.append(
    chart,
    dataTable('Public housing units by state or territory', ['State or territory', 'Units'],
      geo.states.map((s) => [s.st, fmt.format(s.units)])),
  );
  void f;
  return wrap;
}
