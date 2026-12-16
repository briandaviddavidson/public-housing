// Shared chart tokens. Series colors were checked with the dataviz palette
// validator (lightness, chroma, CVD separation, contrast on white): all pass.
export const C = {
  ink: '#1b1f24',
  muted: '#5d6164',
  blueprint: '#1f3a5f',
  series: '#2563a8', // "still public housing"
  brick: '#b4533c', // "slated to leave / no longer"
  grid: '#d6dee4',
};

export const fmt = new Intl.NumberFormat('en-US');
export const compact = (n) => (n === 0 ? '0' : n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}K` : String(n));

export const plotStyle = { fontFamily: 'Archivo, system-ui, sans-serif', fontSize: '13px', color: C.ink, background: 'transparent' };

export function dataTable(caption, columns, rows) {
  const el = document.createElement('details');
  el.className = 'datatable';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  el.innerHTML = `<summary>Show the data</summary>
    <table><caption class="visually-hidden">${esc(caption)}</caption>
      <thead><tr>${columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>`;
  return el;
}

export function legend(items) {
  const el = document.createElement('div');
  el.className = 'chart-legend';
  for (const { label, color, dashed } of items) {
    const s = document.createElement('span');
    const sw = document.createElement('i');
    sw.className = 'chart-legend__swatch';
    if (dashed) sw.style.border = `1.5px dashed ${color}`;
    else sw.style.background = color;
    s.append(sw, document.createTextNode(label));
    el.append(s);
  }
  return el;
}
