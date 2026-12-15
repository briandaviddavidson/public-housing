import './styles.css';
import { renderHero } from './hero.js';
import { sheet } from './sheet.js';
import { renderTrend, trendAlt, trendSource } from './charts/trend.js';

// findings.json is produced by `npm run findings`. Globbing keeps the build
// working (with a notice) before the data pipeline has been run.
const found = import.meta.glob('../data/findings.json', { eager: true, import: 'default' });
const f = Object.values(found)[0];

const fmt = new Intl.NumberFormat('en-US');
const app = document.getElementById('app');

function section(heading, paragraphs) {
  const wrap = document.createElement('section');
  wrap.className = 'prose';
  const h = document.createElement('h2');
  h.textContent = heading;
  wrap.append(h);
  for (const t of paragraphs) {
    const p = document.createElement('p');
    p.textContent = t;
    wrap.append(p);
  }
  return wrap;
}

if (!f) {
  app.innerHTML = `<main><div class="prose"><p class="notice">No findings yet. Run <code>npm run data</code> to fetch HUD's data and compute the story.</p></div></main>`;
} else {
  app.append(renderHero(f));
  const main = document.createElement('main');
  app.append(main);

  const t = f.trend;
  main.append(section('The count went one way', [
    `Public housing is apartments and houses owned by local housing agencies and paid for by the federal government, rented to low-income households for about 30 percent of their income. HUD's own records put the stock at ${fmt.format(t.peak.units)} units in ${t.peak.year}. By ${t.latest.year} it was ${fmt.format(t.latest.units)}.`,
    'Not every one of those units was torn down. Some were demolished or sold; many others were converted to different federal rental subsidies and still house low-income tenants. What changed is that they are no longer public housing.',
  ]));

  main.append(sheet({
    title: `Public housing has lost ${t.pctLost}% of its units since ${t.peak.year}`,
    caption: `The stock shrank by about ${fmt.format(-t.perYearBeforeRad.perYear)} units a year from ${t.perYearBeforeRad.from} to ${t.perYearBeforeRad.to}. Since ${t.perYearSinceRad.from}, when the first conversions under HUD's Rental Assistance Demonstration (RAD) closed, it has shrunk by about ${fmt.format(-t.perYearSinceRad.perYear)} a year.`,
    source: trendSource,
    alt: trendAlt(f),
    render: (el) => renderTrend(el, f),
  }));
}
