// Hero: a "site plan" of the public housing stock at its peak. One square per
// 1,000 units. Squares still standing are solid; the units lost since the peak
// are dashed outlines, the drafting convention for "to be demolished."
// Every number comes from findings.json.

const fmt = new Intl.NumberFormat('en-US');

export function renderHero(f) {
  const { peak, latest } = f.trend;
  const per = 1000;
  const total = Math.round(peak.units / per);
  const kept = Math.round(latest.units / per);

  const cols = 50;
  const cell = 12;
  const size = 9;
  const rows = Math.ceil(total / cols);
  const w = cols * cell;
  const h = rows * cell;

  let squares = '';
  for (let i = 0; i < total; i++) {
    const x = (i % cols) * cell;
    const y = Math.floor(i / cols) * cell;
    const cls = i < kept ? 'unit' : 'unit unit--lost';
    squares += `<rect class="${cls}" x="${x + 0.5}" y="${y + 0.5}" width="${size}" height="${size}"/>`;
  }

  const lost = peak.units - latest.units;
  const el = document.createElement('header');
  el.className = 'hero';
  el.innerHTML = `
    <div class="hero__inner">
      <h1>America stopped building public housing</h1>
      <p class="hero__dek">${fmt.format(peak.units)} public housing units stood in ${peak.year}.
        By ${latest.year}, ${fmt.format(lost)} of them were gone: demolished, sold off,
        or converted to other kinds of subsidy. The rest are getting old, and so are the people in them.</p>
      <svg class="hero__plan" viewBox="0 0 ${w} ${h}" role="img"
        aria-label="${total} squares, one per thousand public housing units at the ${peak.year} peak. ${kept} are solid, still in the stock in ${latest.year}; ${total - kept} are dashed outlines, lost since.">
        ${squares}
      </svg>
      <div class="hero__legend" aria-hidden="true">
        <span><i class="swatch swatch--kept"></i>1,000 units still public housing in ${latest.year}</span>
        <span><i class="swatch swatch--lost"></i>1,000 units lost since ${peak.year}</span>
      </div>
    </div>`;
  return el;
}
