import { areaChart, barChart, barList, splitBar, funnel, heatmap, columns, toneColumns, groupedColumns, donut } from './charts.js';
import { SITE } from '../site.mjs';
import { computeInvoice, STATE_NAMES, stateOfGstin, DEFAULT_SAC, NEW_GST_RATES } from '../../lib/gst.js';
import { pageName } from '../../lib/pages.js';

// Admin panel. Plain DOM, hash routing. All data is set with textContent — never innerHTML — so stored text can't inject markup.

const app = document.getElementById('app');
const NEED = { new: 'New website', redo: 'Redo website', shop: 'Orders / bookings / payments', care: 'Website care', system: 'Software / automation', unsure: 'Not sure' };
const PLAN = { build: 'One-time', managed: 'Managed', 'not-sure': 'Not sure' };
const LEAD_STATUS = ['new', 'contacted', 'quoted', 'won', 'lost'];
const STAGES = ['onboarding', 'design', 'build', 'live', 'paused', 'cancelled'];
const MAIL = { pending: 'Sending…', skipped: 'Not sent', 'alert-sent': 'Sent to you', 'both-sent': 'Sent to customer (you in CC)', failed: 'Failed' };
let me = null;
try { const m = JSON.parse(sessionStorage.getItem('sb_me') || 'null'); if (m?.email) me = m; } catch { /* no cache */ }
const rememberMe = (m) => { me = m; if (m) lastActive = Date.now(); try { m ? sessionStorage.setItem('sb_me', JSON.stringify({ email: m.email })) : sessionStorage.removeItem('sb_me'); } catch { /* ignore */ } };
let newCount = 0;

// ---------- tiny DOM helper ----------
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v; // CSSOM, allowed by the CSP (no inline style attributes)
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}

const rupees = (p) => '₹' + Math.round((p || 0) / 100).toLocaleString('en-IN');
// Times in IST as dd-mm-yyyy hh:mm:ss; plain dates (due dates) as dd-mm-yyyy.
const IST = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const when = (utc) => {
  if (!utc) return '—';
  if (utc.length <= 10) return utc.split('-').reverse().join('-');
  const p = Object.fromEntries(IST.formatToParts(new Date(utc.replace(' ', 'T') + 'Z')).map((x) => [x.type, x.value]));
  return `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute}:${p.second}`;
};
// IST calendar day (yyyy-mm-dd) of a UTC "yyyy-mm-dd hh:mm:ss" or ISO time.
const IST_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const istDayOf = (t) => IST_DAY.format(new Date(/Z$/.test(t) ? t : t.replace(' ', 'T') + 'Z'));
const ago = (utc) => {
  if (!utc) return '';
  const s = (Date.now() - new Date(utc.replace(' ', 'T') + 'Z').getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const badge = (s, label) => h('span', { class: `badge b-${s}` }, label || cap(s));
const today = () => new Date().toISOString().slice(0, 10);

function toast(msg, bad = false) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = h('div', { class: `toast${bad ? ' toast--bad' : ''}`, role: 'status' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 3200);
}

// ---------- API ----------
// Speed: the server is far away on some networks (each request ~0.5–1 s), so:
//  · answers are kept in memory; a page you've seen opens instantly from memory,
//  · if that copy is older than 15 s it's refreshed in the background and the page updates if anything changed,
//  · the main pages are loaded in the background after login, so the first click is instant too.
const PUBLIC = ['login', 'forgot', 'reset'];
const cache = new Map();
const inflight = new Map();
const progress = document.createElement('div');
progress.className = 'progress';
document.body.append(progress);
let loading = 0;
const setLoading = (d) => { loading = Math.max(0, loading + d); progress.classList.toggle('on', loading > 0); };

async function request(path, method, body, quiet = false) {
  if (!quiet) setLoading(1);
  try {
    const res = await fetch('/api/admin/' + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    const out = await res.json().catch(() => ({ ok: false, error: 'Unexpected response.' }));
    if (res.status === 401 && !PUBLIC.includes(path)) { if (me) sessionStorage.setItem('sb_bye', 'Your session ended. Please log in again.'); rememberMe(null); cache.clear(); location.hash = '#/login'; throw new Error('Please log in.'); }
    if (!res.ok || !out.ok) throw new Error(out.error || 'Request failed.');
    return out;
  } finally { if (!quiet) setLoading(-1); }
}
function load(path, quiet = false) {
  if (inflight.has(path)) return inflight.get(path);
  const p = request(path, 'GET', undefined, quiet).then((v) => { cache.set(path, { t: Date.now(), v }); return v; }).finally(() => inflight.delete(path));
  inflight.set(path, p);
  return p;
}
const cached = (path) => cache.has(path);
async function api(path, { method = 'GET', body, fresh = false } = {}) {
  if (method !== 'GET') { const out = await request(path, method, body); if (!PUBLIC.includes(path)) staleAll(); return out; }
  const hit = cache.get(path);
  if (!fresh && hit && Date.now() - hit.t < 600000) {
    if (Date.now() - hit.t > 15000) revalidate(path, hit);
    return hit.v;
  }
  return load(path);
}
// After a change, every remembered page is marked stale instead of thrown away: the next page still opens
// instantly from memory and refreshes itself in the background (no blank wait after each click).
function staleAll() { for (const v of cache.values()) v.t = Math.min(v.t, Date.now() - 16000); }
// Edit a remembered answer in place (optimistic update), so the screen changes the moment you click.
function patchCache(path, fn) { const hit = cache.get(path); if (hit) { hit.v = fn(structuredClone(hit.v)) || hit.v; } }
// Refresh a remembered answer quietly; redraw the page only if the data changed and you're not typing.
function revalidate(path, hit) {
  if (inflight.has(path)) return;
  const shown = location.hash;
  load(path, true).then((v) => {
    if (JSON.stringify(v) === JSON.stringify(hit.v) || location.hash !== shown) return;
    const a = document.activeElement;
    if (document.querySelector('dialog[open], .menu-pop') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
    route(true);
  }).catch(() => {});
}
// Page → the data it needs, used to load pages before they are opened.
const PREFETCH = { '#/': 'dashboard', '#/analytics': 'analytics?days=30', '#/leads': 'leads?', '#/clients': 'clients', '#/invoices': 'invoices', '#/activity': 'activity' };
const prefetch = (href) => { const p = PREFETCH[href]; if (p && me && !cached(p)) load(p, true).catch(() => {}); };
// After login (and after each change), quietly load the main pages so every click is instant.
function warm() {
  if (!me) return;
  const run = () => ['dashboard', 'leads?', 'clients', 'invoices'].forEach((p, i) => setTimeout(() => { if (!cached(p)) load(p, true).catch(() => {}); }, i * 150));
  'requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 400);
}
// Runs an action with a busy button and shows errors as a toast.
// The button reacts on the same frame (pressed look + spinner); the label only changes if the server is slow.
async function busy(btn, fn) {
  const label = [...btn.childNodes];
  btn.disabled = true;
  btn.classList.add('is-busy');
  btn.setAttribute('aria-busy', 'true');
  const slow = setTimeout(() => { if (btn.isConnected) btn.replaceChildren(h('span', { class: 'spin', 'aria-hidden': 'true' }), 'Working…'); }, 350);
  try { await fn(); } catch (x) { toast(x.message, true); } finally {
    clearTimeout(slow);
    if (btn.isConnected) { btn.disabled = false; btn.classList.remove('is-busy'); btn.removeAttribute('aria-busy'); btn.replaceChildren(...label); }
  }
}

// ---------- icons (SVG built with DOM calls, CSP-safe) ----------
const SVGNS = 'http://www.w3.org/2000/svg';
const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  inbox: 'M3 13h5l1.5 3h5L16 13h5M5 5h14l2 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z',
  users: 'M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7',
  file: 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16M21 21l-4.3-4.3',
  plus: 'M12 5v14M5 12h14',
  menu: 'M4 6h16M4 12h16M4 18h16',
  more: 'M12 6h.01M12 12h.01M12 18h.01',
  trash: 'M4 7h16M10 11v6M14 11v6M5 7l1 13a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-13M9 7V4h6v3',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  check: 'M5 12.5 10 17 19 7',
  close: 'M6 6l12 12M18 6 6 18',
  logout: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11',
  arrow: 'M9 6l6 6-6 6',
  mail: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M3 7l9 6 9-6',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  lock: 'M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1M8 11V7a4 4 0 1 1 8 0v4',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
  briefcase: 'M4 7h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18',
  send: 'M21 3 10 14M21 3l-7 18-4-7-7-4z',
};
function icon(name, cls = 'ico') {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVGNS, 'path');
  p.setAttribute('d', ICONS[name]);
  s.append(p);
  return s;
}

// ---------- layout ----------
const NAV = [
  ['Overview', [['#/', 'Dashboard', 'home'], ['#/analytics', 'Analytics', 'chart']]],
  ['Business', [['#/leads', 'Enquiries', 'inbox'], ['#/clients', 'Clients', 'users'], ['#/invoices', 'Invoices', 'file']]],
  ['Account', [['#/activity', 'Activity', 'clock'], ['#/settings', 'Settings', 'gear']]],
];
const currentNav = () => '#/' + (location.hash.slice(2).split(/[/?]/)[0] || '');
// Each section has its own colour (sidebar icon, page tint, header accent). Names match the CSS: .shell[data-sec="…"].
const SECTION = { '#/': 'home', '#/analytics': 'analytics', '#/leads': 'leads', '#/clients': 'clients', '#/invoices': 'invoices', '#/activity': 'activity', '#/settings': 'settings' };
const navLabel = (href) => NAV.flatMap(([, items]) => items).find(([h]) => h === href)?.[1];
let keepScroll = false;

function shell(title, sub, actions, ...content) {
  const current = currentNav();
  const section = navLabel(current);
  const side = h('aside', { class: 'side', id: 'side' },
    h('a', { class: 'brand', href: '#/' }, h('span', { class: 'mark', 'aria-hidden': 'true' }, 'SB'), h('span', {}, 'Sunil Bishnoi', h('small', {}, 'Admin'))),
    h('nav', { class: 'menu', 'aria-label': 'Admin' },
      NAV.map(([group, items]) => h('div', { class: 'menu-group' }, h('p', { class: 'menu-label' }, group),
        items.map(([href, label, ic]) => h('a', { href, class: `nav-${SECTION[href]}`, 'aria-current': href === current ? 'page' : null, onpointerenter: () => prefetch(href), onfocus: () => prefetch(href), onclick: closeSide },
          icon(ic), h('span', {}, label),
          href === '#/leads' && newCount ? h('span', { class: 'count', 'aria-label': `${newCount} new` }, newCount) : null))))),
    h('div', { class: 'who' },
      h('div', { class: 'who-card' },
        h('span', { class: 'avatar avatar--sm', 'aria-hidden': 'true' }, (me?.email || '?')[0].toUpperCase()),
        h('span', { class: 'who-text' }, h('b', {}, 'Signed in'), h('span', { class: 'who-mail', title: me?.email || '' }, me?.email || ''))),
      h('button', { class: 'logout-btn', type: 'button', onclick: () => logout() }, icon('logout'), 'Log out'),
      h('p', { class: 'who-note' }, 'Auto log-out after 15 min idle')));
  app.replaceChildren(
    h('div', { class: 'shell', 'data-sec': SECTION[current] || 'home' },
      side,
      h('div', { class: 'scrim', onclick: closeSide }),
      h('div', { class: 'frame' },
        h('header', { class: 'topbar' },
          h('button', { class: 'icon-btn menu-btn', type: 'button', 'aria-label': 'Open menu', 'aria-controls': 'side', onclick: openSide }, icon('menu')),
          h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' },
            section && section !== title ? [h('a', { href: current }, section), h('span', { 'aria-hidden': 'true' }, '/')] : null,
            h('span', { 'aria-current': 'page' }, title)),
          h('button', { class: 'searchbox', type: 'button', onclick: palette, 'aria-keyshortcuts': 'Control+K' }, icon('search'), h('span', {}, 'Search or jump to…'), h('kbd', {}, 'Ctrl K'))),
        h('main', { class: 'main', id: 'main' },
          h('div', { class: 'page-head' },
            h('div', {}, h('h1', {}, title), sub ? h('p', { class: 'sub' }, sub) : null),
            actions ? h('div', { class: 'tools' }, actions) : null),
          ...content)))
  );
  document.title = `${title} · Admin`;
  if (!keepScroll) window.scrollTo(0, 0);
}
function openSide() { document.querySelector('.shell')?.classList.add('side-open'); document.querySelector('.menu a')?.focus(); }
function closeSide() { document.querySelector('.shell')?.classList.remove('side-open'); }

// Grey placeholder shown while a page loads for the first time.
function skeleton() {
  const title = navLabel(currentNav()) || 'Loading';
  const bar = (w) => h('span', { class: 'sk', style: `width:${w}` });
  shell(title, null, null,
    h('div', { class: 'kpis', 'aria-hidden': 'true' }, [1, 2, 3, 4].map(() => h('div', { class: 'card kpi' }, bar('45%'), h('b', {}, bar('60%')), bar('70%')))),
    h('div', { class: 'card', 'aria-busy': 'true' }, [1, 2, 3, 4, 5].map(() => h('p', {}, bar('100%')))));
}

// Small pop-up menu (row actions, "New" menu). Items: [label, icon, onSelect, {danger}]
function menuButton(trigger, items, label = 'More actions') {
  const btn = h('button', { type: 'button', class: 'menu-trigger', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': label }, trigger);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('.menu-pop').forEach((m) => m.remove());
    const pop = h('div', { class: 'menu-pop', role: 'menu' }, items.filter(Boolean).map(([t, ic, fn, o = {}]) =>
      h('button', { type: 'button', role: 'menuitem', class: o.danger ? 'danger' : null, onclick: (ev) => { ev.stopPropagation(); close(); fn(); } }, icon(ic), t)));
    const r = btn.getBoundingClientRect();
    pop.style.top = `${r.bottom + window.scrollY + 6}px`;
    pop.style.right = `${Math.max(8, document.documentElement.clientWidth - r.right)}px`;
    document.body.append(pop);
    btn.setAttribute('aria-expanded', 'true');
    const all = [...pop.querySelectorAll('button')];
    all[0]?.focus();
    function close() { pop.remove(); btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', close); }
    pop.addEventListener('keydown', (k) => {
      const i = all.indexOf(document.activeElement);
      if (k.key === 'Escape') { close(); btn.focus(); }
      if (k.key === 'ArrowDown') { k.preventDefault(); all[(i + 1) % all.length].focus(); }
      if (k.key === 'ArrowUp') { k.preventDefault(); all[(i - 1 + all.length) % all.length].focus(); }
      if (k.key === 'Tab') close();
    });
    setTimeout(() => document.addEventListener('click', close), 0);
  });
  return btn;
}

// Confirmation dialog for anything that can't be undone. Resolves true/false.
function confirmDialog({ title, body, action = 'Delete', typeToConfirm }) {
  return new Promise((resolve) => {
    const d = h('dialog', { class: 'confirm', 'aria-label': title });
    const input = typeToConfirm ? h('input', { autocomplete: 'off', 'aria-label': `Type ${typeToConfirm} to confirm` }) : null;
    const ok = h('button', { class: 'btn btn--danger-solid', type: 'submit', disabled: !!typeToConfirm }, action);
    if (input) input.addEventListener('input', () => { ok.disabled = input.value.trim() !== typeToConfirm; });
    let result = false;
    d.append(h('form', { class: 'stack', method: 'dialog', onsubmit: () => { result = true; } },
      h('div', { class: 'confirm-ico', 'aria-hidden': 'true' }, icon('trash')),
      h('h2', {}, title), h('div', { class: 'sub' }, body),
      input ? h('label', {}, h('span', {}, 'Type ', h('b', {}, typeToConfirm), ' to confirm'), input) : null,
      h('div', { class: 'tools tools--end' }, h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => d.close() }, 'Cancel'), ok)));
    d.addEventListener('close', () => { d.remove(); resolve(result); });
    document.body.append(d);
    d.showModal();
    (input || d.querySelector('.btn--ghost')).focus();
  });
}

// Ctrl+K: jump to any page, client or enquiry.
async function palette() {
  if (document.querySelector('dialog.palette')) return;
  const d = h('dialog', { class: 'palette', 'aria-label': 'Search' });
  const input = h('input', { type: 'search', placeholder: 'Search pages, clients, enquiries…', 'aria-label': 'Search', autocomplete: 'off' });
  const list = h('ul', { class: 'pal-list', role: 'listbox' });
  d.append(h('div', { class: 'pal-input' }, icon('search'), input), list);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(d);
  d.showModal();
  input.focus();
  const base = [
    ...NAV.flatMap(([, items]) => items.map(([href, label, ic]) => ({ label, hint: 'Page', ic, go: href }))),
    { label: 'New client', hint: 'Action', ic: 'plus', go: '#/clients/new' },
    { label: 'New invoice', hint: 'Action', ic: 'plus', run: () => invoiceDialog(null, () => route()) },
  ];
  let items = base;
  let sel = 0;
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const shown = (q ? items.filter((x) => (x.label + ' ' + (x.sub || '')).toLowerCase().includes(q)) : base).slice(0, 12);
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    list.replaceChildren(...(shown.length ? shown.map((x, i) => h('li', { role: 'option', 'aria-selected': String(i === sel), onclick: () => pick(x), onpointermove: () => { if (sel !== i) { sel = i; draw(); } } },
      icon(x.ic), h('span', { class: 'grow' }, h('b', {}, x.label), x.sub ? h('small', {}, x.sub) : null), h('small', { class: 'pal-hint' }, x.hint))) : [h('li', { class: 'pal-empty' }, 'No matches')]));
    list.shown = shown;
  };
  const pick = (x) => { d.close(); if (x.run) x.run(); else location.hash = x.go; };
  input.addEventListener('input', () => { sel = 0; draw(); });
  input.addEventListener('keydown', (e) => {
    const n = list.shown?.length || 0;
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, n); draw(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + n) % Math.max(1, n); draw(); }
    if (e.key === 'Enter' && n) { e.preventDefault(); pick(list.shown[sel]); }
  });
  draw();
  try {
    const [c, l] = await Promise.all([api('clients'), api('leads?')]);
    items = [...base,
      ...c.clients.map((x) => ({ label: x.name, sub: [x.business, x.city].filter(Boolean).join(' · '), hint: 'Client', ic: 'users', go: `#/clients/${x.id}` })),
      ...l.leads.map((x) => ({ label: x.name, sub: [x.phone, x.ref].join(' · '), hint: 'Enquiry', ic: 'inbox', go: `#/leads/${x.id}` }))];
    if (d.isConnected) draw();
  } catch { /* pages still work */ }
}
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && me) { e.preventDefault(); palette(); }
  if (e.key === 'Escape') closeSide();
});

const errorBox = () => h('div', { class: 'err', role: 'alert' });
async function logout(why) {
  try { await request('logout', 'POST'); } catch { /* already signed out */ }
  rememberMe(null); cache.clear();
  if (typeof why === 'string') sessionStorage.setItem('sb_bye', why);
  location.hash = '#/login';
}

// ---------- public pages: login / forgot / reset ----------
// `opts.back` adds a "Back to login" link above the title; `opts.step` shows e.g. "Step 2 of 2".
function authCard(title, intro, ...kids) {
  const opts = kids[0] && kids[0].authOpts ? kids.shift().authOpts : {};
  app.replaceChildren(h('div', { class: 'auth' },
    h('div', { class: 'auth-card' },
      h('div', { class: 'auth-top' },
        h('p', { class: 'auth-brand' }, h('span', { class: 'mark', 'aria-hidden': 'true' }, 'SB'), 'Sunil Bishnoi', h('small', {}, 'Admin')),
        opts.back ? h('a', { class: 'auth-back', href: '#/login' }, h('span', { 'aria-hidden': 'true' }, '←'), 'Back to login') : null),
      opts.step ? h('ol', { class: 'auth-steps', 'aria-label': `Step ${opts.step} of 2` }, [1, 2].map((n) => h('li', { class: n <= opts.step ? 'on' : '' }, n === 1 ? 'Email' : 'Code & new password'))) : null,
      h('h1', {}, title), intro ? h('p', { class: 'sub' }, intro) : null, ...kids),
    h('p', { class: 'auth-foot' }, h('a', { href: '/' }, '← Back to website'))));
  document.title = `${title} · Admin`;
}

// Password input with a show/hide button. The button is a real <button> with aria-pressed, so screen readers announce it.
function pwField(attrs) {
  const input = h('input', { type: 'password', spellcheck: 'false', autocapitalize: 'off', ...attrs });
  const eye = h('button', { type: 'button', class: 'pw-eye', 'aria-label': 'Show password', 'aria-pressed': 'false', title: 'Show password' }, icon('eye'));
  eye.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    eye.setAttribute('aria-pressed', String(show));
    eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    eye.title = show ? 'Hide password' : 'Show password';
    eye.classList.toggle('on', show);
    input.focus({ preventScroll: true });
  });
  const wrap = h('span', { class: 'pw' }, input, eye);
  wrap.input = input;
  return wrap;
}

function loginPage() {
  const err = errorBox();
  const email = h('input', { type: 'email', name: 'email', autocomplete: 'username', required: true, maxlength: 120 });
  const password = pwField({ name: 'password', autocomplete: 'current-password', required: true, maxlength: 200 });
  const btn = h('button', { class: 'btn btn--block', type: 'submit' }, 'Log in');
  const why = sessionStorage.getItem('sb_bye');
  sessionStorage.removeItem('sb_bye');
  authCard('Welcome back', 'Log in to manage enquiries, clients and invoices.',
    why ? h('div', { class: 'notice' }, why) : null,
    h('form', {
      class: 'stack',
      onsubmit: async (e) => {
        e.preventDefault();
        err.textContent = '';
        btn.disabled = true; btn.textContent = 'Logging in…';
        try {
          const r = await api('login', { method: 'POST', body: { email: email.value, password: password.input.value } });
          rememberMe({ email: r.email });
          password.input.value = '';
          warm();
          location.hash = '#/';
        } catch (x) { err.textContent = x.message; password.input.select(); } finally { btn.disabled = false; btn.textContent = 'Log in'; }
      },
    }, err, h('label', {}, 'Email', email),
      h('div', { class: 'field' }, h('span', { class: 'row' }, h('label', { for: 'pw-login' }, 'Password'), h('a', { href: '#/forgot', class: 'small' }, 'Forgot password?')), password), btn));
  password.input.id = 'pw-login';
  email.focus();
}

// Step 1: ask for the email. Step 2 (resetPage): the 7-digit code from the email + the new password.
function forgotPage() {
  const err = errorBox();
  const email = h('input', { type: 'email', autocomplete: 'username', required: true, maxlength: 120 });
  const btn = h('button', { class: 'btn btn--block', type: 'submit' }, 'Send code');
  authCard('Reset your password', 'Enter your admin email. We’ll send a 7-digit code that works for 5 minutes.', { authOpts: { back: true, step: 1 } },
    h('form', {
      class: 'stack',
      onsubmit: async (e) => {
        e.preventDefault();
        err.textContent = '';
        btn.disabled = true; btn.textContent = 'Sending…';
        try {
          await api('forgot', { method: 'POST', body: { email: email.value } });
          sessionStorage.setItem('sb_reset', JSON.stringify({ email: email.value.trim().toLowerCase(), at: Date.now() }));
          location.hash = '#/reset';
        } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; btn.textContent = 'Send code'; }
      },
    }, err, h('label', {}, 'Admin email', email), btn));
  email.focus();
}

function resetPage() {
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('sb_reset') || 'null'); } catch { /* none */ }
  if (!saved?.email) { location.hash = '#/forgot'; return; }
  const err = errorBox();
  // Seven single-digit boxes that behave like one field: typing moves on, Backspace moves back, paste fills all.
  const boxes = Array.from({ length: 7 }, (_, i) => h('input', {
    // No maxlength: SMS autofill and fast typing put the whole code in one box; the input handler spreads it.
    class: 'otp-box', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: i ? 'off' : 'one-time-code',
    'aria-label': `Digit ${i + 1} of 7`, required: true,
  }));
  const code = () => boxes.map((b) => b.value).join('');
  const row = h('div', { class: 'otp-row' }, boxes);
  const count = h('span', { class: 'otp-count', 'aria-hidden': 'true' }, '0 / 7');
  // Each filled box lights up; all seven turn green; a wrong code shakes the row.
  const paint = () => {
    const n = boxes.filter((b) => b.value).length;
    boxes.forEach((b) => b.classList.toggle('filled', !!b.value));
    row.classList.toggle('complete', n === 7);
    row.classList.remove('bad');
    count.textContent = `${n} / 7`;
  };
  boxes.forEach((b) => b.addEventListener('input', () => requestAnimationFrame(paint)));
  const fill = (digits, from = 0) => { [...digits].slice(0, 7 - from).forEach((d, k) => { boxes[from + k].value = d; }); boxes[Math.min(6, from + digits.length)].focus(); requestAnimationFrame(paint); };
  boxes.forEach((b, i) => {
    b.addEventListener('input', () => {
      const d = b.value.replace(/\D/g, '');
      if (d.length > 1) { fill(d, i); return; }
      b.value = d;
      if (d && i < 6) boxes[i + 1].focus();
    });
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !b.value && i) { boxes[i - 1].focus(); boxes[i - 1].value = ''; e.preventDefault(); requestAnimationFrame(paint); }
      else if (e.key === 'ArrowLeft' && i) boxes[i - 1].focus();
      else if (e.key === 'ArrowRight' && i < 6) boxes[i + 1].focus();
    });
    b.addEventListener('paste', (e) => { const d = (e.clipboardData?.getData('text') || '').replace(/\D/g, ''); if (d) { e.preventDefault(); fill(d, 0); } });
    b.addEventListener('focus', () => b.select());
  });
  const pw = pwField({ autocomplete: 'new-password', required: true, minlength: 12, maxlength: 200 });
  const pw2 = pwField({ autocomplete: 'new-password', required: true, minlength: 12, maxlength: 200 });
  const btn = h('button', { class: 'btn btn--block', type: 'submit' }, 'Save new password');
  // Countdown so it's clear when the code stops working.
  const left = h('p', { class: 'sub small otp-timer', 'aria-live': 'polite' });
  const resend = h('button', { type: 'button', class: 'link small', hidden: true }, 'Send a new code');
  const tick = () => {
    if (!left.isConnected) return clearInterval(timer);
    const s = Math.max(0, 300 - Math.floor((Date.now() - saved.at) / 1000));
    left.textContent = s ? `Code expires in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'This code has expired.';
    resend.hidden = Date.now() - saved.at < 60000;
  };
  const timer = setInterval(tick, 1000);
  resend.addEventListener('click', async () => {
    resend.disabled = true;
    try {
      await api('forgot', { method: 'POST', body: { email: saved.email } });
      saved = { email: saved.email, at: Date.now() };
      sessionStorage.setItem('sb_reset', JSON.stringify(saved));
      boxes.forEach((b) => { b.value = ''; });
      paint(); boxes[0].focus(); tick();
      toast('A new code is on its way.');
    } catch (x) { err.textContent = x.message; } finally { resend.disabled = false; }
  });
  authCard('Enter the code', `If ${saved.email} is the admin email, a 7-digit code is in its inbox. Then choose a new password (12+ characters, letters and a number).`, { authOpts: { back: true, step: 2 } },
    h('form', {
      class: 'stack',
      onsubmit: async (e) => {
        e.preventDefault();
        err.textContent = '';
        if (!/^\d{7}$/.test(code())) { err.textContent = 'Enter all 7 digits of the code.'; boxes.find((b) => !b.value)?.focus(); return; }
        if (pw.input.value !== pw2.input.value) { err.textContent = 'The two passwords don’t match.'; pw2.input.focus(); return; }
        btn.disabled = true; btn.textContent = 'Saving…';
        try {
          await api('reset', { method: 'POST', body: { email: saved.email, code: code(), password: pw.input.value } });
          sessionStorage.removeItem('sb_reset');
          sessionStorage.setItem('sb_bye', 'Password changed. Log in with your new password.');
          location.hash = '#/login';
        } catch (x) {
          err.textContent = x.message;
          if (/code/i.test(x.message)) { boxes.forEach((b) => { b.value = ''; }); paint(); void row.offsetWidth; row.classList.add('bad'); boxes[0].focus(); }
        } finally { btn.disabled = false; btn.textContent = 'Save new password'; }
      },
    }, err,
      h('fieldset', { class: 'otp' }, h('legend', {}, h('span', {}, '7-digit code'), count), row, h('div', { class: 'row' }, left, resend)),
      h('label', {}, 'New password', pw), h('label', {}, 'Type it again', pw2), btn,
      h('a', { href: '#/forgot', class: 'small center' }, 'Use a different email')));
  tick();
  boxes[0].focus();
}

// ---------- 15-minute idle sign-out ----------
// The server ends a session after 15 idle minutes; the page mirrors that so nothing stays on screen.
// A warning shows 60 s before, with a button to stay. Activity in another tab of the panel counts too.
const IDLE_MS = 15 * 60_000;
let lastActive = Date.now(), idleWarn = null;
const markActive = () => { lastActive = Date.now(); try { localStorage.setItem('sb_active', String(lastActive)); } catch { /* private mode */ } };
['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => addEventListener(ev, () => { if (me) markActive(); }, { passive: true }));
addEventListener('storage', (e) => { if (e.key === 'sb_active') lastActive = Number(e.newValue) || lastActive; });
setInterval(() => {
  if (!me) { idleWarn?.remove(); idleWarn = null; return; }
  const left = IDLE_MS - (Date.now() - lastActive);
  if (left <= 0) { idleWarn?.remove(); idleWarn = null; logout('You were logged out after 15 minutes without activity.'); return; }
  if (left <= 60_000 && !idleWarn) {
    const stay = h('button', { class: 'btn btn--sm', type: 'button' }, 'Stay logged in');
    stay.addEventListener('click', async () => { markActive(); idleWarn?.remove(); idleWarn = null; try { await request('me', 'GET', undefined, true); } catch { /* 401 handled */ } });
    idleWarn = h('div', { class: 'idle-warn', role: 'alertdialog', 'aria-live': 'assertive', 'aria-label': 'Session ending' }, h('span', {}, 'You’ll be logged out in a minute for safety.'), stay);
    document.body.append(idleWarn);
    stay.focus();
  } else if (left > 60_000 && idleWarn) { idleWarn.remove(); idleWarn = null; }
}, 5000);

// ---------- shared bits for dashboards ----------
const num = (n) => Number(n || 0).toLocaleString('en-IN');
const COUNTRY = new Intl.DisplayNames(['en'], { type: 'region' });
const countryName = (c) => { try { return c && c !== '??' ? COUNTRY.of(c) : 'Unknown'; } catch { return c; } };
const duration = (s) => (s < 60 ? `${Math.round(s)}s` : `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s`);
const DEVICE = { mobile: 'Phone', desktop: 'Computer', tablet: 'Tablet' };

// Change vs the previous period, e.g. "+12% vs previous 30 days". `better` = 'up' | 'down'.
function delta(cur, prev, better = 'up') {
  if (!prev && !cur) return h('span', { class: 'delta' }, 'No change');
  if (!prev) return h('span', { class: 'delta delta--good' }, 'New');
  const pct = Math.round(((cur - prev) / prev) * 100);
  if (!pct) return h('span', { class: 'delta' }, 'No change');
  const good = better === 'up' ? pct > 0 : pct < 0;
  return h('span', { class: `delta ${good ? 'delta--good' : 'delta--bad'}` }, h('span', { 'aria-hidden': 'true' }, pct > 0 ? '▲ ' : '▼ '), `${Math.abs(pct)}%`, h('span', { class: 'sr' }, pct > 0 ? ' up' : ' down'));
}
const kpi = (label, value, foot, { tone, href, liveDot } = {}) =>
  h(href ? 'a' : 'div', { class: `card kpi${tone ? ' kpi--' + tone : ''}`, href },
    h('small', {}, liveDot ? h('i', { class: 'pulse', 'aria-hidden': 'true' }) : null, label), h('b', {}, value), foot ? h('span', {}, foot) : null);
const cardHead = (title, extra) => h('div', { class: 'card-head' }, h('h2', {}, title), extra || null);

// ---------- dashboard ----------
// Date helpers on IST calendar days ('YYYY-MM-DD').
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dayDiff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5);
const shortDay = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const weekDay = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
const dueText = (due, today) => { const n = dayDiff(due, today); return n < 0 ? `${-n} day${n === -1 ? '' : 's'} late` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`; };
const MONTH = (m) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' });

// Follow-ups per day: one column for everything late, then today and the next 13 days.
function followupRows(byDay, today) {
  const map = Object.fromEntries(byDay.map((r) => [r.due, r.n]));
  const late = byDay.filter((r) => r.due < today).reduce((a, r) => a + r.n, 0);
  const rows = [{ k: 'Late', sub: '', n: late, tone: 'over', tip: 'Late (past due date)' }];
  for (let i = 0; i < 14; i++) {
    const d = addDays(today, i);
    rows.push({ k: i ? weekDay(d) : 'Today', sub: shortDay(d), n: map[d] || 0, tone: i === 0 ? 'today' : i < 7 ? 'soon' : 'later', wide: i >= 7, tip: `${i ? weekDay(d) + ' ' : 'Today, '}${shortDay(d)}` });
  }
  const after = byDay.filter((r) => r.due > addDays(today, 13)).reduce((a, r) => a + r.n, 0);
  return { rows, late, after };
}

async function dashboardPage() {
  const d = await api('dashboard');
  if (d.email && !me) rememberMe({ email: d.email });
  newCount = d.leads.new || 0;
  const t = d.traffic, f = d.followups, today = f.today;
  const visitors30 = t.series.reduce((a, r) => a + r.visitors, 0);
  const leads30 = t.series.reduce((a, r) => a + r.leads, 0);
  const { rows: fRows, late, after } = followupRows(f.byDay, today);
  const dueToday = f.byDay.filter((r) => r.due === today).reduce((a, r) => a + r.n, 0);
  const open = (d.pipeline.new || 0) + (d.pipeline.contacted || 0) + (d.pipeline.quoted || 0);
  const won = d.pipeline.won || 0, lost = d.pipeline.lost || 0;
  const winRate = won + lost ? Math.round((won / (won + lost)) * 100) : null;
  const resp = d.response?.n ? d.response.h : null;
  const respText = resp == null ? '—' : resp < 1 ? `${Math.max(1, Math.round(resp * 60))} min` : resp < 48 ? `${resp.toFixed(1)} h` : `${Math.round(resp / 24)} days`;
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(new Date()));
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const AGE = ['Under 2 days', '2–3 days', '4–7 days', '1–2 weeks', 'Over 2 weeks'];
  const ageRows = AGE.map((k, i) => ({ k, sub: '', n: d.ageing.find((a) => a.b === i)?.n || 0, tone: i < 2 ? 'soon' : i < 3 ? 'today' : 'over', tip: `Waiting ${k.toLowerCase()}` }));
  const LATE = ['Not due yet', '1–30 days late', '31–60 days late', 'Over 60 days late'];
  const recv = LATE.map((k, i) => ({ k, ...(d.receivables.find((r) => r.b === i) || { n: 0, p: 0 }) }));
  const recvTotal = recv.reduce((a, r) => a + (r.p || 0), 0);

  // Today's to-do: late first, then due today, then the next few.
  const todo = d.followups.next.length
    ? h('ol', { class: 'todo' }, d.followups.next.map((l) => {
      const n = dayDiff(l.due, today);
      return h('li', { class: n < 0 ? 'is-late' : n === 0 ? 'is-today' : '' }, h('a', { href: `#/leads/${l.id}` },
        h('span', { class: 'todo-when' }, dueText(l.due, today)),
        h('span', { class: 'grow' }, h('b', {}, l.name), h('small', {}, `${NEED[l.need] || 'Enquiry'} · ${cap(l.status)}${l.planned ? '' : ' · first reply'}`)),
        icon('arrow')));
    }))
    : h('p', { class: 'empty small' }, 'Nothing waiting. New enquiries land here with a reply due the next day.');

  shell(greet, new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }), [h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => invoiceDialog(null, () => route()) }, icon('file'), 'New invoice'), h('a', { class: 'btn btn--ghost', href: '#/analytics' }, icon('chart'), 'Analytics')],
    !d.mail ? h('div', { class: 'alert' }, h('b', {}, 'Emails are off. '), 'Add ZEPTOMAIL_TOKEN and MAIL_FROM in Cloudflare → sunilbishnoi → Settings → Variables, then redeploy. ', h('a', { href: '#/settings' }, 'Test email')) : null,
    late ? h('a', { class: 'alert alert--late', href: '#/leads?due=late' }, h('b', {}, `${late} follow-up${late === 1 ? ' is' : 's are'} late. `), 'Open the list and reply to these first.') : null,
    h('div', { class: 'kpis' },
      kpi('Due today', num(dueToday), late ? `${num(late)} late` : 'Nothing late', { tone: late ? 'warn' : dueToday ? 'hot' : null, href: '#/leads?due=today' }),
      kpi('Open enquiries', num(open), `${num(d.leads.new)} new · last 90 days`, { tone: d.leads.new ? 'hot' : null, href: '#/leads' }),
      kpi('Win rate', winRate == null ? '—' : `${winRate}%`, `${num(won)} won · ${num(lost)} lost`, { href: '#/leads?status=won' }),
      kpi('First reply', respText, resp == null ? 'No replies tracked yet' : 'Average time to first status change'),
      kpi('Monthly income', rupees(d.clients.mrr_paise), `${num(d.clients.live)} live · ${num(d.clients.in_progress)} in progress`, { href: '#/clients' }),
      kpi('Unpaid', rupees(d.money.unpaid_paise), d.overdue.n ? `${d.overdue.n} overdue · ${rupees(d.overdue.paise)}` : `${rupees(d.money.paid_month_paise)} received this month`, { tone: d.overdue.n ? 'warn' : null, href: d.overdue.n ? '#/invoices?status=overdue' : '#/invoices' })),
    h('div', { class: 'grid-dash' },
      h('section', { class: 'card span-2' },
        cardHead('Follow-ups by day', h('span', { class: 'sub small' }, after ? `${num(after)} more after two weeks` : 'Next 14 days, IST')),
        toneColumns(fRows, { unit: 'follow-ups', empty: 'No follow-ups due. Set a date on an enquiry to plan the next call.' }),
        h('ul', { class: 'key', 'aria-hidden': 'true' }, [['over', 'Late'], ['today', 'Today'], ['soon', 'This week'], ['later', 'Next week']].map(([c, k]) => h('li', {}, h('i', { class: `tc-${c}` }), k)))),
      h('section', { class: 'card' }, cardHead('To do next', h('a', { href: '#/leads?due=open', class: 'small' }, 'All open')), todo),
      h('section', { class: 'card' }, cardHead('Pipeline · 90 days', h('a', { href: '#/leads', class: 'small' }, 'Enquiries')),
        donut(LEAD_STATUS.map((st) => ({ k: st, n: d.pipeline[st] || 0 })).filter((x) => x.n), { label: cap, centre: 'enquiries' })),
      h('section', { class: 'card' }, cardHead('How long open enquiries have waited'),
        toneColumns(ageRows, { unit: 'enquiries', empty: 'No open enquiries.' })),
      h('section', { class: 'card' }, cardHead('What people ask for · 90 days'),
        donut(d.needs.map((x) => ({ k: x.need, n: x.n })), { label: (k) => NEED[k] || k, centre: 'enquiries' })),
      h('section', { class: 'card span-2' },
        cardHead('Billed and received · 6 months', h('a', { href: '#/invoices', class: 'small' }, 'Invoices')),
        groupedColumns(d.revenue.map((r) => ({ k: MONTH(r.m), tip: new Date(r.m + '-01T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }), billed: r.billed, paid: r.paid })),
          [{ key: 'billed', label: 'Billed' }, { key: 'paid', label: 'Received' }], { format: rupees, empty: 'Invoices will show here once you bill a client.' })),
      h('section', { class: 'card' }, cardHead('Unpaid by lateness', h('span', { class: 'sub small' }, rupees(recvTotal))),
        recvTotal ? h('ul', { class: 'aging' }, recv.map((r, i) => {
          const bar = h('span', { class: `aging-bar aging-${i}` }); bar.style.width = `${recvTotal ? Math.max(r.p ? 2 : 0, (r.p / recvTotal) * 100) : 0}%`;
          return h('li', {}, h('span', { class: 'aging-k' }, r.k, h('small', {}, `${num(r.n)} invoice${r.n === 1 ? '' : 's'}`)), h('span', { class: 'aging-track' }, bar), h('b', {}, rupees(r.p)));
        })) : h('p', { class: 'empty small' }, 'Nothing unpaid.')),
      h('section', { class: 'card span-2' },
        cardHead('Visitors · last 30 days', h('span', { class: 'sub small' }, `${num(visitors30)} visitors · ${num(leads30)} enquiries · ${visitors30 ? ((leads30 / visitors30) * 100).toFixed(1) : '0'}% became enquiries`)),
        areaChart(t.series, 'visitors', 'Visitors'),
        h('h3', { class: 'mini' }, 'Enquiries per day'),
        barChart(t.series, 'leads', 'Enquiries')),
      h('section', { class: 'card' },
        cardHead('Latest enquiries', h('a', { href: '#/leads', class: 'small' }, 'See all')),
        d.recent.length
          ? h('ul', { class: 'list' }, d.recent.map((l) => h('li', {}, h('a', { href: `#/leads/${l.id}` },
            h('span', { class: 'avatar', 'aria-hidden': 'true' }, l.name[0].toUpperCase()),
            h('span', { class: 'grow' }, h('b', {}, l.name), h('small', {}, `${NEED[l.need]} · ${ago(l.created_at)}`)),
            badge(l.status)))))
          : h('p', { class: 'empty' }, 'No enquiries yet. They’ll appear here the moment someone fills the form.'))));
}

// ---------- analytics ----------
let liveTimer = null;
function stopLive() { clearInterval(liveTimer); liveTimer = null; }

function liveList(people) {
  if (!people.length) return h('p', { class: 'empty small' }, 'Nobody is on the website right now. This updates every 15 seconds.');
  return h('ul', { class: 'live-list' }, people.map((p) => h('li', {},
    h('i', { class: 'pulse', 'aria-hidden': 'true' }),
    h('span', { class: 'grow' }, h('b', {}, pageName(p.path)), h('small', {}, [p.city, countryName(p.country)].filter((x) => x && x !== 'Unknown').join(', ') || 'Unknown place', ` · ${DEVICE[p.device] || p.device} · ${p.browser} · from ${p.src}`)),
    h('small', { class: 'sub' }, `${duration(p.seconds)} on page`))));
}

async function analyticsPage(params) {
  const days = [7, 30, 90].includes(Number(params.get('days'))) ? Number(params.get('days')) : 30;
  const a = await api(`analytics?days=${days}`);
  const T = a.totals, P = a.previous;
  const bounce = (x) => (x.sessions ? Math.round((x.bounced / x.sessions) * 100) : 0);
  const conv = (x) => (x.visitors ? (x.leads / x.visitors) * 100 : 0);
  const ev = (k) => a.events[k] || 0;
  const vs = `vs previous ${days} days`;

  // Range tabs: a real tablist (arrow keys move between ranges).
  const ranges = [[7, '7 days'], [30, '30 days'], [90, '90 days']];
  const tabs = h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Date range' }, ranges.map(([v, t]) =>
    h('button', { type: 'button', role: 'tab', 'aria-selected': String(v === days), tabindex: v === days ? '0' : '-1', onclick: () => (location.hash = `#/analytics?days=${v}`) }, t)));
  tabs.addEventListener('keydown', (e) => {
    const i = ranges.findIndex(([v]) => v === days);
    const j = e.key === 'ArrowRight' ? Math.min(2, i + 1) : e.key === 'ArrowLeft' ? Math.max(0, i - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? 2 : -1;
    if (j < 0) return;
    e.preventDefault();
    location.hash = `#/analytics?days=${ranges[j][0]}`;
  });

  const liveCount = h('b', {}, num(a.live.count));
  const liveBox = h('div', {}, liveList(a.live.people));
  const liveStamp = h('small', { class: 'sub' }, 'Updated just now');

  shell('Analytics', `Since ${when(a.start)} · times in IST · no cookies`, [tabs],
    h('div', { class: 'kpis' },
      kpi('Visitors', num(T.visitors), [delta(T.visitors, P.visitors), ` ${vs}`]),
      kpi('Page views', num(T.views), [delta(T.views, P.views), ` ${vs}`]),
      kpi('Avg. time per visit', duration(T.avg_sec), [delta(T.avg_sec, P.avg_sec), ` ${vs}`, ' · ', h('b', {}, String(a.pagesPerSession || 0)), ' pages per visit']),
      kpi('Left after one page', `${bounce(T)}%`, [delta(bounce(T), bounce(P), 'down'), ` ${vs}`]),
      kpi('Enquiries', num(T.leads), [h('b', {}, `${conv(T).toFixed(1)}%`), ' of visitors', ' · ', delta(T.leads, P.leads)], { href: '#/leads' })),
    h('div', { class: 'grid-dash' },
      h('section', { class: 'card span-2' }, cardHead('Visitors per day'), areaChart(a.series, 'visitors', 'Visitors'),
        h('h3', { class: 'mini' }, 'Enquiries per day'), barChart(a.series, 'leads', 'Enquiries')),
      h('section', { class: 'card card--live' },
        cardHead('Live now', liveStamp),
        h('p', { class: 'live-count' }, h('i', { class: 'pulse', 'aria-hidden': 'true' }), liveCount, ' on the website'),
        liveBox),
      h('section', { class: 'card' }, cardHead('From visit to enquiry'),
        funnel([['Visitors', T.visitors], ['Clicked “Get a quote”', ev('quote_click')], ['Started the form', ev('form_start')], ['Sent the form', ev('form_submit')]]),
        h('p', { class: 'sub small' }, `Also: ${num(ev('whatsapp'))} WhatsApp taps, ${num(ev('call'))} call taps, ${num(ev('email'))} email taps.`)),
      h('section', { class: 'card' }, cardHead('Phone or computer'), splitBar(a.devices, DEVICE),
        h('h3', { class: 'mini' }, 'Browsers'), barList(a.browsers), h('h3', { class: 'mini' }, 'Systems'), barList(a.os)),
      h('section', { class: 'card span-2' }, cardHead('Busiest times'), heatmap(a.hours || [])),
      h('section', { class: 'card' }, cardHead('How long people stay on a page'),
        columns(['Under 10s', '10–30s', '30s–1m', '1–3m', '3m+'].map((k, b) => ({ k, n: (a.timeBuckets || []).find((x) => x.b === b)?.n || 0 }))),
        h('p', { class: 'sub small' }, 'Under 10 seconds usually means the page didn’t match what they were looking for.')),
      h('section', { class: 'card' }, cardHead('Channels'), barList(a.channels || [], { empty: 'No visits yet.' }),
        h('h3', { class: 'mini' }, 'Top sources'), barList(a.sources.slice(0, 8), { label: (k) => (k === 'Direct' ? 'Direct / typed the address' : k) })),
      h('section', { class: 'card' }, cardHead('Pages'),
        (a.pageTimes || []).length ? table(['Page', 'Visitors', 'Views', 'Avg. time'], a.pageTimes.map((p) => ({ cells: [pageName(p.k), num(p.visitors), num(p.views), duration(p.avg_sec)] })), [1, 2, 3]) : barList(a.pages, { label: pageName })),
      h('section', { class: 'card' }, cardHead('Countries'), barList(a.countries, { label: countryName })),
      h('section', { class: 'card' }, cardHead('Cities'), barList(a.cities))),
    h('p', { class: 'sub small' }, 'Counted on this website only. No cookies; each visitor is a scrambled code that changes every day, so the same person on two days counts twice. Bots and people with “Do Not Track” on are not counted.'));

  // Refresh "Live now" every 15 seconds while this page is open and visible.
  liveTimer = setInterval(async () => {
    if (document.visibilityState !== 'visible' || !liveBox.isConnected) return;
    try {
      const l = await request('live', 'GET');
      liveCount.textContent = num(l.count);
      liveBox.replaceChildren(liveList(l.people));
      liveStamp.textContent = `Updated ${new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false })}`;
    } catch { /* keep the last view */ }
  }, 15000);
}

// ---------- tables (cards on phones) ----------
function table(headers, rows, numericCols = []) {
  return h('div', { class: 'table-wrap' }, h('table', {},
    h('thead', {}, h('tr', {}, headers.map((t, i) => h('th', { class: numericCols.includes(i) ? 'num' : null }, t)))),
    h('tbody', {}, rows.map((r) => h('tr', { 'data-href': r.href || null, tabindex: r.href ? '0' : null, onclick: r.href ? () => (location.hash = r.href) : null, onkeydown: r.href ? (e) => { if (e.key === 'Enter') location.hash = r.href; } : null },
      r.cells.map((c, i) => h('td', { class: numericCols.includes(i) ? 'num' : null, 'data-label': headers[i] || null }, c ?? '—')))))));
}

function filterBar(param, options, current, base, counts = {}) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': 'Filter' },
    [['', 'All'], ...options].map(([v, label]) => h('button', { type: 'button', 'aria-pressed': String((current || '') === v), onclick: () => (location.hash = v ? `${base}?${param}=${v}` : base) },
      label, counts[v] ? h('span', { class: 'n' }, counts[v]) : null)));
}

// ---------- enquiries ----------
// Status pipeline cards on top (click to filter), one tidy filter row, and two views:
// a list (table) or a board with one column per status.
const STATUS_META = {
  new: ['New', 'Not replied yet'], contacted: ['Contacted', 'Replied, talking'], quoted: ['Quoted', 'Price sent'],
  won: ['Won', 'Became a client'], lost: ['Lost', 'Didn’t go ahead'],
};
async function leadsPage(params) {
  const status = params.get('status') || '';
  const due = params.get('due') || '';
  const need = params.get('need') || '';
  const q = params.get('q') || '';
  let view = params.get('view') || localStorage.getItem('sb_leads_view') || 'list';
  if (!['list', 'board'].includes(view)) view = 'list';
  const state = { status, due, need, q, view };
  const link = (patch) => {
    const s = { ...state, ...patch };
    return '#/leads?' + new URLSearchParams(Object.entries(s).filter(([k, v]) => v && !(k === 'view' && v === 'list')));
  };
  // The board shows every status, so it ignores the status filter.
  const qs = new URLSearchParams(Object.entries({ status: view === 'board' ? '' : status, due, need, q }).filter(([, v]) => v));
  const { leads, counts, today } = await api('leads?' + qs);
  newCount = counts.new || 0;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const nextCell = (l) => {
    if (!l.due) return h('span', { class: 'sub' }, '—');
    const n = dayDiff(l.due, today);
    return h('span', { class: `due-chip ${n < 0 ? 'due-late' : n === 0 ? 'due-today' : ''}` }, dueText(l.due, today), h('small', {}, l.follow_up_on ? 'Follow-up' : 'First reply'));
  };

  // Pipeline: one card per status with its count.
  const pipe = h('nav', { class: 'pipe', 'aria-label': 'Enquiries by status' },
    h('a', { href: link({ status: '' }), class: 'pipe-card st-all', 'aria-current': !status ? 'true' : null },
      h('span', { class: 'pipe-label' }, 'All'), h('b', {}, total), h('small', {}, 'Every enquiry')),
    LEAD_STATUS.map((s) => h('a', { href: link({ status: status === s ? '' : s }), class: `pipe-card st-${s}`, 'aria-current': status === s ? 'true' : null },
      h('span', { class: 'pipe-label' }, h('i', { 'aria-hidden': 'true' }), STATUS_META[s][0]), h('b', {}, counts[s] || 0), h('small', {}, STATUS_META[s][1]))));

  // Filter row: search, need, next step, view switch.
  const search = h('input', { class: 'search', type: 'search', placeholder: 'Name, phone, business, city…', value: q, 'aria-label': 'Search enquiries' });
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') location.hash = link({ q: search.value.trim() }); });
  const needSel = h('select', { 'aria-label': 'What they need', onchange: (e) => (location.hash = link({ need: e.target.value })) },
    h('option', { value: '' }, 'Any need'), Object.entries(NEED).map(([k, v]) => h('option', { value: k, selected: need === k }, v)));
  const DUE_F = [['', 'Any time'], ['open', 'Open'], ['today', 'Due today'], ['late', 'Late']];
  const dueSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Next step' },
    DUE_F.map(([k, label]) => h('button', { type: 'button', 'aria-pressed': String(due === k), onclick: () => (location.hash = link({ due: k })) }, label)));
  const viewSeg = h('div', { class: 'seg seg--icons', role: 'group', 'aria-label': 'View' },
    [['list', 'List'], ['board', 'Board']].map(([k, label]) => h('button', {
      type: 'button', 'aria-pressed': String(view === k),
      onclick: () => { localStorage.setItem('sb_leads_view', k); location.hash = link({ view: k }); },
    }, label)));
  const active = [status && STATUS_META[status][0], need && NEED[need], due && DUE_F.find(([k]) => k === due)[1], q && `“${q}”`].filter(Boolean);
  const toolbar = h('div', { class: 'toolbar card' },
    h('label', { class: 'tb-search' }, icon('search'), search),
    needSel, dueSeg, viewSeg,
    active.length ? h('p', { class: 'tb-active' }, `Showing ${leads.length} · ${active.join(' · ')}`, ' ', h('a', { href: '#/leads' + (view === 'board' ? '?view=board' : '') }, 'Clear filters')) : null);

  const empty = h('div', { class: 'card empty' },
    due === 'late' ? 'Nothing late. Nice.' : due === 'today' ? 'Nothing due today.' : active.length ? 'No enquiries match these filters.' : 'No enquiries yet. They’ll appear here when someone fills the form on your website.');

  const listView = () => leads.length
    ? table(['Name', 'Needs', 'Next step', 'Status', 'Email', 'Received'], leads.map((l) => ({
      href: `#/leads/${l.id}`,
      cells: [h('span', { class: 'cell-main' }, h('b', {}, l.name), h('small', {}, [l.phone, l.business, l.city].filter(Boolean).join(' · '))), NEED[l.need], nextCell(l), badge(l.status), badge(l.mail_status, MAIL[l.mail_status]), ago(l.created_at)],
    })))
    : empty;

  const boardView = () => h('div', { class: 'board' }, LEAD_STATUS.map((s) => {
    const col = leads.filter((l) => l.status === s);
    return h('section', { class: `board-col st-${s}`, 'aria-label': STATUS_META[s][0] },
      h('header', {}, h('i', { 'aria-hidden': 'true' }), h('b', {}, STATUS_META[s][0]), h('span', { class: 'n' }, col.length)),
      col.length
        ? col.map((l) => h('a', { class: 'bcard', href: `#/leads/${l.id}` },
          h('b', {}, l.name), h('span', { class: 'sub' }, NEED[l.need]),
          h('span', { class: 'bcard-meta' }, nextCell(l), h('small', {}, ago(l.created_at)))))
        : h('p', { class: 'board-empty' }, 'None'));
  }));

  shell('Enquiries', `${total} total · ${counts.new || 0} new`,
    [h('a', { class: 'btn btn--ghost', href: '/api/admin/leads.csv', download: '' }, icon('download'), 'Export CSV')],
    h('div', { class: 'stack' }, pipe, toolbar, view === 'board' ? (leads.length ? boardView() : empty) : listView()));
}

async function leadPage(id) {
  const { lead: l, notes } = await api(`leads/${id}`);
  const digits = l.phone.replace(/\D/g, '').replace(/^0+/, '');
  const wa = 'https://wa.me/' + (digits.length === 10 ? '91' + digits : digits) + '?text=' + encodeURIComponent(`Hi ${l.name.split(' ')[0]}, this is Sunil — thanks for your website enquiry.`);
  // Optimistic: the pressed button moves at once; if the server refuses, it moves back.
  const setStatus = async (st, btns) => {
    if (st === l.status) return;
    const prev = l.status;
    const paint = (v) => btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.s === v)));
    paint(st); l.status = st;
    try {
      await api(`leads/${id}`, { method: 'PATCH', body: { status: st } });
      patchCache(`leads/${id}`, (v) => { v.lead.status = st; if (st === 'won' || st === 'lost') v.lead.follow_up_on = null; return v; });
      if (st === 'won' || st === 'lost') { l.follow_up_on = null; fuInput.value = ''; }
      paintFu();
      toast(`Marked as ${st}`);
    } catch (x) { paint(prev); l.status = prev; toast(x.message, true); }
  };
  const note = h('textarea', { maxlength: 2000, placeholder: 'Call notes, quote sent, next step…', 'aria-label': 'New note' });
  const noteItem = (n, saving = false) => h('li', { class: saving ? 'is-saving' : '' }, h('small', {}, `${saving ? 'Saving…' : when(n.created_at)} · ${n.author || 'admin'}`), n.body);
  const noteList = h('ul', { class: 'notes' }, notes.map((n) => noteItem(n)));
  const emptyNotes = h('p', { class: 'empty small' }, 'No notes yet.');
  // Follow-up date (IST). Quick picks cover the usual cases; the date field covers the rest.
  const todayIST = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  const fuInput = h('input', { type: 'date', min: todayIST, value: l.follow_up_on || '', 'aria-label': 'Follow-up date' });
  const fuText = h('p', { class: 'sub small', 'aria-live': 'polite' });
  const paintFu = () => { fuText.textContent = l.follow_up_on ? `Next follow-up: ${shortDay(l.follow_up_on)} (${dueText(l.follow_up_on, todayIST).toLowerCase()})` : ['won', 'lost'].includes(l.status) ? 'Closed, no follow-up needed.' : 'No date set: a first reply is due the day after the enquiry came in.'; };
  const setFu = async (v) => {
    const prev = l.follow_up_on;
    l.follow_up_on = v || null; fuInput.value = v || ''; paintFu();
    try {
      await api(`leads/${id}`, { method: 'PATCH', body: { follow_up_on: v || null } });
      patchCache(`leads/${id}`, (x) => { x.lead.follow_up_on = v || null; return x; });
      toast(v ? `Follow-up set for ${shortDay(v)}` : 'Follow-up cleared');
    } catch (x) { l.follow_up_on = prev; fuInput.value = prev || ''; paintFu(); toast(x.message, true); }
  };
  fuInput.addEventListener('change', () => setFu(fuInput.value));
  paintFu();
  const dl = (pairs) => h('dl', { class: 'dl' }, pairs.filter(([, v]) => v).map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  const resendBtn = h('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, 'Try sending again');
  resendBtn.addEventListener('click', () => busy(resendBtn, async () => { await api(`leads/${id}/resend`, { method: 'POST' }); toast('Email sent'); leadPage(id); }));
  const convertBtn = h('button', { class: 'btn', type: 'button' }, 'Convert to client');
  convertBtn.addEventListener('click', () => busy(convertBtn, async () => { const r = await api(`leads/${id}/convert`, { method: 'POST' }); toast('Client created'); location.hash = `#/clients/${r.clientId}`; }));

  shell(l.name, `${l.ref} · received ${when(l.created_at)}`, [
    h('a', { class: 'btn btn--wa', href: wa, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'),
    h('a', { class: 'btn btn--ghost', href: 'tel:' + l.phone.replace(/[^\d+]/g, '') }, 'Call'),
    l.email ? h('a', { class: 'btn btn--ghost', href: 'mailto:' + l.email }, 'Email') : null,
    l.client_id ? h('a', { class: 'btn', href: `#/clients/${l.client_id}` }, 'Open client') : convertBtn,
  ],
    h('div', { class: 'cols' },
      h('div', { class: 'stack' },
        h('section', { class: 'card' }, h('h2', {}, 'Details'),
          dl([['Phone', l.phone], ['Email', l.email], ['Business', l.business], ['City', l.city], ['Needs', NEED[l.need]], ['Option', PLAN[l.plan]], ['Message', l.message], ['Country', l.country], ['Came from', l.page ? pageName(l.page) : '']])),
        h('section', { class: 'card' }, h('h2', {}, 'Notes'),
          h('form', { class: 'stack', onsubmit: async (e) => {
            e.preventDefault();
            const text = note.value.trim(); if (!text) return;
            // Show the note straight away, marked as saving; swap in the saved copy when the server answers.
            const li = noteItem({ created_at: null, author: me?.email, body: text }, true);
            noteList.prepend(li); emptyNotes.remove(); note.value = '';
            try {
              const r = await api(`leads/${id}/notes`, { method: 'POST', body: { body: text } });
              li.replaceWith(noteItem(r.note));
              patchCache(`leads/${id}`, (v) => { v.notes.unshift(r.note); return v; });
            } catch (x) { li.remove(); note.value = text; toast(x.message, true); }
          } },
            note, h('div', {}, h('button', { class: 'btn btn--sm', type: 'submit' }, 'Add note'))),
          noteList, notes.length ? null : emptyNotes)),
      h('div', { class: 'stack' },
        h('section', { class: 'card' }, h('h2', {}, 'Status'),
          (() => { const btns = LEAD_STATUS.map((st) => h('button', { type: 'button', class: `p-${st}`, 'data-s': st, 'aria-pressed': String(l.status === st) }, cap(st)));
            btns.forEach((b) => b.addEventListener('click', () => setStatus(b.dataset.s, btns)));
            return h('div', { class: 'pipeline', role: 'group', 'aria-label': 'Status' }, btns); })()),
        h('section', { class: 'card' }, h('h2', {}, 'Follow-up'), fuText,
          h('div', { class: 'quick' }, [['Tomorrow', 1], ['In 3 days', 3], ['Next week', 7]].map(([k, n]) => h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: () => setFu(addDays(todayIST, n)) }, k)),
            h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: () => setFu(null) }, 'Clear')),
          h('label', {}, 'Or pick a date', fuInput)),
        h('section', { class: 'card' }, h('h2', {}, 'Emails'),
          h('p', {}, badge(l.mail_status, MAIL[l.mail_status])),
          l.mail_error ? h('p', { class: 'mail-err' }, l.mail_error) : null,
          h('p', { class: 'sub small' }, l.email ? 'One email goes to the customer, with you in CC.' : 'No customer email given — the details were emailed to you.'),
          // Only offer a resend when the email didn't go out (failed, skipped, or stuck for over 5 minutes).
          ['failed', 'skipped'].includes(l.mail_status) || (l.mail_status === 'pending' && Date.now() - new Date(l.created_at.replace(' ', 'T') + 'Z') > 300000) ? resendBtn : null),
        h('section', { class: 'card card--danger' }, h('h2', {}, 'Delete'),
          h('p', { class: 'sub small' }, 'Removes this enquiry and its notes for good (e.g. if the person asks you to delete their data).'),
          h('button', { class: 'btn btn--danger btn--sm', onclick: async () => { if (!(await confirmDialog({ title: `Delete enquiry ${l.ref}?`, body: `${l.name}’s enquiry and its notes will be removed for good. This can’t be undone.`, action: 'Delete enquiry' }))) return; try { await api(`leads/${id}`, { method: 'DELETE' }); toast('Enquiry deleted'); location.hash = '#/leads'; } catch (x) { toast(x.message, true); } } }, icon('trash'), 'Delete enquiry')))));
}

// ---------- clients ----------
async function clientsPage(params) {
  const stage = params.get('stage') || '';
  const q = (params.get('q') || '').toLowerCase();
  const { clients } = await api('clients');
  const list = clients.filter((c) => (!stage || c.stage === stage) && (!q || [c.name, c.business, c.city, c.phone, c.domain].join(' ').toLowerCase().includes(q)));
  const counts = {};
  clients.forEach((c) => { counts[c.stage] = (counts[c.stage] || 0) + 1; });
  const live = clients.filter((c) => c.stage !== 'cancelled');
  const mrr = live.filter((c) => c.plan === 'managed').reduce((a, c) => a + (c.monthly_fee_paise || 0), 0);
  const unpaid = clients.reduce((a, c) => a + (c.due_paise || 0), 0);
  const paid = clients.reduce((a, c) => a + (c.paid_paise || 0), 0);
  const kpi = (label, value, sub, tone) => h('div', { class: `mini-kpi ${tone || ''}` }, h('span', {}, label), h('b', {}, value), sub ? h('small', {}, sub) : null);
  const search = h('input', { class: 'search', type: 'search', placeholder: 'Name, business, city, domain…', value: params.get('q') || '', 'aria-label': 'Search clients' });
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') location.hash = '#/clients?' + new URLSearchParams({ ...(stage && { stage }), ...(search.value.trim() && { q: search.value.trim() }) }); });
  shell('Clients', `${clients.length} total`, [h('a', { class: 'btn', href: '#/clients/new' }, icon('plus'), 'Add client')],
    h('div', { class: 'stack' },
      h('div', { class: 'mini-kpis' },
        kpi('Active clients', live.length, `${clients.length - live.length} cancelled`),
        kpi('Monthly income', rupees(mrr), 'from managed plans', 'tone-ok'),
        kpi('Unpaid', rupees(unpaid), 'sent, not yet paid', unpaid ? 'tone-warn' : ''),
        kpi('Received so far', rupees(paid), 'all paid invoices')),
      h('div', { class: 'toolbar card' }, h('label', { class: 'tb-search' }, icon('search'), search), filterBar('stage', STAGES.map((s) => [s, cap(s)]), stage, '#/clients', counts)),
      list.length
        ? table(['Client', 'Plan', 'Stage', 'Domain', 'Monthly', 'Unpaid', ''], list.map((c) => ({ href: `#/clients/${c.id}`, cells: [h('span', { class: 'cell-person' }, h('span', { class: 'avatar avatar--sm', 'aria-hidden': 'true' }, c.name[0].toUpperCase()), h('span', { class: 'cell-main' }, h('b', {}, c.name), h('small', {}, [c.business, c.city].filter(Boolean).join(' · ')))), PLAN[c.plan], badge(c.stage), c.domain, c.plan === 'managed' ? rupees(c.monthly_fee_paise) : '—', c.due_paise ? h('b', { class: 'neg' }, rupees(c.due_paise)) : '—',
          menuButton(icon('more'), [['Open', 'arrow', () => (location.hash = `#/clients/${c.id}`)], ['New invoice', 'file', () => invoiceDialog(c.id, () => route())], ['Delete client', 'trash', () => deleteClient(c), { danger: true }]], `Actions for ${c.name}`)] })), [4, 5])
        : h('div', { class: 'card empty' }, q || stage ? 'No clients match.' : 'No clients yet. Convert an enquiry or add one.')));
}

async function clientPage(id) {
  const isNew = id === 'new';
  const data = isNew ? { client: { plan: 'managed', stage: 'onboarding', billing_day: 1 }, invoices: [] } : await api(`clients/${id}`);
  const c = data.client;
  const err = errorBox();
  const f = (name, label, attrs = {}) => h('label', {}, label, h('input', { name, value: c[name] ?? '', ...attrs }));
  const sel = (name, label, opts) => h('label', {}, label, h('select', { name }, opts.map(([v, t]) => h('option', { value: v, selected: c[name] === v }, t))));
  const save = h('button', { class: 'btn', type: 'submit' }, isNew ? 'Add client' : 'Save changes');
  const form = h('form', {
    class: 'card stack',
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      const body = Object.fromEntries(new FormData(form).entries());
      save.disabled = true;
      try {
        if (isNew) { const r = await api('clients', { method: 'POST', body }); toast('Client added'); location.hash = `#/clients/${r.id}`; }
        else { await api(`clients/${id}`, { method: 'PATCH', body }); toast('Saved'); clientPage(id); }
      } catch (x) { err.textContent = x.message; } finally { save.disabled = false; }
    },
  },
    err,
    h('h2', {}, 'Contact'),
    h('div', { class: 'grid grid-2' }, f('name', 'Name', { required: true, maxlength: 80 }), f('business', 'Business', { maxlength: 120 })),
    h('div', { class: 'grid grid-3' }, f('phone', 'Phone', { maxlength: 20, inputmode: 'tel' }), f('email', 'Email', { type: 'email', maxlength: 120 }), f('city', 'City', { maxlength: 60 })),
    h('h2', {}, 'Project'),
    h('div', { class: 'grid grid-3' }, sel('plan', 'Plan', [['managed', 'Fully managed'], ['build', 'One-time build']]), sel('stage', 'Stage', STAGES.map((s) => [s, cap(s)])), f('domain', 'Domain', { maxlength: 120, placeholder: 'example.in' })),
    h('h2', {}, 'Billing'),
    h('div', { class: 'grid grid-3' },
      h('label', {}, 'Setup / build fee (₹)', h('input', { name: 'setup_fee', inputmode: 'decimal', value: c.setup_fee_paise ? c.setup_fee_paise / 100 : '' })),
      h('label', {}, 'Monthly fee (₹)', h('input', { name: 'monthly_fee', inputmode: 'decimal', value: c.monthly_fee_paise ? c.monthly_fee_paise / 100 : '' })),
      f('billing_day', 'Billing day (1–28)', { type: 'number', min: 1, max: 28 })),
    h('h2', {}, 'Tax details ', h('small', { class: 'sub' }, '(only for GST invoices)')),
    h('div', { class: 'grid grid-2' },
      f('gstin', 'Client GSTIN', { maxlength: 15, placeholder: '15 characters', autocapitalize: 'characters', spellcheck: 'false' }),
      h('label', {}, 'State', h('select', { name: 'state' }, h('option', { value: '' }, '—'), STATE_NAMES.map((n) => h('option', { value: n, selected: c.state === n }, n))))),
    h('label', {}, 'Notes', h('textarea', { name: 'notes', maxlength: 4000 }, c.notes || '')),
    h('div', { class: 'form-actions' }, save));

  const due = data.invoices.filter((i) => i.status === 'sent').reduce((a, i) => a + i.amount_paise, 0);
  shell(isNew ? 'New client' : c.name, isNew ? null : [c.business, PLAN[c.plan], due ? `${rupees(due)} unpaid` : null].filter(Boolean).join(' · '),
    isNew ? null : [h('button', { class: 'btn', onclick: () => invoiceDialog(c.id, () => clientPage(id)) }, icon('plus'), 'New invoice'),
      menuButton(h('span', { class: 'btn btn--ghost btn--icon' }, icon('more')), [['Delete client', 'trash', () => deleteClient({ ...c, invoice_count: data.invoices.length }), { danger: true }]], 'More actions')],
    h('div', { class: 'stack' },
      isNew ? null : (() => {
        const sumBy = (st) => data.invoices.filter((i) => st.includes(i.status)).reduce((a, i) => a + i.amount_paise, 0);
        return h('div', { class: 'mini-kpis' },
          h('div', { class: 'mini-kpi' }, h('span', {}, 'Billed'), h('b', {}, rupees(sumBy(['sent', 'paid']))), h('small', {}, `${data.invoices.length} invoice(s)`)),
          h('div', { class: 'mini-kpi tone-ok' }, h('span', {}, 'Paid'), h('b', {}, rupees(sumBy(['paid'])))),
          h('div', { class: `mini-kpi ${due ? 'tone-warn' : ''}` }, h('span', {}, 'Unpaid'), h('b', {}, rupees(due))),
          h('div', { class: 'mini-kpi' }, h('span', {}, c.plan === 'managed' ? 'Monthly fee' : 'Build fee'), h('b', {}, rupees(c.plan === 'managed' ? c.monthly_fee_paise : c.setup_fee_paise)), h('small', {}, badge(c.stage))));
      })(),
      form,
      isNew ? null : h('section', { class: 'stack' }, h('h2', { class: 'section-title' }, 'Invoices'), invoiceTable(data.invoices, () => clientPage(id), false)),
      isNew ? null : h('section', { class: 'card card--danger danger-zone' },
        h('div', {}, h('h2', {}, 'Delete this client'), h('p', { class: 'sub small' }, `Removes ${c.name} and ${data.invoices.length ? `their ${data.invoices.length} invoice(s)` : 'their details'} for good. Enquiries stay, unlinked.`)),
        h('button', { class: 'btn btn--danger btn--sm', type: 'button', onclick: () => deleteClient({ ...c, invoice_count: data.invoices.length }) }, icon('trash'), 'Delete client'))));
}

async function deleteClient(c) {
  const n = c.invoice_count || 0;
  if (n) { toast(`${c.name} has ${n} invoice(s), so the record has to stay. Set the stage to “Cancelled” instead.`, true); return; }
  const ok = await confirmDialog({
    title: `Delete ${c.name}?`,
    body: 'Their details are removed for good. This can’t be undone.',
    action: 'Delete client',
  });
  if (!ok) return;
  try { await api(`clients/${c.id}`, { method: 'DELETE' }); toast('Client deleted'); if (location.hash === '#/clients') route(); else location.hash = '#/clients'; } catch (x) { toast(x.message, true); }
}

async function deleteInvoice(i, after) {
  const ok = await confirmDialog({
    title: `Delete invoice ${i.number}?`,
    body: `${rupees(i.amount_paise)} · ${i.description}. Its number will be used for your next invoice, so only delete it if you haven’t given it to the client. This can’t be undone.`,
    action: 'Delete invoice',
  });
  if (!ok) return;
  try { await api(`invoices/${i.id}`, { method: 'DELETE' }); toast(`Invoice ${i.number} deleted`); after(); } catch (x) { toast(x.message, true); }
}

// Cancelled invoices keep their number, so the series has no gaps, and stop counting as income.
async function cancelInvoice(i, after) {
  const ok = await confirmDialog({
    title: `Cancel invoice ${i.number}?`,
    body: `${i.status === 'paid' ? `It is marked as paid (${rupees(i.amount_paise)}); cancelling removes that payment from your income. ` : ''}The invoice stays in your records as cancelled and keeps its number.`,
    action: 'Cancel invoice',
  });
  if (!ok) return;
  try { await api(`invoices/${i.id}`, { method: 'PATCH', body: { status: 'cancelled' } }); toast(`Invoice ${i.number} cancelled`); after(); } catch (x) { toast(x.message, true); }
}

function invoiceTable(rows, reload, showClient = true) {
  if (!rows.length) return h('div', { class: 'card empty' }, 'No invoices.');
  const state = (i) => (i.status === 'sent' && i.due_date < today() ? 'overdue' : i.status);
  const headers = ['Number', ...(showClient ? ['Client'] : []), 'Description', 'Due', 'Status', 'Amount', ''];
  return table(headers,
    rows.map((i) => ({
      href: `#/invoices/${i.id}`,
      cells: [h('b', { class: 'mono' }, i.number), ...(showClient ? [h('a', { href: `#/clients/${i.client_id}`, onclick: (e) => e.stopPropagation() }, i.client_name)] : []), h('span', { class: 'cell-main' }, i.description, i.tax_mode && i.tax_mode !== 'none' ? h('small', { class: 'tag-gst' }, 'GST') : null), when(i.due_date), badge(state(i)), h('b', {}, rupees(i.amount_paise)),
        h('span', { class: 'row-actions' },
          i.status === 'sent' ? h('button', { class: 'btn btn--ghost btn--sm', onclick: (e) => { e.stopPropagation(); paidDialog(i, reload); } }, 'Mark paid') : i.status === 'paid' ? h('small', { class: 'sub' }, `Paid ${when(i.paid_on)}`) : null,
          menuButton(icon('more'), [
            ['View invoice', 'file', () => (location.hash = `#/invoices/${i.id}`)],
            ['Download PDF', 'download', () => (location.hash = `#/invoices/${i.id}?print=1`)],
            i.status !== 'cancelled' ? ['Email to client', 'send', async () => { try { const { invoice } = await api(`invoices/${i.id}`); emailInvoiceDialog(invoice, reload); } catch (x) { toast(x.message, true); } }] : null,
            i.status === 'sent' ? ['Mark as paid', 'check', () => paidDialog(i, reload)] : null,
            i.status !== 'cancelled' ? ['Cancel invoice', 'close', () => cancelInvoice(i, reload)] : null,
            ['Delete invoice', 'trash', () => deleteInvoice(i, reload), { danger: true }],
          ], `Actions for ${i.number}`))],
    })),
    [showClient ? 5 : 4]);
}

function modal(title, body, onSave, saveLabel = 'Save', cls = null) {
  const err = errorBox();
  const d = h('dialog', { 'aria-label': title, class: cls });
  const save = h('button', { class: 'btn', type: 'submit' }, saveLabel);
  const form = h('form', { class: 'stack', onsubmit: async (e) => { e.preventDefault(); save.disabled = true; try { await onSave(new FormData(form)); d.close(); } catch (x) { err.textContent = x.message; } finally { save.disabled = false; } } },
    h('h2', {}, title), err, body,
    h('div', { class: 'tools' }, save, h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => d.close() }, 'Cancel')));
  d.append(form);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(d);
  d.showModal();
}

// New invoice: line items, discount, and an optional GST section. The totals preview uses the
// same maths as the server (lib/gst.js), and the server recomputes everything before saving.
async function invoiceDialog(clientId, reload) {
  let settings = {};
  let clients = [];
  try {
    [settings, clients] = await Promise.all([api('settings').then((r) => r.settings), api('clients').then((r) => r.clients.filter((c) => c.stage !== 'cancelled'))]);
  } catch (x) { toast(x.message, true); return; }
  if (!clients.length) { toast('Add a client first, then create an invoice.', true); location.hash = '#/clients/new'; return; }
  const iso = (d) => new Date(d - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const issue = iso(Date.now());
  const due = iso(Date.now() + (Number(settings.due_days) || 7) * 864e5);
  const sellerState = stateOfGstin(settings.gstin);
  const byId = (id) => clients.find((c) => String(c.id) === String(id));

  // ----- inputs -----
  const clientSel = h('select', { name: 'client_id', required: true, disabled: !!clientId },
    clients.map((c) => h('option', { value: c.id, selected: String(c.id) === String(clientId) }, c.business ? `${c.name} — ${c.business}` : c.name)));
  const issueIn = h('input', { type: 'date', value: issue, required: true });
  const dueIn = h('input', { type: 'date', value: due, required: true });
  const discIn = h('input', { inputmode: 'decimal', placeholder: '0', 'aria-label': 'Discount in rupees' });
  const notesIn = h('textarea', { rows: 2, maxlength: 500, placeholder: 'Optional note printed on the invoice (e.g. “Thank you for your business”)' });

  // GST section
  let mode = 'none'; // none | gst
  const typeSeg = h('div', { class: 'seg seg--wide', role: 'group', 'aria-label': 'Invoice type' });
  const rateSel = h('select', { 'aria-label': 'GST rate' }, NEW_GST_RATES.map((r) => h('option', { value: r, selected: r === 18 }, `${r}%`)));
  const supplySel = h('select', { 'aria-label': 'Place of supply' }, h('option', { value: '' }, 'Choose state…'), STATE_NAMES.map((n) => h('option', { value: n }, n)));
  const gstinIn = h('input', { maxlength: 15, placeholder: '08ABCDE1234F1Z5 (optional)', autocapitalize: 'characters', spellcheck: 'false' });
  const sacIn = h('input', { value: DEFAULT_SAC, inputmode: 'numeric', maxlength: 8 });
  const taxKind = h('p', { class: 'gst-kind' });
  const gstBox = h('fieldset', { class: 'gst-box', hidden: true },
    h('legend', {}, 'GST details'),
    !settings.gstin ? h('p', { class: 'notice notice--warn' }, 'Add your own GSTIN in Settings → Invoices & payments first. GST invoices can’t be saved without it.') : null,
    h('div', { class: 'grid grid-2' },
      h('label', {}, 'GST rate', rateSel),
      h('label', {}, 'Place of supply', supplySel),
      h('label', {}, 'Client GSTIN', gstinIn),
      h('label', {}, 'SAC code', sacIn)),
    taxKind);
  const taxMode = () => (mode === 'none' ? 'none' : sellerState && supplySel.value && supplySel.value !== sellerState ? 'inter' : 'intra');

  // Line items
  const rowsBox = h('div', { class: 'li-rows' });
  const addRow = (d = '', q = 1, rate = '') => {
    const dIn = h('input', { value: d, maxlength: 200, placeholder: 'What is this for?', 'aria-label': 'Description' });
    const qIn = h('input', { value: q, inputmode: 'decimal', 'aria-label': 'Quantity' });
    const rIn = h('input', { value: rate, inputmode: 'decimal', placeholder: '0', 'aria-label': 'Rate in rupees' });
    const amt = h('output', { class: 'li-amt' }, '₹0');
    const row = h('div', { class: 'li-row' }, dIn, qIn, rIn, amt,
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Remove line', onclick: () => { if (rowsBox.children.length > 1) { row.remove(); recalc(); } else { dIn.value = ''; rIn.value = ''; recalc(); } } }, icon('trash')));
    row.read = () => ({ d: dIn.value.trim(), q: Number(qIn.value) || 0, rate: rIn.value.trim(), amtEl: amt });
    [dIn, qIn, rIn].forEach((x) => x.addEventListener('input', recalc));
    rowsBox.append(row);
    recalc();
    return dIn;
  };
  const quick = h('div', { class: 'li-quick' });
  const fillQuick = () => {
    const c = byId(clientSel.value) || {};
    const opts = [
      ['Website build', c.setup_fee_paise ? c.setup_fee_paise / 100 : ''],
      ['Monthly website care', c.monthly_fee_paise ? c.monthly_fee_paise / 100 : ''],
      ['Domain name (1 year)', ''], ['Hosting (1 year)', ''], ['Extra pages / changes', ''],
    ];
    quick.replaceChildren(h('span', { class: 'sub small' }, 'Quick add:'), ...opts.map(([d, r]) => h('button', { type: 'button', class: 'chip', onclick: () => {
      const last = rowsBox.lastElementChild?.read();
      if (last && !last.d && !last.rate) rowsBox.lastElementChild.remove();
      addRow(d, 1, r);
    } }, '+ ', d)));
    if (mode !== 'none') {
      gstinIn.value = c.gstin || '';
      supplySel.value = c.state || (c.gstin ? stateOfGstin(c.gstin) : '') || sellerState || '';
    }
  };

  // ----- live totals -----
  const sum = h('dl', { class: 'li-sum' });
  const totalOut = h('b', { class: 'li-total' }, '₹0');
  function recalc() {
    const lines = [...rowsBox.children].map((r) => r.read());
    const parsed = lines.map((l) => ({ d: l.d || 'x', q: l.q, r: Math.round((Number(String(l.rate).replace(/[,₹\s]/g, '')) || 0) * 100) }));
    lines.forEach((l, i) => { l.amtEl.textContent = money(Math.round(parsed[i].q * parsed[i].r)); });
    const tm = taxMode();
    const t = computeInvoice({ lines: parsed, discount: Math.round((Number(discIn.value) || 0) * 100), taxMode: tm, rate: Number(rateSel.value) });
    const row = (k, v, cls) => [h('dt', { class: cls }, k), h('dd', { class: cls }, v)];
    const half = t.rate / 2;
    sum.replaceChildren(
      ...row('Subtotal', money(t.subtotal)),
      ...(t.discount ? row('Discount', '− ' + money(t.discount)) : []),
      ...(tm !== 'none' && t.discount ? row('Taxable value', money(t.taxable)) : []),
      ...(tm === 'intra' ? [...row(`CGST ${half}%`, money(t.cgst)), ...row(`SGST ${half}%`, money(t.sgst))] : []),
      ...(tm === 'inter' ? row(`IGST ${t.rate}%`, money(t.igst)) : []));
    totalOut.textContent = money(t.total);
    taxKind.textContent = tm === 'intra' ? `Same state as you${sellerState ? ` (${sellerState})` : ''}: CGST + SGST, ${half}% each.` : tm === 'inter' ? `Different state: IGST ${t.rate}%.` : '';
  }
  const setMode = (m) => {
    mode = m;
    typeSeg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === m)));
    gstBox.hidden = m === 'none';
    fillQuick(); recalc();
  };
  typeSeg.append(...[['none', 'Without GST', 'Simple bill'], ['gst', 'With GST', 'Tax invoice']].map(([m, label, sub]) =>
    h('button', { type: 'button', 'data-m': m, 'aria-pressed': String(m === mode), onclick: () => setMode(m) }, h('b', {}, label), h('small', {}, sub))));
  [rateSel, supplySel, discIn].forEach((x) => x.addEventListener(x.tagName === 'SELECT' ? 'change' : 'input', recalc));
  clientSel.addEventListener('change', () => { fillQuick(); recalc(); });

  const body = h('div', { class: 'inv-form' },
    h('div', { class: 'grid grid-3' }, h('label', {}, 'Client', clientSel), h('label', {}, 'Invoice date', issueIn), h('label', {}, 'Due date', dueIn)),
    h('div', {}, h('p', { class: 'field-label' }, 'Invoice type'), typeSeg),
    gstBox,
    h('div', { class: 'li' },
      h('div', { class: 'li-head', 'aria-hidden': 'true' }, h('span', {}, 'Item / service'), h('span', {}, 'Qty'), h('span', {}, 'Rate (₹)'), h('span', {}, 'Amount'), h('span', {})),
      rowsBox,
      h('div', { class: 'li-actions' }, h('button', { type: 'button', class: 'btn btn--ghost btn--sm', onclick: () => addRow().focus() }, icon('plus'), 'Add line'), quick)),
    h('div', { class: 'li-foot' },
      h('div', { class: 'stack' }, h('label', {}, 'Discount (₹)', discIn), h('label', {}, 'Note', notesIn)),
      h('div', { class: 'li-totals' }, sum, h('div', { class: 'li-grand' }, h('span', {}, 'Total'), totalOut))));
  addRow();
  fillQuick();

  modal('New invoice', body, async () => {
    const items = [...rowsBox.children].map((r) => r.read()).filter((l) => l.d || l.rate).map(({ d, q, rate }) => ({ d, q, rate }));
    const tm = taxMode();
    const r = await api('invoices', { method: 'POST', body: {
      client_id: Number(clientSel.value), issue_date: issueIn.value, due_date: dueIn.value, items,
      discount: discIn.value, notes: notesIn.value, tax_mode: tm,
      ...(tm !== 'none' && { gst_rate: Number(rateSel.value), place_of_supply: supplySel.value, bill_gstin: gstinIn.value.trim(), sac: sacIn.value.trim() }),
    } });
    toast(`Invoice created · ${money(r.total)}`);
    if (clientId) reload(); else location.hash = `#/invoices/${r.id}`;
  }, 'Create invoice', 'dialog--wide');
}

function emailInvoiceDialog(inv, after) {
  const to = h('input', { name: 'to', type: 'email', required: true, maxlength: 120, value: inv.client_email || inv.emailed_to || '', placeholder: 'client@example.com', autocomplete: 'off' });
  modal(`Email ${inv.number}`, h('div', { class: 'stack' },
    h('p', { class: 'sub' }, inv.status === 'paid' ? 'Sends a payment receipt to the client.' : 'Sends the invoice with the amount, due date and how to pay. Replies come to you.'),
    h('label', {}, 'Client’s email', to),
    inv.emailed_at ? h('p', { class: 'sub small' }, `Last emailed to ${inv.emailed_to} on ${when(inv.emailed_at)}.`) : null),
  async (fd) => { const r = await api(`invoices/${inv.id}/send`, { method: 'POST', body: { to: fd.get('to') } }); toast(`Invoice emailed to ${r.to}`); after?.(); }, 'Send email');
  setTimeout(() => to.focus(), 50);
}

function paidDialog(inv, reload) {
  modal(`Mark ${inv.number} as paid`, h('div', { class: 'grid grid-2' },
    h('label', {}, 'Paid on', h('input', { name: 'paid_on', type: 'date', value: today(), required: true })),
    h('label', {}, 'Method', h('select', { name: 'method' }, ['upi', 'bank', 'cash', 'card', 'other'].map((m) => h('option', { value: m }, m.toUpperCase()))))),
  async (fd) => { await api(`invoices/${inv.id}`, { method: 'PATCH', body: { status: 'paid', ...Object.fromEntries(fd) } }); toast('Marked as paid'); reload(); });
}

async function invoicesPage(params) {
  const status = params.get('status') || '';
  const { invoices: all } = await api('invoices');
  const isOver = (i) => i.status === 'sent' && i.due_date < today();
  const invoices = status === 'overdue' ? all.filter(isOver) : status ? all.filter((i) => i.status === status) : all;
  const reload = () => { cache.delete('invoices'); invoicesPage(params); };
  const sum = (xs) => xs.reduce((a, i) => a + i.amount_paise, 0);
  const month = today().slice(0, 7);
  const counts = { sent: 0, overdue: 0, paid: 0, draft: 0, cancelled: 0 };
  all.forEach((i) => { counts[i.status] = (counts[i.status] || 0) + 1; if (isOver(i)) counts.overdue++; });
  const kpis = h('div', { class: 'mini-kpis' },
    h('div', { class: 'mini-kpi tone-warn' }, h('span', {}, 'Unpaid'), h('b', {}, rupees(sum(all.filter((i) => i.status === 'sent')))), h('small', {}, `${counts.sent} invoice(s)`)),
    h('div', { class: `mini-kpi ${counts.overdue ? 'tone-bad' : ''}` }, h('span', {}, 'Overdue'), h('b', {}, rupees(sum(all.filter(isOver)))), h('small', {}, counts.overdue ? `${counts.overdue} past due date` : 'Nothing late')),
    h('div', { class: 'mini-kpi tone-ok' }, h('span', {}, 'Paid this month'), h('b', {}, rupees(sum(all.filter((i) => i.status === 'paid' && (i.paid_on || '').startsWith(month)))))),
    h('div', { class: 'mini-kpi' }, h('span', {}, 'GST on invoices'), h('b', {}, rupees(all.filter((i) => i.status !== 'cancelled').reduce((a, i) => a + (i.tax_paise || 0), 0))), h('small', {}, 'excluding cancelled')));
  const monthly = h('button', { class: 'btn', type: 'button' }, 'Create this month’s invoices');
  monthly.addEventListener('click', () => busy(monthly, async () => { const r = await api('invoices/monthly', { method: 'POST' }); toast(r.created ? `${r.created} monthly invoice(s) created${r.noState ? `. ${r.noState} client(s) have no state saved, so CGST + SGST was used` : ''}` : 'All managed clients are already invoiced this month'); reload(); }));
  const total = invoices.reduce((a, i) => a + i.amount_paise, 0);
  shell('Invoices', `${invoices.length} shown · ${rupees(total)}`, [h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => invoiceDialog(null, reload) }, icon('plus'), 'New invoice'), monthly],
    h('div', { class: 'stack' },
      kpis,
      filterBar('status', [['sent', 'Unpaid'], ['overdue', 'Overdue'], ['paid', 'Paid'], ['draft', 'Draft'], ['cancelled', 'Cancelled']], status, '#/invoices', counts),
      h('p', { class: 'sub small' }, 'Monthly invoices are made for managed clients in the Build or Live stage. If your GSTIN is saved in Settings, 18% GST is added on top of the monthly fee. For one-time work, open the client and click “New invoice”.'),
      invoiceTable(invoices, reload)));
}

// ---------- one invoice (A4, prints/saves as PDF) ----------
const money = (p) => '₹' + ((p || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const METHOD = { upi: 'UPI', bank: 'bank transfer', cash: 'cash', card: 'card', other: 'other' };
// 125000 → "One lakh twenty-five thousand rupees only" (Indian numbering).
function inWords(paise) {
  const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const two = (n) => (n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? '-' + ones[n % 10] : ''));
  const three = (n) => [n >= 100 ? ones[Math.floor(n / 100)] + ' hundred' : '', n % 100 ? two(n % 100) : ''].filter(Boolean).join(' and ');
  const words = (n) => {
    if (!n) return 'zero';
    const parts = [];
    for (const [size, name] of [[1e7, 'crore'], [1e5, 'lakh'], [1e3, 'thousand']]) if (n >= size) { parts.push(`${words(Math.floor(n / size))} ${name}`); n %= size; }
    if (n) parts.push(three(n));
    return parts.join(' ');
  };
  const r = Math.floor(paise / 100), p = paise % 100;
  const out = `${words(r)} rupees${p ? ` and ${two(p)} paise` : ''} only`;
  return out[0].toUpperCase() + out.slice(1);
}

async function invoicePage(id, params) {
  const { invoice: i, settings: S } = await api(`invoices/${id}`);
  const overdue = i.status === 'sent' && i.due_date < today();
  const state = overdue ? 'overdue' : i.status;
  const STAMP = { paid: 'Paid', sent: 'Due', overdue: 'Overdue', draft: 'Draft', cancelled: 'Cancelled' };
  const reload = () => { cache.delete(`invoices/${id}`); invoicePage(id, new URLSearchParams()); };
  const print = () => window.print();
  const rows = (pairs) => pairs.filter(([, v]) => v).map(([k, v]) => h('div', { class: 'inv-kv' }, h('span', {}, k), h('b', {}, v)));

  shell(i.number, `${i.client_name} · ${money(i.amount_paise)}`, [
    h('button', { class: 'btn', type: 'button', onclick: print }, icon('download'), 'Download PDF'),
    i.status !== 'cancelled' ? h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => emailInvoiceDialog(i, reload) }, icon('send'), i.emailed_at ? 'Email again' : 'Email to client') : null,
    i.status === 'sent' ? h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => paidDialog(i, reload) }, icon('check'), 'Mark paid') : null,
    menuButton(h('span', { class: 'btn btn--ghost btn--icon' }, icon('more')), [
      ['Open client', 'users', () => (location.hash = `#/clients/${i.client_id}`)],
      i.status !== 'cancelled' ? ['Cancel invoice', 'close', () => cancelInvoice(i, reload)] : null,
      ['Delete invoice', 'trash', () => deleteInvoice(i, () => (location.hash = '#/invoices')), { danger: true }],
    ], 'More actions'),
  ],
    h('p', { class: 'sub small no-print' }, i.emailed_at ? `Emailed to ${i.emailed_to} on ${when(i.emailed_at)}. ` : '', 'Tip: “Download PDF” opens the print window — choose “Save as PDF” as the printer.'),
    h('article', { class: 'invoice-doc', 'aria-label': `Invoice ${i.number}` },
      h('header', { class: 'inv-top' },
        h('div', {},
          h('p', { class: 'inv-brand' }, S.business_name),
          S.tagline ? h('p', { class: 'inv-muted' }, S.tagline) : null,
          S.address ? h('p', { class: 'inv-muted' }, S.address) : null,
          h('p', { class: 'inv-muted' }, `${S.contact_email} · ${SITE.url.replace('https://', '')}`),
          S.phone || S.whatsapp ? h('p', { class: 'inv-muted' }, S.phone || `+${S.whatsapp}`) : null,
          S.gstin ? h('p', { class: 'inv-muted' }, `GSTIN: ${S.gstin}`) : null),
        h('div', { class: 'inv-title' },
          h('h2', {}, (i.tax_mode || 'none') !== 'none' ? 'Tax invoice' : 'Invoice'),
          h('p', { class: 'mono' }, i.number),
          h('span', { class: `inv-stamp inv-stamp--${state}` }, STAMP[state]))),
      h('div', { class: 'inv-meta' },
        h('div', {}, h('p', { class: 'inv-label' }, 'Billed to'),
          h('p', { class: 'inv-client' }, i.client_name),
          i.client_business ? h('p', {}, i.client_business) : null,
          i.client_city ? h('p', { class: 'inv-muted' }, i.client_city) : null,
          i.client_phone ? h('p', { class: 'inv-muted' }, i.client_phone) : null,
          i.client_email ? h('p', { class: 'inv-muted' }, i.client_email) : null,
          i.bill_gstin ? h('p', { class: 'inv-muted' }, `GSTIN: ${i.bill_gstin}`) : null),
        h('div', { class: 'inv-dates' }, rows([['Invoice date', when(i.issue_date)], ['Due date', when(i.due_date)], ['Period', i.period ? i.period.split('-').reverse().join('-') : null], ['Place of supply', i.place_of_supply], ['Website', i.client_domain]]))),
      (() => {
        // Older invoices have no items: show their single description as one line.
        let items = [];
        try { items = JSON.parse(i.items || '[]'); } catch { /* old row */ }
        if (!items.length) items = [{ d: i.description, q: 1, r: i.subtotal_paise ?? i.amount_paise }];
        const t = computeInvoice({ lines: items, discount: i.discount_paise || 0, taxMode: i.tax_mode || 'none', rate: i.gst_rate || 0 });
        const gst = (i.tax_mode || 'none') !== 'none';
        const showQty = items.some((l) => l.q !== 1) || items.length > 1;
        const half = t.rate / 2;
        return [
          h('table', { class: 'inv-table' },
            h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Description'), gst && i.sac ? h('th', {}, 'SAC') : null,
              showQty ? h('th', { class: 'num' }, 'Qty') : null, showQty ? h('th', { class: 'num' }, 'Rate') : null, h('th', { class: 'num' }, 'Amount'))),
            h('tbody', {}, t.rows.map((l, n) => h('tr', {}, h('td', {}, n + 1), h('td', {}, l.d), gst && i.sac ? h('td', { class: 'mono' }, i.sac) : null,
              showQty ? h('td', { class: 'num' }, l.q) : null, showQty ? h('td', { class: 'num' }, money(l.r)) : null, h('td', { class: 'num' }, money(l.amt)))))),
          h('div', { class: 'inv-sum' },
            h('div', { class: 'inv-words' }, h('p', { class: 'inv-label' }, 'Amount in words'), h('p', {}, inWords(i.amount_paise)),
              i.notes ? [h('p', { class: 'inv-label' }, 'Note'), h('p', {}, i.notes)] : null),
            h('div', { class: 'inv-totals' },
              rows([
                ['Subtotal', money(t.subtotal)],
                ['Discount', t.discount ? '− ' + money(t.discount) : null],
                ['Taxable value', gst && t.discount ? money(t.taxable) : null],
                [`CGST @ ${half}%`, i.tax_mode === 'intra' ? money(t.cgst) : null],
                [`SGST @ ${half}%`, i.tax_mode === 'intra' ? money(t.sgst) : null],
                [`IGST @ ${t.rate}%`, i.tax_mode === 'inter' ? money(t.igst) : null],
              ]),
              h('div', { class: 'inv-kv inv-total' }, h('span', {}, i.status === 'paid' ? 'Total paid' : 'Total due'), h('b', {}, money(i.amount_paise))))),
        ];
      })(),
      h('div', { class: 'inv-pay' },
        i.status === 'paid'
          ? h('p', {}, h('b', {}, 'Received with thanks. '), `Paid on ${when(i.paid_on)}${i.method ? ` by ${METHOD[i.method] || i.method}` : ''}.`)
          : i.status === 'cancelled' ? h('p', {}, h('b', {}, 'This invoice was cancelled. '), 'Nothing is due.')
            : [h('p', { class: 'inv-label' }, 'How to pay'),
              h('p', {}, `Please pay ${money(i.amount_paise)} by ${when(i.due_date)}.`),
              S.upi_id ? h('p', {}, 'UPI: ', h('b', {}, S.upi_id)) : null,
              S.bank_details ? h('p', {}, 'Bank: ', h('b', {}, S.bank_details)) : null,
              !S.upi_id && !S.bank_details ? h('p', { class: 'inv-muted' }, 'UPI or bank transfer — payment details are shared on WhatsApp or email.') : null,
              h('p', { class: 'inv-muted' }, `Please mention ${i.number} with your payment.`)]),
      h('footer', { class: 'inv-foot' }, S.invoice_note ? h('p', {}, S.invoice_note) : null, h('p', { class: 'inv-muted' }, `Questions about this invoice? ${S.contact_email}`), h('p', { class: 'inv-muted' }, 'This is a computer-generated invoice and needs no signature.'))));
  document.title = `${i.number} ${i.client_name}`.replace(/[\\/:*?"<>|]/g, ''); // becomes the PDF file name
  if (params.get('print') === '1') { history.replaceState(null, '', `#/invoices/${id}`); setTimeout(print, 300); }
}

const ACTION = { 'lead.status': 'Changed status', 'lead.note': 'Added a note', 'lead.convert': 'Converted to client', 'lead.delete': 'Deleted enquiry', 'lead.export': 'Exported CSV', 'lead.resend': 'Resent emails', 'client.create': 'Added client', 'client.update': 'Updated client', 'invoice.create': 'Created invoice', 'invoice.monthly': 'Monthly invoices', 'invoice.status': 'Invoice status', 'invoice.delete': 'Deleted invoice', 'client.delete': 'Deleted client', 'password.change': 'Changed password', 'password.reset': 'Reset password', 'mail.test': 'Sent test email', 'invoice.email': 'Emailed invoice', 'settings.update': 'Changed settings', 'session.logout_others': 'Logged out other devices' };
// Activity: a timeline grouped by day, filterable by kind, with the item's name and a link to it.
const ACT_KIND = { lead: ['Enquiries', 'inbox', 'k-lead'], client: ['Clients', 'users', 'k-client'], invoice: ['Invoices', 'file', 'k-invoice'], account: ['Settings & security', 'lock', 'k-account'] };
const actKind = (a) => (ACT_KIND[a.entity] ? a.entity : 'account');
async function activityPage(params = new URLSearchParams()) {
  const { activity } = await api('activity');
  const kind = ACT_KIND[params.get('kind')] ? params.get('kind') : '';
  const list = kind ? activity.filter((a) => actKind(a) === kind) : activity;
  const dayOf = (t) => istDayOf(t);
  const todayKey = dayOf(new Date().toISOString());
  const weekAgo = Date.now() - 7 * 864e5;
  const counts = activity.reduce((m, a) => { const k = actKind(a); m[k] = (m[k] || 0) + 1; return m; }, {});
  const stats = h('div', { class: 'act-stats' },
    [['Today', activity.filter((a) => dayOf(a.created_at) === todayKey).length], ['Last 7 days', activity.filter((a) => Date.parse(a.created_at.replace(' ', 'T') + 'Z') >= weekAgo).length], ['Shown here', `${activity.length} latest`]]
      .map(([k, v]) => h('div', { class: 'act-stat' }, h('b', {}, v), h('span', {}, k))));
  const tabs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Filter by kind' },
    [['', 'Everything', activity.length], ...Object.entries(ACT_KIND).map(([k, [l]]) => [k, l, counts[k] || 0])].map(([k, l, n]) =>
      h('button', { type: 'button', 'aria-pressed': String(kind === k), onclick: () => (location.hash = k ? `#/activity?kind=${k}` : '#/activity') }, l, n ? h('span', { class: 'n' }, n) : null)));
  const groups = [];
  for (const a of list) {
    const d = dayOf(a.created_at);
    if (!groups.length || groups[groups.length - 1].d !== d) groups.push({ d, items: [] });
    groups[groups.length - 1].items.push(a);
  }
  const dayLabel = (d) => (d === todayKey ? 'Today' : d === dayOf(new Date(Date.now() - 864e5).toISOString()) ? 'Yesterday' : d.split('-').reverse().join('-'));
  const href = (a) => (/delete$/.test(a.action) || !a.entity_id ? null : { lead: `#/leads/${a.entity_id}`, client: `#/clients/${a.entity_id}`, invoice: `#/invoices/${a.entity_id}` }[a.entity] || null);
  const item = (a) => {
    const k = actKind(a);
    const [, ic, cls] = ACT_KIND[k];
    const link = href(a);
    const name = a.name || (a.entity_id ? `${cap(a.entity)} #${a.entity_id}` : '');
    const body = h('div', { class: 'act-body' },
      h('p', { class: 'act-what' }, h('b', {}, ACTION[a.action] || a.action), name ? [' · ', link ? h('a', { href: link }, name) : h('span', {}, name)] : null),
      a.detail ? h('p', { class: 'act-detail' }, a.detail) : null);
    return h('li', { class: `act-item ${cls}${/delete/.test(a.action) ? ' act-danger' : ''}` },
      h('span', { class: 'act-ico', 'aria-hidden': 'true' }, icon(/delete/.test(a.action) ? 'trash' : ic)), body,
      h('time', { class: 'act-time', datetime: a.created_at, title: when(a.created_at) }, when(a.created_at).split(' ')[1]?.slice(0, 5) || ''));
  };
  shell('Activity', 'Everything done in the admin panel, newest first', null,
    h('div', { class: 'stack' }, stats, tabs,
      groups.length
        ? h('div', { class: 'act-days' }, groups.map((g) => h('section', { class: 'act-day' }, h('h3', {}, dayLabel(g.d), h('span', {}, `${g.items.length} ${g.items.length === 1 ? 'change' : 'changes'}`)), h('ol', { class: 'act-list' }, g.items.map(item)))))
        : h('div', { class: 'card empty' }, kind ? 'Nothing of this kind yet.' : 'Nothing yet. Changes you make in the admin panel show up here.')));
}

// ---------- settings ----------
const SETTINGS_TABS = [
  ['business', 'Business', 'briefcase', 'Your name and contact details, used on invoices and emails.'],
  ['invoices', 'Invoices & payments', 'file', 'What clients see on invoices: how to pay, GSTIN and the default due date.'],
  ['website', 'Website', 'globe', 'Change the live website without a redeploy. Changes appear within about a minute.'],
  ['email', 'Email', 'mail', 'Where enquiry alerts go and which emails are sent automatically.'],
  ['security', 'Security', 'lock', 'Your password and the devices that are logged in.'],
];

// One labelled input bound to a settings key.
function field(s, key, label, { type = 'text', hint, placeholder, max, prefix, rows, options = [] } = {}) {
  const attrs = { name: key, value: s[key] ?? '', placeholder: placeholder || '', ...(max ? { maxlength: max } : {}) };
  let input;
  if (type === 'bool') {
    input = h('input', { type: 'checkbox', name: key, role: 'switch', ...(s[key] === '1' ? { checked: true } : {}) });
    return h('label', { class: 'switch-row' }, h('span', { class: 'switch-text' }, h('b', {}, label), hint ? h('small', { class: 'sub' }, hint) : null), input);
  }
  if (type === 'choice') {
    // Radio cards: options = [[value, title, description], …]
    return h('fieldset', { class: 'choice' }, h('legend', {}, label),
      h('div', { class: 'choice-row' }, options.map(([v, t, d]) => h('label', { class: `choice-card choice-${v}` },
        h('input', { type: 'radio', name: key, value: v, ...(String(s[key] ?? '') === v ? { checked: true } : {}) }),
        h('span', { class: 'choice-swatch', 'aria-hidden': 'true' }), h('b', {}, t), d ? h('small', {}, d) : null))));
  }
  if (rows) { input = h('textarea', { name: key, rows, maxlength: max || 300, placeholder: placeholder || '' }); input.value = s[key] ?? ''; }
  else input = h('input', { type: type === 'int' ? 'text' : type, inputmode: type === 'int' ? 'numeric' : undefined, ...attrs });
  return h('label', {}, label, prefix ? h('span', { class: 'affix' }, h('span', {}, prefix), input) : input, hint ? h('small', { class: 'sub' }, hint) : null);
}

function settingsForm(s, title, kids, after) {
  const err = errorBox();
  const save = h('button', { class: 'btn', type: 'submit' }, 'Save changes');
  const saved = h('span', { class: 'sub small', role: 'status' });
  const form = h('form', { class: 'card stack', novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); err.textContent = ''; saved.textContent = '';
    const body = {};
    for (const el of form.elements) {
      if (!el.name || (el.type === 'radio' && !el.checked)) continue;
      body[el.name] = el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value;
    }
    await busy(save, async () => {
      try { const r = await api('settings', { method: 'PUT', body }); Object.assign(s, r.settings); saved.textContent = 'Saved ✓'; toast('Settings saved'); after?.(); }
      catch (x) { err.textContent = x.message; throw x; }
    }).catch(() => {});
  } }, typeof title === 'string' ? h('h2', {}, title) : title, err, ...kids, h('div', { class: 'tools set-actions' }, save, saved));
  return form;
}

function passwordCard() {
  const err = errorBox();
  const user = h('input', { type: 'email', autocomplete: 'username', value: me.email, readonly: true, class: 'sr-only', tabindex: -1, 'aria-hidden': 'true' });
  const mk = (ac) => h('input', { type: 'password', autocomplete: ac, required: true, maxlength: 200 });
  const cur = mk('current-password'), next = mk('new-password'), again = mk('new-password');
  const eye = (inp) => {
    const b = h('button', { type: 'button', class: 'icon-btn eye', 'aria-label': 'Show password', 'aria-pressed': 'false' }, icon('eye'));
    b.addEventListener('click', () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.setAttribute('aria-pressed', String(show)); b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); });
    return h('span', { class: 'pw-wrap' }, inp, b);
  };
  const rules = [
    ['12 characters or more', (v) => v.length >= 12],
    ['Letters and at least one number', (v) => /[a-z]/i.test(v) && /\d/.test(v)],
    ['Different from the current password', (v) => v && v !== cur.value],
    ['Both new passwords match', (v) => v && v === again.value],
  ];
  const list = h('ul', { class: 'pw-rules' }, rules.map(([t]) => h('li', {}, icon('check', 'ico ico--sm'), t)));
  const meter = h('div', { class: 'pw-meter', 'aria-hidden': 'true' }, h('span', {}));
  const btn = h('button', { class: 'btn', type: 'submit', disabled: true }, 'Change password');
  const check = () => {
    const v = next.value;
    let ok = 0;
    rules.forEach(([, f], i) => { const pass = f(v); list.children[i].classList.toggle('ok', pass); if (pass) ok++; });
    const strength = Math.min(4, (v.length >= 12) + (v.length >= 16) + (/[A-Z]/.test(v) && /[a-z]/.test(v)) + /[^A-Za-z0-9]/.test(v));
    meter.dataset.level = v ? String(strength) : '0';
    btn.disabled = ok < rules.length || !cur.value;
  };
  [cur, next, again].forEach((i) => i.addEventListener('input', check));
  const form = h('form', { class: 'card stack', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    await busy(btn, async () => {
      try {
        const r = await api('password', { method: 'POST', body: { current: cur.value, next: next.value } });
        cur.value = next.value = again.value = ''; check();
        toast(r.loggedOut ? `Password changed. ${r.loggedOut} other device(s) were logged out.` : 'Password changed.');
        cache.delete('sessions');
      } catch (x) { err.textContent = x.message; throw x; }
    }).catch(() => {});
    check();
  } },
  h('h2', {}, 'Change password'), err, user,
  h('label', {}, 'Current password', eye(cur)),
  h('label', {}, 'New password', eye(next), meter),
  h('label', {}, 'Type the new password again', eye(again)),
  list, h('div', {}, btn));
  return form;
}

async function sessionsCard() {
  const card = h('section', { class: 'card stack' }, h('h2', {}, 'Logged-in devices'), h('p', { class: 'sub' }, 'Loading…'));
  const fill = async () => {
    const { sessions } = await api('sessions', { fresh: true });
    const out = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Log out all other devices');
    out.addEventListener('click', () => busy(out, async () => { const r = await api('sessions/logout-others', { method: 'POST' }); toast(`${r.loggedOut} device(s) logged out`); fill(); }));
    card.replaceChildren(h('h2', {}, 'Logged-in devices'),
      h('ul', { class: 'device-list' }, sessions.map((x) => h('li', {}, h('div', {}, h('b', {}, x.device), x.current ? h('span', { class: 'badge b-won' }, 'This device') : null), h('small', { class: 'sub' }, `Signed in ${when(x.created_at)} · last active ${ago(x.last_seen_at)}`)))),
      sessions.length > 1 ? h('div', {}, out) : h('p', { class: 'sub small' }, 'Only this device is logged in.'),
      h('p', { class: 'sub small' }, 'You are logged out after 15 minutes without activity, and after 12 hours in any case. Changing your password logs out every other device.'));
  };
  fill().catch((x) => card.replaceChildren(h('h2', {}, 'Logged-in devices'), h('p', { class: 'err' }, x.message)));
  return card;
}

async function settingsPage(tab = 'business') {
  if (!SETTINGS_TABS.some(([k]) => k === tab)) tab = 'business';
  const { settings: s, mail } = await api('settings');
  const [, tabLabel, , tabIntro] = SETTINGS_TABS.find(([k]) => k === tab);
  const nav = h('nav', { class: 'set-nav', 'aria-label': 'Settings sections' },
    SETTINGS_TABS.map(([k, label, ic]) => h('a', { href: `#/settings/${k}`, ...(k === tab ? { 'aria-current': 'page' } : {}) }, icon(ic), label)));
  let body;
  if (tab === 'business') {
    body = [settingsForm(s, 'Business details', [
      h('div', { class: 'grid grid-2' }, field(s, 'business_name', 'Business name', { max: 80 }), field(s, 'tagline', 'Tagline', { max: 80, placeholder: 'Websites for businesses' })),
      h('div', { class: 'grid grid-2' }, field(s, 'contact_email', 'Contact email', { type: 'email', hint: 'Shown on the website, invoices and as the reply address.' }), field(s, 'phone', 'Phone', { type: 'tel', placeholder: '98765 43210' })),
      field(s, 'whatsapp', 'WhatsApp number', { type: 'tel', placeholder: '919876543210', hint: 'With country code. Fill it in to show “Message me on WhatsApp” on the website; leave empty to hide it.' }),
      field(s, 'address', 'Address', { rows: 2, max: 200, placeholder: 'Shop 4, Main Road, Jodhpur, Rajasthan 342001' }),
    ])];
  } else if (tab === 'invoices') {
    body = [settingsForm(s, 'Invoices & payments', [
      h('div', { class: 'grid grid-2' }, field(s, 'upi_id', 'UPI ID', { placeholder: 'name@okhdfc', hint: 'Printed on invoices and invoice emails.' }), field(s, 'gstin', 'GSTIN', { placeholder: '08ABCDE1234F1Z5', hint: 'Only if you are registered under GST.' })),
      field(s, 'bank_details', 'Bank details', { rows: 2, max: 200, placeholder: 'HDFC Bank · A/c 1234567890 · IFSC HDFC0001234' }),
      h('div', { class: 'grid grid-2' }, field(s, 'due_days', 'Default due date', { type: 'int', hint: 'Days after the invoice date (new invoices).' }), h('div')),
      field(s, 'invoice_note', 'Note at the bottom of invoices', { rows: 2, max: 300 }),
    ])];
  } else if (tab === 'website') {
    const price = (k, l) => field(s, k, l, { type: 'int', prefix: '₹' });
    body = [
      (() => {
        const on = s.maintenance_on === '1';
        const head = h('div', { class: 'set-head' }, h('span', { class: `set-ico ${on ? 'set-ico--warn' : ''}` }, icon('lock')),
          h('div', {}, h('h2', {}, 'Maintenance mode'), h('p', { class: 'sub' }, on ? 'ON — visitors see the “back soon” page. You still see the website while logged in.' : 'Off — the website is open to everyone.')),
          h('span', { class: `pill ${on ? 'pill--warn' : 'pill--ok'}` }, on ? 'Website closed' : 'Website live'));
        const form = settingsForm(s, head, [
          field(s, 'maintenance_on', 'Close the website for maintenance', { type: 'bool', hint: 'Every page shows a “back soon” page with your WhatsApp and email. Search engines are told it is temporary, so rankings are kept.' }),
          field(s, 'maintenance_title', 'Heading', { max: 80 }),
          field(s, 'maintenance_message', 'Message', { rows: 2, max: 300 }),
          field(s, 'maintenance_until', 'Back by (optional)', { max: 60, placeholder: 'Back by 6 pm today' }),
          h('p', { class: 'sub small' }, h('a', { href: '/', target: '_blank', rel: 'noopener' }, 'Open the website'), ' — you see the real site with a striped reminder bar. Open it in a private window to see what visitors see.'),
        ], () => settingsPage('website'));
        form.classList.add(on ? 'set-card--warn' : 'set-card');
        return form;
      })(),
      (() => {
        // Live preview of the banner, updated as you type.
        const prev = h('div', { class: 'bn-prev', 'aria-hidden': 'true' });
        const form = settingsForm(s, h('div', { class: 'set-head' }, h('span', { class: 'set-ico' }, icon('send')), h('div', {}, h('h2', {}, 'Announcement banner'), h('p', { class: 'sub' }, 'A bar at the very top of the website — for offers, holidays or news. Visitors can close it.'))), [
          field(s, 'banner_on', 'Show the banner', { type: 'bool' }),
          field(s, 'banner_text', 'Banner text', { max: 140, placeholder: 'Diwali offer: 10% off every website booked this month' }),
          h('div', { class: 'grid grid-2' },
            field(s, 'banner_link', 'Button link (optional)', { placeholder: '/#contact', hint: 'A page on this site starting with /, or a full https:// address.' }),
            field(s, 'banner_cta', 'Button text', { max: 30, placeholder: 'Find out more' })),
          field(s, 'banner_style', 'Look', { type: 'choice', options: [['offer', 'Offer', 'Warm gradient, stands out'], ['dark', 'Dark', 'Calm, for news'], ['soft', 'Soft', 'Light, low-key']] }),
          h('div', {}, h('p', { class: 'field-label' }, 'Preview'), prev),
        ]);
        const paint = () => {
          const v = (n) => form.elements[n];
          const style = [...form.querySelectorAll('input[name="banner_style"]')].find((r) => r.checked)?.value || 'offer';
          prev.className = `bn-prev bn--${style}${v('banner_on').checked ? '' : ' is-off'}`;
          prev.replaceChildren(h('span', { class: 'bn-dot' }), h('span', {}, v('banner_text').value || 'Your announcement text'),
            v('banner_link').value ? h('span', { class: 'bn-cta' }, (v('banner_cta').value || 'Find out more') + ' ›') : null);
        };
        form.addEventListener('input', paint); form.addEventListener('change', paint); paint();
        return form;
      })(),
      settingsForm(s, 'Availability', [
        field(s, 'accepting_work', 'Taking new projects', { type: 'bool', hint: 'Turn off when you are fully booked. The enquiry form stays open and shows the message below.' }),
        field(s, 'busy_message', 'Message when fully booked', { rows: 2, max: 200 }),
        field(s, 'reply_time', 'Reply time shown next to the form', { max: 60 }),
      ]),
      settingsForm(s, 'Prices on the website', [
        h('p', { class: 'sub' }, 'Whole rupees. These update the prices table, the plan cards and the enquiry form.'),
        h('div', { class: 'price-grid' },
          h('span'), h('b', {}, 'One-time build'), h('b', {}, 'Managed / month'),
          h('b', {}, 'Starter'), price('price_starter_build', 'Starter build'), price('price_starter_managed', 'Starter managed'),
          h('b', {}, 'Business'), price('price_business_build', 'Business build'), price('price_business_managed', 'Business managed'),
          h('b', {}, 'Advanced'), price('price_advanced_build', 'Advanced build'), price('price_advanced_managed', 'Advanced managed')),
        h('div', { class: 'grid grid-2' }, price('price_starter_setup', 'Managed setup fee — Starter'), price('price_business_setup', 'Managed setup fee — Business')),
      ]),
      h('p', { class: 'sub small' }, h('a', { href: '/', target: '_blank', rel: 'noopener' }, 'Open the website'), ' to check your changes (allow about a minute).'),
    ];
  } else if (tab === 'email') {
    const testBtn = h('button', { class: 'btn btn--ghost', type: 'button' }, icon('mail'), 'Send test email');
    const testOut = h('p', { class: 'sub small', role: 'status' });
    testBtn.addEventListener('click', () => busy(testBtn, async () => {
      testOut.textContent = '';
      try { const r = await api('test-email', { method: 'POST' }); testOut.className = 'ok small'; testOut.textContent = `Sent to ${r.to}. Check the inbox (and spam folder).`; } catch (x) { testOut.className = 'mail-err'; testOut.textContent = x.message; }
    }));
    body = [
      settingsForm(s, 'Email', [
        field(s, 'alert_email', 'Send enquiry alerts to', { type: 'email', placeholder: s.contact_email, hint: 'Leave empty to use the contact email.' }),
        field(s, 'send_ack', 'Send a confirmation to people who enquire', { type: 'bool', hint: 'Only when they gave an email address. You get a copy.' }),
        field(s, 'invoice_cc_me', 'Send me a copy of every invoice email', { type: 'bool' }),
      ]),
      h('section', { class: 'card stack' }, h('h2', {}, 'Check email delivery'),
        h('p', { class: 'sub' }, mail ? 'Sends a test email to your alert address to check that ZeptoMail works.' : 'Email is not set up: add ZEPTOMAIL_TOKEN and MAIL_FROM in Cloudflare → Settings → Variables, then redeploy.'),
        h('div', {}, testBtn), testOut),
    ];
  } else {
    body = [passwordCard(), await sessionsCard()];
  }
  shell('Settings', tabIntro, null, h('div', { class: 'settings' }, nav, h('div', { class: 'stack set-body', 'aria-label': tabLabel }, ...body)));
}

// ---------- router ----------
async function route(quiet = false) {
  stopLive();
  document.querySelectorAll('.menu-pop').forEach((m) => m.remove());
  if (quiet !== true) { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); closeSide(); }
  const [path, query] = location.hash.slice(1).split('?');
  const params = new URLSearchParams(query || '');
  const parts = (path || '/').split('/').filter(Boolean);
  keepScroll = quiet === true;
  // Show a placeholder only if the page isn't ready almost instantly.
  const sk = quiet === true || !me ? null : setTimeout(skeleton, 90);
  try {
    if (parts[0] === 'login') return loginPage();
    if (parts[0] === 'forgot') return forgotPage();
    if (parts[0] === 'reset') return resetPage();
    if (!me) {
      // Fresh tab: ask "who am I?" and start loading the page's data at the same time.
      const pre = PREFETCH['#/' + (parts[0] || '')];
      if (pre && !query && parts.length < 2) load(pre).catch(() => {});
      rememberMe(await api('me'));
    }
    if (!parts.length) await dashboardPage();
    else if (parts[0] === 'leads') await (parts[1] ? leadPage(parts[1]) : leadsPage(params));
    else if (parts[0] === 'clients') await (parts[1] ? clientPage(parts[1]) : clientsPage(params));
    else if (parts[0] === 'invoices') await (parts[1] ? invoicePage(parts[1], params) : invoicesPage(params));
    else if (parts[0] === 'activity') await activityPage(params);
    else if (parts[0] === 'analytics') await analyticsPage(params);
    else if (parts[0] === 'settings') await settingsPage(parts[1]);
    else location.hash = '#/';
  } catch (x) {
    if (!me) return loginPage();
    if (/log in/i.test(x.message)) return;
    shell('Something went wrong', null, null, h('div', { class: 'err' }, x.message));
  } finally {
    clearTimeout(sk);
    keepScroll = false;
    if (me && !warmed) { warmed = true; warm(); }
  }
}
let warmed = false;
window.addEventListener('hashchange', () => route());
route();
// Keeps the admin page itself on this device so it opens without waiting for the network (data is never stored).
// The page's CSP enforces Trusted Types: the only script URL this app may ever create is its own service worker.
const TT = window.trustedTypes?.createPolicy('sb', { createScriptURL: (u) => { if (u !== '/admin/sw.js') throw new TypeError('blocked'); return u; } });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register(TT ? TT.createScriptURL('/admin/sw.js') : '/admin/sw.js', { scope: '/admin/' }).catch(() => {});
