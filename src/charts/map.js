// Sheet 4: every public housing development still in HUD's records, sized by
// units, over county and state boundaries, with a year slider. The slider
// shows developments by the year they opened; HUD's current records don't
// include developments that were demolished, so earlier years show only what
// still stands today.
//
// Drawn with d3 (not Plot) so the slider can show and hide 6,000 dots without
// rebuilding the map. Albers projection with Puerto Rico, the Virgin Islands
// and Guam inset: Puerto Rico's housing agency is the second largest.
import { geoPath, scaleSqrt, scaleThreshold, Delaunay, select } from 'd3';
import { feature, mesh } from 'topojson-client';
import us from 'us-atlas/counties-10m.json';
import { geoAlbersUsaTerritories } from 'd3-composite-projections';
import { C, fmt, dataTable } from './theme.js';
import countyData from '../../data/processed/counties.json';

export const mapSource = 'HUD Public Housing Developments and Buildings (eGIS). One dot per HUD project, sized by units; year opened is the median date of full availability of its buildings. County and state boundaries: U.S. Census Bureau via us-atlas.';

const statesGeo = feature(us, us.objects.states);
const countiesGeo = feature(us, us.objects.counties).features;
const countyLines = mesh(us, us.objects.counties, (a, b) => a !== b && a.id.slice(0, 2) === b.id.slice(0, 2));

// Choropleth: public housing units per county, one blueprint hue light to dark.
const RAMP = ['#cfe0f2', '#a9c7e6', '#7ea9d6', '#5089c2', '#2c63a5', '#1f3a5f'];
const METRICS = {
  perCapita: {
    label: 'Per 1,000 residents',
    legend: 'Public housing units per 1,000 residents',
    // Roughly the spread of counties that have public housing: the 25th,
    // 50th, 75th and 95th percentiles are about 2, 4, 8.5 and 18 per 1,000.
    breaks: [0, 2, 4, 8, 15, 30],
    fmtBreak: (v) => String(v),
    value: (t, pop) => (pop ? (t.units / pop) * 1000 : null),
  },
  units: {
    label: 'Total units',
    legend: 'Public housing units in the county',
    breaks: [1, 100, 500, 1000, 5000, 20000],
    fmtBreak: (v) => fmt.format(v),
    value: (t) => t.units,
  },
};
const POP = countyData.population ?? {};
const HAS_POP = Object.keys(POP).length > 0;
const rampLabels = (m) => m.breaks.map((b, i) => {
  if (i === m.breaks.length - 1) return `${m.fmtBreak(b)}+`;
  if (m === METRICS.perCapita) return i === 0 ? `Under ${m.breaks[1]}` : `${b}–${m.breaks[i + 1]}`;
  return `${m.fmtBreak(b)}–${fmt.format(m.breaks[i + 1] - 1)}`;
});
const STATE_ABBR = { '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', 10: 'DE', 11: 'DC', 12: 'FL', 13: 'GA', 15: 'HI', 16: 'ID', 17: 'IL', 18: 'IN', 19: 'IA', 20: 'KS', 21: 'KY', 22: 'LA', 23: 'ME', 24: 'MD', 25: 'MA', 26: 'MI', 27: 'MN', 28: 'MS', 29: 'MO', 30: 'MT', 31: 'NE', 32: 'NV', 33: 'NH', 34: 'NJ', 35: 'NM', 36: 'NY', 37: 'NC', 38: 'ND', 39: 'OH', 40: 'OK', 41: 'OR', 42: 'PA', 44: 'RI', 45: 'SC', 46: 'SD', 47: 'TN', 48: 'TX', 49: 'UT', 50: 'VT', 51: 'VA', 53: 'WA', 54: 'WV', 55: 'WI', 56: 'WY', 60: 'AS', 66: 'GU', 69: 'MP', 72: 'PR', 78: 'VI' };
// Independent cities (Virginia's, plus Baltimore, St. Louis and Carson City)
// have county codes of 500 and up; Alaska has boroughs and census areas, and
// Puerto Rico municipios, so neither gets a suffix.
const countyLabel = (f) => {
  const st = f.id.slice(0, 2), co = +f.id.slice(2);
  const suffix = ['51', '24', '29', '32'].includes(st) && co >= 500 ? ' city'
    : st === '22' ? ' Parish'
      : ['02', '72', '60', '66', '69', '78'].includes(st) ? ''
        : ' County';
  return `${f.properties.name}${suffix}, ${STATE_ABBR[st] ?? ''}`;
};
const stateLines = mesh(us, us.objects.states, (a, b) => a !== b);
const outline = mesh(us, us.objects.states, (a, b) => a === b);

// Survives redraws on resize, so the slider keeps its place.
const state = { year: null, playing: null, counties: true, view: 'dots', metric: HAS_POP ? 'perCapita' : 'units' };

const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function renderMap(el, devs, f, geo) {
  const width = Math.min(el.clientWidth || 880, 880);
  const height = Math.round(width * 0.62);
  const narrow = width < 520;
  const years = devs.map((d) => d.yearOpened).filter((y) => y != null);
  const minYear = Math.min(...years), maxYear = Math.max(...years);
  const unknownYear = devs.filter((d) => d.yearOpened == null);
  if (state.year == null || state.year > maxYear || state.year < minYear) state.year = maxYear;

  const projection = geoAlbersUsaTerritories().fitSize([width, height], statesGeo);
  const path = geoPath(projection);
  const r = scaleSqrt().domain([0, Math.max(...devs.map((d) => d.units))]).range([0.5, narrow ? 7 : 12]);

  // Project once; drop points the composite projection can't place.
  const pts = devs.map((d) => ({ d, p: projection([d.lon, d.lat]) })).filter((x) => x.p)
    .sort((a, b) => b.d.units - a.d.units);

  const wrap = document.createElement('div');
  wrap.className = 'map';

  // Controls: the year readout doubles as the live summary for screen readers.
  const controls = document.createElement('div');
  controls.className = 'map__controls';
  controls.innerHTML = `
    <button type="button" class="map__play" aria-label="Play the years from ${minYear} to ${maxYear}">Play</button>
    <label class="map__slider">
      <span class="visually-hidden">Show developments opened by</span>
      <input type="range" min="${minYear}" max="${maxYear}" step="1" value="${state.year}" />
    </label>
    <div class="map__view" role="group" aria-label="Map view">
      <button type="button" data-view="dots" aria-pressed="${state.view === 'dots'}">Developments</button>
      <button type="button" data-view="counties" aria-pressed="${state.view === 'counties'}">Counties</button>
    </div>
    <label class="map__toggle"><input type="checkbox" ${state.counties ? 'checked' : ''} /> County lines</label>
    <div class="map__view map__metric" role="group" aria-label="County shading"${HAS_POP ? '' : ' hidden'}>
      ${Object.entries(METRICS).map(([k, m]) => `<button type="button" data-metric="${k}" aria-pressed="${state.metric === k}">${m.label}</button>`).join('')}
    </div>
    <p class="map__readout" aria-live="polite"></p>`;
  const playBtn = controls.querySelector('.map__play');
  const slider = controls.querySelector('input');
  const readout = controls.querySelector('.map__readout');
  const countyToggle = controls.querySelector('.map__toggle input');

  const viewBtns = [...controls.querySelectorAll('.map__view button[data-view]')];
  const metricGroup = controls.querySelector('.map__metric');
  const metricBtns = [...metricGroup.querySelectorAll('button')];
  const toggleLabel = controls.querySelector('.map__toggle');

  const key = document.createElement('div');
  key.className = 'chart-legend map__key';
  const dotsKey = `
    <span><i class="map__keydot" style="background:${C.series}"></i>Public housing development</span>
    <span><i class="map__keydot" style="background:${C.series};box-shadow:0 0 0 2px ${C.brick}"></i>Some units slated for demolition or sale</span>
    <span><i class="map__keydot" style="background:${C.brick}"></i>All units slated for demolition or sale</span>`;
  const countiesKey = () => {
    const m = METRICS[state.metric];
    const labels = rampLabels(m);
    return `<span class="map__ramp-label">${m.legend}</span>
    <span class="map__ramp">${RAMP.map((c, i) => `<span><i style="background:${c}"></i>${labels[i]}</span>`).join('')}
    <span><i style="background:#ffffff;border:1px solid #c5d0d8"></i>None</span>
    ${state.metric === 'perCapita' ? '<span><i style="background:repeating-linear-gradient(45deg,#fff 0 2px,#9fb6cf 2px 3.5px);border:1px solid #c5d0d8"></i>Population not available</span>' : ''}</span>`;
  };

  const svg = select(document.createElementNS('http://www.w3.org/2000/svg', 'svg'))
    .attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height)
    .attr('aria-hidden', 'true').style('max-width', '100%').style('height', 'auto');
  svg.append('defs').html('<pattern id="nopop" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#ffffff"/><line x1="0" y1="0" x2="0" y2="5" stroke="#9fb6cf" stroke-width="1.2"/></pattern>');
  const land = svg.append('path').datum(statesGeo).attr('d', path).attr('fill', '#f3f6f8');
  const countyFill = svg.append('g').selectAll('path').data(countiesGeo).join('path')
    .attr('d', path).attr('fill', 'none').attr('class', 'map__county');
  const counties = svg.append('path').datum(countyLines).attr('d', path).attr('fill', 'none').attr('stroke', '#d3dce3').attr('stroke-width', narrow ? 0.25 : 0.45)
    .attr('display', state.counties ? null : 'none');
  countyToggle.addEventListener('change', () => {
    state.counties = countyToggle.checked;
    setView(state.view);
  });
  svg.append('path').datum(stateLines).attr('d', path).attr('fill', 'none').attr('stroke', '#a9bccc').attr('stroke-width', narrow ? 0.6 : 0.8);
  svg.append('path').datum(outline).attr('d', path).attr('fill', 'none').attr('stroke', '#9fb6cf').attr('stroke-width', 0.9);

  // Brick marks developments whose units are slated for demolition or sale:
  // filled when all of them are, outlined when only some are.
  const allSlated = (d) => d.pipeline > 0 && d.pipeline >= d.units;
  const someSlated = (d) => d.pipeline > 0 && d.pipeline < d.units;
  const dotsLayer = svg.append('g');
  const dots = dotsLayer
    .selectAll('circle').data(pts).join('circle')
    .attr('cx', (x) => x.p[0]).attr('cy', (x) => x.p[1]).attr('r', (x) => r(x.d.units))
    .attr('fill', (x) => (allSlated(x.d) ? C.brick : C.series))
    .attr('fill-opacity', (x) => (allSlated(x.d) ? 0.75 : 0.42))
    .attr('stroke', (x) => (someSlated(x.d) ? C.brick : 'white'))
    .attr('stroke-width', (x) => (someSlated(x.d) ? 1.1 : 0.3));

  // Newest additions for the selected year get a dark ring, so pressing Play
  // shows where each year's openings landed. (Brick is reserved for closures.)
  const ring = svg.append('g').attr('fill', 'none').attr('stroke', C.ink).attr('stroke-width', 1.4);

  const tip = document.createElement('div');
  tip.className = 'map__tip';
  tip.hidden = true;
  const frame = document.createElement('div');
  frame.className = 'map__frame';
  frame.append(svg.node(), tip);

  // Units per county for the developments currently shown.
  let countyTotals = new Map();

  function setView(view) {
    state.view = view;
    viewBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
    const choro = view === 'counties';
    dotsLayer.attr('display', choro ? 'none' : null);
    ring.attr('display', choro ? 'none' : null);
    countyFill.attr('pointer-events', choro ? 'all' : 'none');
    land.attr('fill', choro ? '#ffffff' : '#f3f6f8');
    counties.attr('display', choro || state.counties ? null : 'none');
    toggleLabel.hidden = choro;
    metricGroup.hidden = !choro || !HAS_POP;
    metricBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.metric === state.metric)));
    key.innerHTML = choro ? countiesKey() : dotsKey;
    apply(state.year);
  }
  viewBtns.forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  metricBtns.forEach((b) => b.addEventListener('click', () => { state.metric = b.dataset.metric; setView('counties'); }));

  let visible = pts;
  let delaunay = Delaunay.from(pts, (x) => x.p[0], (x) => x.p[1]);

  function apply(year) {
    state.year = year;
    slider.value = year;
    const atEnd = year >= maxYear;
    // Developments with no year opened are only shown on the full, current view.
    const show = (d) => (d.yearOpened == null ? atEnd : d.yearOpened <= year);
    dots.attr('display', (x) => (show(x.d) ? null : 'none'));
    visible = pts.filter((x) => show(x.d));
    delaunay = Delaunay.from(visible, (x) => x.p[0], (x) => x.p[1]);
    const fresh = pts.filter((x) => x.d.yearOpened === year);
    ring.selectAll('circle').data(atEnd ? [] : fresh).join('circle')
      .attr('cx', (x) => x.p[0]).attr('cy', (x) => x.p[1]).attr('r', (x) => r(x.d.units) + 1.5);
    const units = visible.reduce((s, x) => s + x.d.units, 0);
    countyTotals = new Map();
    for (const x of visible) {
      const c = countyTotals.get(x.d.county) ?? { units: 0, devs: 0 };
      c.units += x.d.units; c.devs++;
      countyTotals.set(x.d.county, c);
    }
    const m = METRICS[state.metric];
    const shade = scaleThreshold().domain(m.breaks.slice(1)).range(RAMP);
    countyFill.attr('fill', (c) => {
      const t = countyTotals.get(c.id);
      if (state.view !== 'counties' || !(t?.units > 0)) return 'none';
      const v = m.value(t, POP[c.id]);
      return v == null ? 'url(#nopop)' : shade(v);
    });
    const withUnits = [...countyTotals.values()].filter((c) => c.units > 0).length;
    readout.textContent = state.view === 'counties'
      ? (atEnd
        ? `${fmt.format(withUnits)} of ${fmt.format(countiesGeo.length)} counties have public housing today, ${fmt.format(units)} units in all.`
        : `Opened by ${year}: today's developments in ${fmt.format(withUnits)} counties, ${fmt.format(units)} units.`)
      : atEnd
      ? `All ${fmt.format(visible.length)} developments in HUD's records today, ${fmt.format(units)} units${unknownYear.length ? ` (including ${unknownYear.length} with no recorded opening year)` : ''}.`
      : `Opened by ${year}: ${fmt.format(visible.length)} of today's developments, ${fmt.format(units)} units.${fresh.length ? ` ${fmt.format(fresh.length)} opened in ${year} (ringed).` : ''}`;
    tip.hidden = true;
  }

  function stop() {
    if (state.playing) cancelAnimationFrame(state.playing);
    state.playing = null;
    playBtn.textContent = 'Play';
    playBtn.setAttribute('aria-pressed', 'false');
  }

  function play() {
    if (reduceMotion()) { apply(maxYear); return; }
    if (state.year >= maxYear) apply(minYear);
    playBtn.textContent = 'Pause';
    playBtn.setAttribute('aria-pressed', 'true');
    const msPerYear = 110;
    let last = performance.now();
    const step = (now) => {
      if (!wrap.isConnected) { stop(); return; }
      if (now - last >= msPerYear) {
        last = now;
        const next = state.year + 1;
        apply(next);
        if (next >= maxYear) { stop(); return; }
      }
      state.playing = requestAnimationFrame(step);
    };
    state.playing = requestAnimationFrame(step);
  }

  slider.addEventListener('input', () => { stop(); apply(+slider.value); });
  playBtn.addEventListener('click', () => (state.playing ? stop() : play()));

  const place = (px, py, flip) => {
    const scale = svg.node().clientWidth / width;
    tip.style.left = `${px * scale}px`;
    tip.style.top = `${py * scale}px`;
    tip.classList.toggle('map__tip--left', flip);
    tip.hidden = false;
  };

  // Tooltip: the county under the pointer, or the nearest visible dot.
  svg.on('pointermove', (event) => {
    if (state.view === 'counties') {
      const c = select(event.target).datum();
      if (!c?.properties) { tip.hidden = true; return; }
      const t = countyTotals.get(c.id);
      tip.innerHTML = '';
      const name = document.createElement('strong');
      name.textContent = countyLabel(c);
      const pop = POP[c.id];
      const lines = t
        ? [`${fmt.format(t.units)} units in ${fmt.format(t.devs)} development${t.devs === 1 ? '' : 's'}`,
          pop ? `${((t.units / pop) * 1000).toFixed(1)} per 1,000 residents (pop. ${fmt.format(pop)})` : 'Population not available']
        : ['No public housing in HUD\'s records', ...(pop ? [`Pop. ${fmt.format(pop)}`] : [])];
      tip.append(name);
      for (const l of lines) tip.append(document.createElement('br'), document.createTextNode(l));
      const [px, py] = path.centroid(c);
      place(px, py, px > width * 0.6);
      return;
    }
    const [mx, my] = [event.offsetX * (width / svg.node().clientWidth), event.offsetY * (height / svg.node().clientHeight)];
    const i = delaunay.find(mx, my);
    const hit = visible[i];
    if (!hit || Math.hypot(hit.p[0] - mx, hit.p[1] - my) > Math.max(10, r(hit.d.units) + 4)) { tip.hidden = true; return; }
    const d = hit.d;
    tip.innerHTML = '';
    const name = document.createElement('strong');
    name.textContent = d.name;
    tip.append(name, document.createElement('br'),
      document.createTextNode(`${d.city}, ${d.st}`), document.createElement('br'),
      document.createTextNode(`${fmt.format(d.units)} units${d.yearOpened ? ` · opened ${d.yearOpened}` : ''}`));
    if (d.pipeline > 0) {
      const slated = document.createElement('span');
      slated.className = 'map__tipflag';
      slated.textContent = allSlated(d) ? 'All units slated for demolition or sale' : `${fmt.format(d.pipeline)} units slated for demolition or sale`;
      tip.append(document.createElement('br'), slated);
    }
    place(hit.p[0], hit.p[1], hit.p[0] > width * 0.6);
  });
  svg.on('pointerleave', () => { tip.hidden = true; });

  wrap.append(controls, key, frame,
    dataTable('Public housing units by state or territory', ['State or territory', 'Units'],
      geo.states.map((s) => [s.st, fmt.format(s.units)])));
  setView(state.view);
  void f;
  return wrap;
}
