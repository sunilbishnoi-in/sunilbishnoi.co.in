// Tiny SVG/HTML charts for the admin dashboard. No library, CSP-safe (no inline style attributes:
// sizes are set through el.style, which the CSP allows). Text always uses text colours; colour marks carry identity.
// Categorical palette validated for colour-blind separation (dataviz validator: all checks pass on white).
export const PALETTE = ['#c4613d', '#2f6f9f', '#8a8a3a'];
const NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) k === 'class' ? (e.className = v) : e.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
}
function svg(tag, attrs = {}) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
const fmt = (n) => Number(n || 0).toLocaleString('en-IN');
const dayLabel = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
// Round the top of the scale to a friendly number.
const niceMax = (m) => { if (m <= 4) return 4; const p = 10 ** Math.floor(Math.log10(m)); return Math.ceil(m / p * 2) / 2 * p; };

// Shared crosshair + tooltip for time series. `rows` = [{day, ...}], `fmtTip(row)` → [label, value] pairs.
function hoverLayer(box, rows, fmtTip, xAt) {
  const line = el('div', { class: 'ch-cross', 'aria-hidden': 'true' });
  const tip = el('div', { class: 'ch-tip', role: 'status' });
  box.append(line, tip);
  const show = (i) => {
    const r = rows[i];
    const x = xAt(i);
    line.style.left = `${x}%`;
    tip.replaceChildren(el('b', {}, dayLabel(r.day)), ...fmtTip(r).map(([k, v]) => el('span', {}, `${k}: `, el('b', {}, fmt(v)))));
    tip.style.left = `${Math.min(Math.max(x, 12), 88)}%`;
    box.classList.add('ch-on');
  };
  const hide = () => box.classList.remove('ch-on');
  box.addEventListener('pointermove', (e) => {
    const rect = box.getBoundingClientRect();
    const i = Math.round(((e.clientX - rect.left) / rect.width) * (rows.length - 1));
    show(Math.min(rows.length - 1, Math.max(0, i)));
  });
  box.addEventListener('pointerleave', hide);
  // Keyboard: focus the chart and use ← → to move through the days.
  let k = rows.length - 1;
  box.tabIndex = 0;
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') k = Math.max(0, k - 1); else if (e.key === 'ArrowRight') k = Math.min(rows.length - 1, k + 1); else return;
    e.preventDefault(); show(k);
  });
  box.addEventListener('focus', () => show(k));
  box.addEventListener('blur', hide);
}

function axis(rows, max) {
  const n = rows.length;
  const picks = n <= 7 ? rows.map((_, i) => i) : [0, Math.round((n - 1) / 2), n - 1];
  return [
    el('div', { class: 'ch-y', 'aria-hidden': 'true' }, el('span', {}, fmt(max)), el('span', {}, fmt(max / 2)), el('span', {}, '0')),
    el('div', { class: `ch-x${n <= 7 ? ' ch-x--all' : ''}`, 'aria-hidden': 'true' }, picks.map((i) => el('span', {}, dayLabel(rows[i].day)))),
  ];
}

// Area + line for one series (e.g. visitors per day). One series → no legend; the card title names it.
export function areaChart(rows, key, label) {
  const W = 600, H = 180;
  const max = niceMax(Math.max(1, ...rows.map((r) => r[key])));
  const n = rows.length;
  const x = (i) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v) => H - (v / max) * (H - 6) - 2;
  const pts = rows.map((r, i) => `${x(i).toFixed(1)},${y(r[key]).toFixed(1)}`);
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'ch-svg', 'aria-hidden': 'true' });
  const defs = svg('defs');
  const grad = svg('linearGradient', { id: `g-${key}`, x1: 0, y1: 0, x2: 0, y2: 1 });
  grad.append(svg('stop', { offset: '0', 'stop-color': PALETTE[0], 'stop-opacity': '.22' }), svg('stop', { offset: '1', 'stop-color': PALETTE[0], 'stop-opacity': '0' }));
  defs.append(grad);
  s.append(defs);
  for (const g of [0.5, 1]) s.append(svg('line', { x1: 0, x2: W, y1: y(max * g), y2: y(max * g), class: 'ch-grid', 'vector-effect': 'non-scaling-stroke' }));
  s.append(svg('line', { x1: 0, x2: W, y1: H - 1, y2: H - 1, class: 'ch-base', 'vector-effect': 'non-scaling-stroke' }));
  s.append(svg('path', { d: `M0,${H} L${pts.join(' L')} L${W},${H} Z`, fill: `url(#g-${key})` }));
  s.append(svg('path', { d: `M${pts.join(' L')}`, fill: 'none', stroke: PALETTE[0], 'stroke-width': 2, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }));
  const total = rows.reduce((a, r) => a + r[key], 0);
  const box = el('div', { class: 'ch-plot', role: 'img', 'aria-label': `${label}: ${fmt(total)} in ${n} days. Use arrow keys for each day.` }, s);
  hoverLayer(box, rows, (r) => [[label, r[key]]], (i) => (n === 1 ? 50 : (i / (n - 1)) * 100));
  return el('div', { class: 'ch' }, ...axis(rows, max).slice(0, 1), box, axis(rows, max)[1]);
}

// Vertical bars per day (e.g. enquiries). 2px gap between bars, rounded top, flat on the baseline.
export function barChart(rows, key, label) {
  const W = 600, H = 120;
  const max = niceMax(Math.max(1, ...rows.map((r) => r[key])));
  const n = rows.length;
  const slot = W / n;
  const bw = Math.max(1, slot - 2);
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'ch-svg', 'aria-hidden': 'true' });
  s.append(svg('line', { x1: 0, x2: W, y1: H - 0.5, y2: H - 0.5, class: 'ch-base', 'vector-effect': 'non-scaling-stroke' }));
  rows.forEach((r, i) => {
    if (!r[key]) return;
    const h = Math.max(3, (r[key] / max) * (H - 4));
    const x0 = i * slot + 1, y0 = H - h, rr = Math.min(4, bw / 2, h);
    s.append(svg('path', { d: `M${x0},${H} V${y0 + rr} Q${x0},${y0} ${x0 + rr},${y0} H${x0 + bw - rr} Q${x0 + bw},${y0} ${x0 + bw},${y0 + rr} V${H} Z`, fill: PALETTE[1] }));
  });
  const box = el('div', { class: 'ch-plot ch-plot--short', role: 'img', 'aria-label': `${label}: ${fmt(rows.reduce((a, r) => a + r[key], 0))} in ${n} days.` }, s);
  hoverLayer(box, rows, (r) => [[label, r[key]]], (i) => ((i + 0.5) / n) * 100);
  return el('div', { class: 'ch' }, ...axis(rows, max).slice(0, 1), box, axis(rows, max)[1]);
}

// Ranked list with a bar behind each row (pages, sources, countries…).
export function barList(items, { label = (k) => k, value = 'visitors', empty = 'No data yet.' } = {}) {
  if (!items.length) return el('p', { class: 'empty small' }, empty);
  const max = Math.max(1, ...items.map((i) => i[value]));
  return el('ul', { class: 'blist' }, items.map((i) => {
    const bar = el('span', { class: 'blist-bar', 'aria-hidden': 'true' });
    bar.style.width = `${Math.max(2, (i[value] / max) * 100)}%`;
    return el('li', { title: `${label(i.k)}: ${fmt(i.visitors)} visitors · ${fmt(i.views)} views` }, bar, el('span', { class: 'blist-k' }, label(i.k)), el('b', {}, fmt(i[value])));
  }));
}

// 100% stacked bar for a small share split (device types), with a legend that carries names and percentages.
export function splitBar(items, names) {
  const total = items.reduce((a, i) => a + i.visitors, 0);
  if (!total) return el('p', { class: 'empty small' }, 'No data yet.');
  const order = Object.keys(names); // fixed order → each category keeps its colour
  const rows = order.map((k, idx) => ({ k, n: items.find((i) => i.k === k)?.visitors || 0, c: PALETTE[idx] })).filter((r) => r.n);
  const bar = el('div', { class: 'split', role: 'img', 'aria-label': rows.map((r) => `${names[r.k]} ${Math.round((r.n / total) * 100)}%`).join(', ') },
    rows.map((r) => { const s = el('span', { title: `${names[r.k]}: ${fmt(r.n)}` }); s.style.flexGrow = r.n; s.style.background = r.c; return s; }));
  const legend = el('ul', { class: 'legend-list' }, rows.map((r) => { const dot = el('i', { 'aria-hidden': 'true' }); dot.style.background = r.c; return el('li', {}, dot, names[r.k], el('b', {}, `${Math.round((r.n / total) * 100)}%`), el('small', {}, fmt(r.n))); }));
  return el('div', {}, bar, legend);
}

// Step-down funnel: each step as a bar relative to the first.
export function funnel(steps) {
  const top = Math.max(1, steps[0][1]);
  return el('ol', { class: 'funnel' }, steps.map(([k, v], i) => {
    const bar = el('span', { class: 'funnel-bar', 'aria-hidden': 'true' });
    bar.style.width = `${Math.max(1.5, (v / top) * 100)}%`;
    const pct = i ? `${top ? Math.round((v / top) * 1000) / 10 : 0}%` : '';
    return el('li', {}, el('span', { class: 'funnel-k' }, k), el('span', { class: 'funnel-track' }, bar), el('b', {}, fmt(v)), el('small', {}, pct));
  }));
}

// Weekday × hour grid (IST). Darker = more visits. One hue, light → dark (sequential).
export function heatmap(cells) {
  const grid = Array.from({ length: 7 }, () => new Array(24).fill(0));
  for (const c of cells) if (grid[c.dow]) grid[c.dow][c.hr] = c.n;
  const max = Math.max(1, ...cells.map((c) => c.n));
  if (!cells.length) return el('p', { class: 'empty small' }, 'No data yet.');
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const order = [1, 2, 3, 4, 5, 6, 0];
  let best = { n: -1 };
  for (const d of order) for (let hr = 0; hr < 24; hr++) if (grid[d][hr] > best.n) best = { d, hr, n: grid[d][hr] };
  const hourName = (hr) => `${hr % 12 || 12}${hr < 12 ? 'am' : 'pm'}`;
  const wrap = el('div', { class: 'heat', role: 'img', 'aria-label': `Busiest time: ${DAYS[best.d]} around ${hourName(best.hr)} (${fmt(best.n)} visits).` });
  wrap.append(el('span'), ...Array.from({ length: 24 }, (_, hr) => el('span', { class: 'heat-h' }, hr % 6 === 0 ? hourName(hr) : '')));
  for (const d of order) {
    wrap.append(el('span', { class: 'heat-d' }, DAYS[d]));
    for (let hr = 0; hr < 24; hr++) {
      const n = grid[d][hr];
      const c = el('span', { class: 'heat-c', title: `${DAYS[d]} ${hourName(hr)}–${hourName((hr + 1) % 24)}: ${fmt(n)} visits` });
      c.style.background = n ? `rgb(196 97 61 / ${0.12 + 0.88 * (n / max)})` : '';
      wrap.append(c);
    }
  }
  return el('div', {}, wrap, el('p', { class: 'sub small' }, `Busiest: ${DAYS[best.d]} around ${hourName(best.hr)}. Times in IST.`));
}

// Simple labelled columns (e.g. time-on-page buckets).
export function columns(items) {
  const total = items.reduce((a, i) => a + i.n, 0);
  if (!total) return el('p', { class: 'empty small' }, 'No data yet.');
  const max = Math.max(1, ...items.map((i) => i.n));
  return el('div', { class: 'cols-chart', role: 'img', 'aria-label': items.map((i) => `${i.k}: ${Math.round((i.n / total) * 100)}%`).join(', ') },
    items.map((i) => {
      const bar = el('span', { class: 'cc-bar' });
      bar.style.height = `${Math.max(3, (i.n / max) * 100)}%`;
      return el('div', { class: 'cc', title: `${i.k}: ${fmt(i.n)} page views` }, el('b', {}, `${Math.round((i.n / total) * 100)}%`), el('div', { class: 'cc-track' }, bar), el('small', {}, i.k));
    }));
}

// ---------- Recharts-style blocks for the redesigned dashboard ----------
// Shared floating tooltip for bar groups: follows the hovered/focused column.
function colTip(wrap) {
  const tip = el('div', { class: 'ch-tip', role: 'status' });
  wrap.append(tip);
  return (col, lines) => {
    if (!col) { wrap.classList.remove('ch-on'); return; }
    tip.replaceChildren(...lines.map(([k, v], i) => (i ? el('span', {}, `${k}: `, el('b', {}, v)) : el('b', {}, k))));
    const x = ((col.offsetLeft + col.offsetWidth / 2) / wrap.offsetWidth) * 100;
    tip.style.left = `${Math.min(Math.max(x, 14), 86)}%`;
    wrap.classList.add('ch-on');
  };
}
function bindCol(col, show, lines) {
  col.tabIndex = 0;
  const on = () => show(col, lines);
  col.addEventListener('pointerenter', on); col.addEventListener('focus', on);
  col.addEventListener('pointerleave', () => show(null)); col.addEventListener('blur', () => show(null));
}

// Columns with a state per column (overdue / today / upcoming). `rows` = [{k, sub, n, tone, tip}].
// State is shown by colour AND by the label under the bar, never by colour alone.
export function toneColumns(rows, { unit = 'enquiries', empty = 'Nothing due.' } = {}) {
  const total = rows.reduce((a, r) => a + r.n, 0);
  if (!total) return el('p', { class: 'empty small' }, empty);
  const max = niceMax(Math.max(1, ...rows.map((r) => r.n)));
  const wrap = el('div', { class: 'tc', role: 'img', 'aria-label': rows.filter((r) => r.n).map((r) => `${r.tip || r.k}: ${r.n} ${unit}`).join(', ') });
  const show = colTip(wrap);
  const plot = el('div', { class: 'tc-plot' }, el('i', { class: 'tc-grid tc-grid--h' }), el('i', { class: 'tc-grid' }));
  for (const r of rows) {
    const bar = el('span', { class: `tc-bar tc-${r.tone}` });
    bar.style.height = r.n ? `${Math.max(4, (r.n / max) * 100)}%` : '0';
    const col = el('div', { class: `tc-col${r.wide ? ' tc-wide' : ''}` }, r.n ? el('b', { class: 'tc-n' }, fmt(r.n)) : null, bar);
    bindCol(col, show, [[r.tip || r.k], [unit[0].toUpperCase() + unit.slice(1), fmt(r.n)]]);
    plot.append(col);
  }
  wrap.append(plot, el('div', { class: 'tc-x', 'aria-hidden': 'true' }, rows.map((r) => el('span', { class: [r.n && (r.tone === 'over' || r.tone === 'today') ? 'tc-x--' + r.tone : '', r.wide ? 'tc-wide' : ''].join(' ').trim() || null }, r.k, r.sub ? el('small', {}, r.sub) : null))));
  return wrap;
}

// Grouped columns with a legend (e.g. billed vs received per month). `series` = [{key, label}] in fixed colour order.
export function groupedColumns(rows, series, { format = fmt, empty = 'No data yet.' } = {}) {
  if (!rows.some((r) => series.some((s) => r[s.key]))) return el('p', { class: 'empty small' }, empty);
  const max = niceMax(Math.max(1, ...rows.flatMap((r) => series.map((s) => r[s.key]))));
  const wrap = el('div', { class: 'tc tc--grouped', role: 'img', 'aria-label': rows.map((r) => `${r.k}: ${series.map((s) => `${s.label} ${format(r[s.key])}`).join(', ')}`).join('; ') });
  const show = colTip(wrap);
  const plot = el('div', { class: 'tc-plot' }, el('i', { class: 'tc-grid tc-grid--h' }), el('i', { class: 'tc-grid' }));
  for (const r of rows) {
    const col = el('div', { class: 'tc-col tc-col--group' }, series.map((s, i) => {
      const b = el('span', { class: 'tc-bar' });
      b.style.height = r[s.key] ? `${Math.max(3, (r[s.key] / max) * 100)}%` : '0';
      b.style.background = PALETTE[i];
      return b;
    }));
    bindCol(col, show, [[r.tip || r.k], ...series.map((s) => [s.label, format(r[s.key])])]);
    plot.append(col);
  }
  const legend = el('ul', { class: 'legend-list legend-list--row' }, series.map((s, i) => { const d = el('i', { 'aria-hidden': 'true' }); d.style.background = PALETTE[i]; return el('li', {}, d, s.label, el('b', {}, format(rows.reduce((a, r) => a + r[s.key], 0)))); }));
  wrap.append(plot, el('div', { class: 'tc-x', 'aria-hidden': 'true' }, rows.map((r) => el('span', {}, r.k))), legend);
  return wrap;
}

// Donut with a centred total and a legend carrying names, counts and shares. Max 3 named slices + "Other".
export function donut(items, { label = (k) => k, centre = 'total' } = {}) {
  const total = items.reduce((a, i) => a + i.n, 0);
  if (!total) return el('p', { class: 'empty small' }, 'No data yet.');
  let rows = [...items].sort((a, b) => b.n - a.n);
  if (rows.length > 4) rows = [...rows.slice(0, 3), { k: '__other', n: rows.slice(3).reduce((a, i) => a + i.n, 0) }];
  const COLORS = [...PALETTE, '#9a9488'];
  const R = 15.915, s = svg('svg', { viewBox: '0 0 42 42', class: 'dn-svg', 'aria-hidden': 'true' });
  s.append(svg('circle', { cx: 21, cy: 21, r: R, fill: 'none', class: 'dn-track', 'stroke-width': 5 }));
  let off = 25;
  rows.forEach((r, i) => {
    const pct = (r.n / total) * 100, gap = rows.length > 1 ? 0.8 : 0;
    s.append(svg('circle', { cx: 21, cy: 21, r: R, fill: 'none', stroke: COLORS[i], 'stroke-width': 5, 'stroke-dasharray': `${Math.max(0.1, pct - gap)} ${100 - pct + gap}`, 'stroke-dashoffset': off }));
    off -= pct;
  });
  const name = (k) => (k === '__other' ? 'Other' : label(k));
  return el('div', { class: 'dn', role: 'img', 'aria-label': rows.map((r) => `${name(r.k)} ${Math.round((r.n / total) * 100)}%`).join(', ') },
    el('div', { class: 'dn-ring' }, s, el('div', { class: 'dn-c' }, el('b', {}, fmt(total)), el('small', {}, centre))),
    el('ul', { class: 'legend-list' }, rows.map((r, i) => { const d = el('i', { 'aria-hidden': 'true' }); d.style.background = COLORS[i]; return el('li', {}, d, name(r.k), el('b', {}, `${Math.round((r.n / total) * 100)}%`), el('small', {}, fmt(r.n))); })));
}
