// A chart "sheet": title (the finding), caption (from findings.json), the chart,
// and a title block carrying the sheet number and source line.

let count = 0;

export function sheet({ title, caption, source, alt, render }) {
  count += 1;
  const id = `sheet-${count}`;
  const el = document.createElement('figure');
  el.className = 'sheet';
  el.setAttribute('aria-labelledby', `${id}-title`);
  el.style.margin = '';
  el.innerHTML = `
    <div class="sheet__body">
      <h3 class="sheet__title" id="${id}-title"></h3>
      <p class="sheet__caption"></p>
      <div class="sheet__chart" role="img"></div>
    </div>
    <figcaption class="titleblock">
      <div class="titleblock__sheet">Sheet ${count}</div>
      <div class="titleblock__source"></div>
    </figcaption>`;
  el.querySelector('.sheet__title').textContent = title;
  el.querySelector('.sheet__caption').textContent = caption;
  el.querySelector('.titleblock__source').textContent = `Source: ${source}`;
  const chart = el.querySelector('.sheet__chart');
  chart.setAttribute('aria-label', alt);
  const node = render(chart);
  if (node) chart.append(node);
  return el;
}
