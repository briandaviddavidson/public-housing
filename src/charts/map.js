// Sheet 4: every public housing development still in HUD's records, sized by
// units, over county and state boundaries, with a year slider. The slider
// shows developments by the year they opened; HUD's current records don't
// include developments that were demolished, so earlier years show only what
// still stands today.
//
// Drawn with d3 (not Plot) so the slider can show and hide 6,000 dots without
// rebuilding the map. Albers projection with Puerto Rico, the Virgin Islands
// and Guam inset: Puerto Rico's housing agency is the second largest.
import { geoPath, scaleSqrt, Delaunay, select } from 'd3';
import { feature, mesh } from 'topojson-client';
import us from 'us-atlas/counties-10m.json';
import { geoAlbersUsaTerritories } from 'd3-composite-projections';
import { C, fmt, dataTable } from './theme.js';

export const mapSource = 'HUD Public Housing Developments and Buildings (eGIS). One dot per HUD project, sized by units; year opened is the median date of full availability of its buildings. County and state boundaries: U.S. Census Bureau via us-atlas.';

const statesGeo = feature(us, us.objects.states);
const countyLines = mesh(us, us.objects.counties, (a, b) => a !== b && a.id.slice(0, 2) === b.id.slice(0, 2));
const stateLines = mesh(us, us.objects.states, (a, b) => a !== b);
const outline = mesh(us, us.objects.states, (a, b) => a === b);

// Survives redraws on resize, so the slider keeps its place.
const state = { year: null, playing: null, counties: true };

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
    <label class="map__toggle"><input type="checkbox" ${state.counties ? 'checked' : ''} /> County lines</label>
    <p class="map__readout" aria-live="polite"></p>`;
  const playBtn = controls.querySelector('.map__play');
  const slider = controls.querySelector('input');
  const readout = controls.querySelector('.map__readout');
  const countyToggle = controls.querySelector('.map__toggle input');

  const key = document.createElement('div');
  key.className = 'chart-legend map__key';
  key.innerHTML = `
    <span><i class="map__keydot" style="background:${C.series}"></i>Public housing development</span>
    <span><i class="map__keydot" style="background:${C.series};box-shadow:0 0 0 2px ${C.brick}"></i>Some units slated for demolition or sale</span>
    <span><i class="map__keydot" style="background:${C.brick}"></i>All units slated for demolition or sale</span>`;

  const svg = select(document.createElementNS('http://www.w3.org/2000/svg', 'svg'))
    .attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height)
    .attr('aria-hidden', 'true').style('max-width', '100%').style('height', 'auto');
  svg.append('path').datum(statesGeo).attr('d', path).attr('fill', '#f3f6f8');
  const counties = svg.append('path').datum(countyLines).attr('d', path).attr('fill', 'none').attr('stroke', '#d3dce3').attr('stroke-width', narrow ? 0.25 : 0.45)
    .attr('display', state.counties ? null : 'none');
  countyToggle.addEventListener('change', () => {
    state.counties = countyToggle.checked;
    counties.attr('display', state.counties ? null : 'none');
  });
  svg.append('path').datum(stateLines).attr('d', path).attr('fill', 'none').attr('stroke', '#a9bccc').attr('stroke-width', narrow ? 0.6 : 0.8);
  svg.append('path').datum(outline).attr('d', path).attr('fill', 'none').attr('stroke', '#9fb6cf').attr('stroke-width', 0.9);

  // Brick marks developments whose units are slated for demolition or sale:
  // filled when all of them are, outlined when only some are.
  const allSlated = (d) => d.pipeline > 0 && d.pipeline >= d.units;
  const someSlated = (d) => d.pipeline > 0 && d.pipeline < d.units;
  const dots = svg.append('g')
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
    readout.textContent = atEnd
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

  // Tooltip: nearest visible dot within reach of the pointer.
  svg.on('pointermove', (event) => {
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
    const scale = svg.node().clientWidth / width;
    tip.style.left = `${hit.p[0] * scale}px`;
    tip.style.top = `${hit.p[1] * scale}px`;
    tip.classList.toggle('map__tip--left', hit.p[0] > width * 0.6);
    tip.hidden = false;
  });
  svg.on('pointerleave', () => { tip.hidden = true; });

  wrap.append(controls, key, frame,
    dataTable('Public housing units by state or territory', ['State or territory', 'Units'],
      geo.states.map((s) => [s.st, fmt.format(s.units)])));
  apply(state.year);
  void f;
  return wrap;
}
