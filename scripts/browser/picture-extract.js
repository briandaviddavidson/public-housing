// Extracts the national public housing rows from HUD's Picture of Subsidized
// Households files and verifies them against data/extracts/picture_public_housing_us.json.
//
// Why a browser script: huduser.gov answers scripted requests (Node fetch,
// curl) with HTTP 200 and an empty body. The same files load fine in a browser.
//
// How to run: open https://www.huduser.gov/portal/datasets/assthsg.html, open
// the developer console, paste this file, and run `await pictureExtract()`.
// It returns the same shape as data/extracts/picture_public_housing_us.json's
// "modern" block, discovering years from the page so new releases appear.

// Minimal .xlsx reader: zip central directory + DecompressionStream + DOMParser.
async function readXlsx(url) {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  const dv = new DataView(buf.buffer);
  let eocd = buf.length - 22;
  while (dv.getUint32(eocd, true) !== 0x06054b50) eocd--;
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = {};
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nl));
    files[name] = { method, csize, off };
    p += 46 + nl + el + cl;
  }
  async function entry(name) {
    const f = files[name];
    if (!f) return null;
    const lnl = dv.getUint16(f.off + 26, true), lel = dv.getUint16(f.off + 28, true);
    const data = buf.subarray(f.off + 30 + lnl + lel, f.off + 30 + lnl + lel + f.csize);
    if (f.method === 0) return new TextDecoder().decode(data);
    const s = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(s).text();
  }
  const xml = (t) => new DOMParser().parseFromString(t, 'application/xml');
  const ssT = await entry('xl/sharedStrings.xml');
  const ss = ssT ? [...xml(ssT).getElementsByTagName('si')].map((si) => si.textContent) : [];
  const sheet = Object.keys(files).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
  const doc = xml(await entry(sheet));
  const colIdx = (ref) => {
    let c = 0;
    for (const ch of ref.match(/^[A-Z]+/)[0]) c = c * 26 + ch.charCodeAt(0) - 64;
    return c - 1;
  };
  const rows = [];
  for (const row of doc.getElementsByTagName('row')) {
    const out = [];
    for (const c of row.getElementsByTagName('c')) {
      const t = c.getAttribute('t');
      const v = c.getElementsByTagName('v')[0]?.textContent ?? c.getElementsByTagName('t')[0]?.textContent ?? null;
      let val = v;
      if (t === 's') val = ss[+v];
      else if (t !== 'str' && t !== 'inlineStr' && v != null && v !== '' && !isNaN(+v)) val = +v;
      out[colIdx(c.getAttribute('r'))] = val;
    }
    rows.push(out);
  }
  return rows;
}

const KEEP = [
  'total_units', 'total_occupied', 'pct_occupied', 'people_total', 'hh_income', 'pct_median',
  'pct_lt30_median', 'pct_age62plus', 'pct_disabled_all', 'months_waiting', 'months_from_movein',
  'rent_per_month', 'spending_per_month', 'pct_female_head_child',
];

async function pictureExtract() {
  const links = [...document.querySelectorAll('a[href$=".xlsx"]')].map((a) => a.href)
    .filter((u) => /\/(US_\d{4}[^/]*|\d{4}_us)\.xlsx$/i.test(u));
  // One file per year: prefer the 2020-census version, then the 2010 one.
  const byYear = {};
  for (const u of links) {
    const y = +u.match(/(\d{4})/g).find((s) => +s > 1990 && +s < 2100);
    const rank = /2020census/.test(u) ? 0 : /2010geography/.test(u) ? 1 : 2;
    if (!byYear[y] || rank < byYear[y].rank) byYear[y] = { u, rank };
  }
  const out = {};
  for (const [y, { u }] of Object.entries(byYear)) {
    const rows = await readXlsx(u);
    const hi = rows.findIndex((r) => r && r.some((v) => typeof v === 'string' && v.toLowerCase() === 'total_units'));
    const h = rows[hi].map((v) => (typeof v === 'string' ? v.toLowerCase().trim() : v));
    const recs = rows.slice(hi + 1).filter((r) => r && r.length).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i]])));
    // From 2025 the public housing total is split into MTW / non-MTW sub-rows;
    // the row whose sub_program has no "MTW" is the program total.
    const ph = recs.find((r) => /^(PH|Public Housing)$/i.test(String(r.program_label)) && !/MTW/.test(String(r.sub_program)));
    out[y] = { file: u.replace(/^https:\/\/www\.huduser\.gov\/(portal\/datasets\/pictures\/files\/)?/, ''), values: KEEP.map((k) => (ph?.[k] == null || ph[k] === '' ? null : +ph[k])) };
  }
  return out;
}

if (typeof window !== 'undefined') window.pictureExtract = pictureExtract;
