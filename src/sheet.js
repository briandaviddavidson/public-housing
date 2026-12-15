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
  // Draw once the sheet is in the page and knows its width, and redraw when
  // the width changes (rotation, resize). Keep the data table's open state.
  let lastWidth = 0;
  const draw = () => {
    const w = Math.round(chart.clientWidth);
    if (!w || w === lastWidth) return;
    lastWidth = w;
    const wasOpen = chart.querySelector('details')?.open;
    const node = render(chart);
    chart.replaceChildren(...(node ? [node] : []));
    if (wasOpen) chart.querySelector('details').open = true;
  };
  new ResizeObserver(draw).observe(chart);
  return el;
}
