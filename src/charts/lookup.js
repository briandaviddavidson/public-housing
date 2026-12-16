// Sheet 6: "Public housing near you." Search by city, ZIP, development or
// housing agency, or use the browser's location, and see the nearest
// developments with HUD's own figures for each. Runs entirely in the page:
// no location or search text leaves the browser.
import { C, fmt } from './theme.js';

const TYPES = { SF: 'Single-family houses', SD: 'Semi-detached houses', RW: 'Rowhouses', WU: 'Walk-up apartments', ES: 'Elevator building', OTHER: 'Other' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function km(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function card(d, agencies, distKm) {
  const stat = (label, v, missing = 'not reported') => `<div><dt>${label}</dt><dd>${v ?? `<span class="na">${missing}</span>`}</dd></div>`;
  const miles = distKm != null ? `${(distKm * 0.621371).toFixed(distKm < 16 ? 1 : 0)} mi away · ` : '';
  return `<li class="dev">
    <h4 class="dev__name">${esc(d.name)}</h4>
    <p class="dev__where">${miles}${esc(d.city)}, ${esc(d.st)} ${esc(d.zip)}${d.precise ? '' : ' · approximate location'}<br>${esc(agencies[d.pha] ?? d.pha)}</p>
    <dl class="dev__stats">
      ${stat('Units', fmt.format(d.units))}
      ${stat('Opened', d.yearOpened)}
      ${stat('Building type', TYPES[d.type] ?? null)}
      ${stat('Occupied', d.pctOccupied != null ? `${d.pctOccupied}%` : null)}
      ${stat('Avg. tenant rent', d.rent != null ? `$${fmt.format(d.rent)}/mo` : null)}
      ${stat('Head aged 62+', d.pct62 != null ? `${d.pct62}%` : null)}
      ${stat('Avg. wait to get in', d.waitMonths ? `${d.waitMonths} months` : null, 'not available')}
    </dl>
    ${d.pipeline > 0 ? `<p class="dev__flag" style="border-color:${C.brick}">${fmt.format(d.pipeline)} of its units are in buildings slated for demolition or sale.</p>` : ''}
  </li>`;
}

export function renderLookup(el, devs, agencies) {
  const wrap = document.createElement('div');
  wrap.className = 'lookup';
  wrap.innerHTML = `
    <form class="lookup__form" role="search">
      <label for="lookup-q">City, ZIP code, development or housing agency</label>
      <div class="lookup__row">
        <input id="lookup-q" type="search" autocomplete="off" placeholder="e.g. Baltimore, 10029, Queensbridge" />
        <button type="submit">Search</button>
        <button type="button" class="lookup__geo">Use my location</button>
      </div>
    </form>
    <p class="lookup__status" role="status" aria-live="polite"></p>
    <ol class="lookup__results"></ol>`;
  const input = wrap.querySelector('input');
  const status = wrap.querySelector('.lookup__status');
  const list = wrap.querySelector('.lookup__results');

  const show = (rows, msg, origin) => {
    status.textContent = msg;
    list.innerHTML = rows.map((d) => card(d, agencies, origin ? km(origin, d) : null)).join('');
  };

  const nearest = (origin, label) => {
    const rows = devs.map((d) => ({ d, k: km(origin, d) })).sort((a, b) => a.k - b.k).slice(0, 8).map((x) => x.d);
    show(rows, `The ${rows.length} public housing developments nearest ${label}.`, origin);
  };

  const search = (q) => {
    const s = q.trim().toLowerCase();
    if (!s) { show([], 'Type a city, ZIP code, development name or housing agency.'); return; }
    if (/^\d{5}$/.test(s)) {
      const inZip = devs.filter((d) => d.zip === s);
      if (inZip.length) {
        const c = { lat: inZip.reduce((a, d) => a + d.lat, 0) / inZip.length, lon: inZip.reduce((a, d) => a + d.lon, 0) / inZip.length };
        nearest(c, `ZIP ${s}`);
        return;
      }
      const near = devs.filter((d) => d.zip?.slice(0, 3) === s.slice(0, 3));
      if (near.length) {
        const c = { lat: near.reduce((a, d) => a + d.lat, 0) / near.length, lon: near.reduce((a, d) => a + d.lon, 0) / near.length };
        nearest(c, `the ${s.slice(0, 3)}xx ZIP area (no developments in ${s} itself)`);
        return;
      }
      show([], `No public housing on file in or near ZIP ${s}. Try a city name, or use your location.`);
      return;
    }
    const matches = devs.filter((d) =>
      d.name.toLowerCase().includes(s) || d.city.toLowerCase() === s || `${d.city}, ${d.st}`.toLowerCase() === s
      || (agencies[d.pha] ?? '').toLowerCase().includes(s));
    if (!matches.length) {
      const partial = devs.filter((d) => d.city.toLowerCase().startsWith(s));
      if (partial.length) { show(partial.sort((a, b) => b.units - a.units).slice(0, 8), `${fmt.format(partial.length)} developments in cities starting with "${q.trim()}". Largest first.`); return; }
      show([], `Nothing matched "${q.trim()}". Try a city name, a 5-digit ZIP code, or use your location.`);
      return;
    }
    const units = matches.reduce((a, d) => a + d.units, 0);
    show(matches.sort((a, b) => b.units - a.units).slice(0, 8),
      `${fmt.format(matches.length)} development${matches.length === 1 ? '' : 's'} matched, with ${fmt.format(units)} units. ${matches.length > 8 ? 'Showing the 8 largest.' : ''}`);
  };

  wrap.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); search(input.value); });
  wrap.querySelector('.lookup__geo').addEventListener('click', () => {
    if (!navigator.geolocation) { status.textContent = 'This browser can\'t share its location. Search by city or ZIP instead.'; return; }
    status.textContent = 'Finding your location…';
    navigator.geolocation.getCurrentPosition(
      (p) => nearest({ lat: p.coords.latitude, lon: p.coords.longitude }, 'you'),
      () => { status.textContent = 'Location wasn\'t shared. Search by city or ZIP instead.'; },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  });
  status.textContent = 'Search for a place, or use your location to see the nearest developments.';
  return wrap;
}
