import './styles.css';
import { renderHero } from './hero.js';
import { sheet } from './sheet.js';
import { renderTrend, trendAlt, trendSource } from './charts/trend.js';
import { renderDecades, decadesAlt, decadesSource } from './charts/decades.js';
import { renderSize, sizeAlt, sizeSource } from './charts/size.js';
import { renderResidents, residentsAlt, residentsSource } from './charts/residents.js';
import geo from '../data/processed/size_geo_summary.json';

// findings.json is produced by `npm run findings`. Globbing keeps the build
// working (with a notice) before the data pipeline has been run.
const found = import.meta.glob('../data/findings.json', { eager: true, import: 'default' });
const f = Object.values(found)[0];

const fmt = new Intl.NumberFormat('en-US');
const app = document.getElementById('app');

function section(heading, paragraphs) {
  const wrap = document.createElement('section');
  wrap.className = 'prose';
  if (heading) {
    const h = document.createElement('h2');
    h.textContent = heading;
    wrap.append(h);
  }
  for (const t of paragraphs) {
    const p = document.createElement('p');
    p.textContent = t;
    wrap.append(p);
  }
  return wrap;
}

// The map and the lookup share the 6,000-row developments file; load it once,
// after the first charts, as its own chunk.
let devsPromise;
function loadDevelopments() {
  devsPromise ??= import('../data/processed/developments.json').then(({ default: d }) => ({
    agencies: d.agencies,
    rows: d.rows.map((r) => Object.fromEntries(d.fields.map((k, i) => [k, r[i]]))),
  }));
  return devsPromise;
}

function lazySheet(opts, load) {
  return sheet({
    ...opts,
    render: (el) => {
      const holder = document.createElement('p');
      holder.className = 'loading';
      holder.textContent = 'Loading HUD\'s development records…';
      load(el).then((node) => {
        if (holder.isConnected) holder.replaceWith(node);
      });
      return holder;
    },
  });
}

if (!f) {
  app.innerHTML = `<main><div class="prose"><p class="notice">No findings yet. Run <code>npm run data</code> to fetch HUD's data and compute the story.</p></div></main>`;
} else {
  app.append(renderHero(f));
  const main = document.createElement('main');
  app.append(main);
  const t = f.trend, s = f.stock, z = f.size, a = f.agencies, r = f.residents;

  main.append(section('The count went one way', [
    `Public housing is apartments and houses owned by local housing agencies and paid for by the federal government, rented to low-income households for about 30 percent of their income. HUD's own records put the stock at ${fmt.format(t.peak.units)} units in ${t.peak.year}. By ${t.latest.year} it was ${fmt.format(t.latest.units)}.`,
    'Not every one of those units was torn down. Some were demolished or sold; many others were converted to different federal rental subsidies and still house low-income tenants. What changed is that they are no longer public housing.',
  ]));
  main.append(sheet({
    title: `Public housing has lost ${t.pctLost}% of its units since ${t.peak.year}`,
    caption: `The stock shrank by about ${fmt.format(-t.perYearBeforeRad.perYear)} units a year from ${t.perYearBeforeRad.from} to ${t.perYearBeforeRad.to}. Since ${t.perYearSinceRad.from}, when the first conversions under HUD's Rental Assistance Demonstration (RAD) closed, it has shrunk by about ${fmt.format(-t.perYearSinceRad.perYear)} a year.`,
    source: trendSource, alt: trendAlt(f),
    render: (el) => renderTrend(el, f),
  }));

  main.append(section('What’s left is old', [
    `The buildings that remain were mostly put up in a single generation. Half of today's units opened in the ${s.medianDecadeOpened}s or earlier, and only ${s.pctOpenedSince1990}% opened in 1990 or later, many of those as replacements for demolished developments.`,
  ]));
  main.append(sheet({
    title: `${s.pct60s70s}% of today's units opened in the 1960s and '70s`,
    caption: `The ${s.biggestDecade.decade}s alone added ${fmt.format(s.biggestDecade.units)} of the units still standing; the 2010s added ${fmt.format(s.units2010s)}. Another ${fmt.format(s.pipelineUnits)} units sit in buildings with a demolition or sale application on file, ${s.pipelinePctBefore1980}% of them in buildings that opened before 1980.`,
    source: decadesSource, alt: decadesAlt(f),
    render: (el) => renderDecades(el, f),
  }));

  main.append(section('Mostly small places, plus a few giants', [
    `The picture of public housing as high-rise towers fits only part of the stock. ${s.elevator.pctBuildings}% of public housing buildings have elevators, yet those buildings hold ${s.elevator.pctUnits}% of the units. The rest are garden apartments, rowhouses and single-family homes.`,
  ]));
  main.append(sheet({
    title: `Half of developments have fewer than 100 units, but the biggest ${z.pctDevs200Plus}% hold half of all units`,
    caption: `${fmt.format(z.under100.developments)} developments (${z.pctDevsUnder100}%) have fewer than 100 units and hold ${z.pctUnitsUnder100}% of the stock. The ${fmt.format(z.thousandPlus.developments)} developments with 1,000 units or more hold ${fmt.format(z.thousandPlus.units)}.`,
    source: sizeSource, alt: sizeAlt(f),
    render: (el) => renderSize(el, f),
  }));

  main.append(section('Where it is', [
    `${fmt.format(a.count)} housing agencies run public housing, and most are small: the median agency has ${fmt.format(a.medianUnits)} units, and ${a.pctUnder250}% have fewer than 250. A handful of big-city agencies hold much of the rest.`,
  ]));
  main.append(lazySheet({
    title: `One in ${['zero','one','two','three','four','five','six','seven','eight','nine'][a.nycha.oneIn] ?? a.nycha.oneIn} public housing units belongs to New York City's housing authority`,
    caption: `NYCHA runs ${fmt.format(a.nycha.units)} units, ${a.nycha.pct}% of the national total. Puerto Rico's agency is next with ${fmt.format(a.puertoRico.units)} (${a.puertoRico.pct}%). The ten largest agencies together hold ${a.top10Pct}% of all units. Drag the slider or press Play to see today's developments appear in the year they opened. Brick marks the ${fmt.format(f.closing.developments)} developments with units slated for demolition or sale; developments already closed aren't in HUD's current records, so they don't appear. Switch to Counties to shade each county by units per 1,000 residents: ${fmt.format(f.counties.withPublicHousing)} of ${fmt.format(f.counties.total)} have any public housing, and nationally there are ${f.counties.nationalPerThousand}. Per resident, it looms largest in Puerto Rico and small towns: ${f.counties.top20Under25k} of the 20 highest-rate counties have fewer than 25,000 people, and ${f.counties.top20PuertoRico} are in Puerto Rico. Among counties of a million or more, Manhattan leads at ${f.counties.largeCountyTop[0].perThousand} per 1,000.`,
    source: `HUD Public Housing Developments and Buildings (eGIS). One dot per HUD project, sized by units. County population: U.S. Census Bureau, Vintage ${f.counties.populationVintage} Population Estimates (Connecticut's former counties: Vintage 2021; not available for the Virgin Islands and Pacific territories, which are hatched). Boundaries: Census Bureau via us-atlas.`,
    alt: `Dot map of ${fmt.format(z.developments)} public housing developments across the U.S. and territories, sized by units, over county boundaries, with a slider that shows developments by the year they opened. Largest clusters: New York City, Puerto Rico, and older cities of the Northeast and Midwest. A table of units by state follows.`,
  }, (el) => Promise.all([loadDevelopments(), import('./charts/map.js')]).then(([d, m]) => m.renderMap(el, d.rows, f, geo))));

  main.append(section('Who lives there now', [
    `About ${(r.people / 1e6).toFixed(1)} million people live in public housing, and ${r.pctLt30Median}% of households earn less than 30 percent of their area's median income. Since ${r.from}, households have been staying longer and getting older, and the wait to get in has grown.`,
  ]));
  main.append(sheet({
    title: 'Residents are older, stay longer, and wait longer to get in',
    caption: `From ${r.from} to ${r.to}, the share of households headed by someone 62 or older rose from ${r.pctAge62Plus[0]}% to ${r.pctAge62Plus[1]}%. The average household has lived in its unit ${(r.monthsSinceMoveIn[1] / 12).toFixed(1)} years, up from ${(r.monthsSinceMoveIn[0] / 12).toFixed(1)}. New residents waited ${r.monthsWaiting[1]} months on average, up from ${r.monthsWaiting[0]}.`,
    source: residentsSource, alt: residentsAlt(f),
    render: (el) => renderResidents(el, f),
  }));

  main.append(section('Public housing near you', [
    'Every development in HUD\'s records, with HUD\'s own figures for each. Your search and location stay in your browser.',
  ]));
  main.append(lazySheet({
    title: 'Find public housing near you',
    caption: 'Search a city, ZIP code, development or housing agency, or use your location.',
    source: `HUD Public Housing Developments (eGIS), data as of ${s.asOf}. Resident figures are HUD's averages for each development; "not reported" means 10 or fewer households reported.`,
    alt: 'Search form and list of public housing developments.',
  }, () => Promise.all([loadDevelopments(), import('./charts/lookup.js')]).then(([d, m]) => m.renderLookup(null, d.rows, d.agencies))));

  const foot = document.createElement('footer');
  foot.innerHTML = `<div class="prose">
    <p>Data: U.S. Department of Housing and Urban Development, <em>A Picture of Subsidized Households</em> and the Public Housing Buildings and Developments datasets. Public housing here excludes Indian Housing, which HUD has counted separately since the 1990s.</p>
    <p>Methods, data quality notes and code: <a href="https://github.com/briandaviddavidson/public-housing">github.com/briandaviddavidson/public-housing</a>.</p>
    <p>A story by <a href="/">Brian Davidson</a>.</p>
  </div>`;
  app.append(foot);
}
