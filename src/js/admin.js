import { areaChart, barChart, barList, splitBar, funnel, heatmap, columns } from './charts.js';
import { SITE } from '../site.mjs';

// Admin panel. Plain DOM, hash routing. All data is set with textContent — never innerHTML — so stored text can't inject markup.

const app = document.getElementById('app');
const NEED = { new: 'New website', redo: 'Redo website', shop: 'Orders / bookings / payments', care: 'Website care', system: 'Software / automation', unsure: 'Not sure' };
const PLAN = { build: 'One-time', managed: 'Managed', 'not-sure': 'Not sure' };
const LEAD_STATUS = ['new', 'contacted', 'quoted', 'won', 'lost'];
const STAGES = ['onboarding', 'design', 'build', 'live', 'paused', 'cancelled'];
const MAIL = { pending: 'Sending…', skipped: 'Not sent', 'alert-sent': 'Sent to you', 'both-sent': 'Sent to customer (you in CC)', failed: 'Failed' };
let me = null;
try { const m = JSON.parse(sessionStorage.getItem('sb_me') || 'null'); if (m?.email) me = m; } catch { /* no cache */ }
const rememberMe = (m) => { me = m; try { m ? sessionStorage.setItem('sb_me', JSON.stringify({ email: m.email })) : sessionStorage.removeItem('sb_me'); } catch { /* ignore */ } };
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
    if (res.status === 401 && !PUBLIC.includes(path)) { rememberMe(null); cache.clear(); location.hash = '#/login'; throw new Error('Please log in.'); }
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
  if (method !== 'GET') { const out = await request(path, method, body); cache.clear(); setTimeout(warm, 300); return out; }
  const hit = cache.get(path);
  if (!fresh && hit && Date.now() - hit.t < 600000) {
    if (Date.now() - hit.t > 15000) revalidate(path, hit);
    return hit.v;
  }
  return load(path);
}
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
async function busy(btn, fn) {
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Working…';
  try { await fn(); } catch (x) { toast(x.message, true); } finally { if (btn.isConnected) { btn.disabled = false; btn.textContent = label; } }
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
const navLabel = (href) => NAV.flatMap(([, items]) => items).find(([h]) => h === href)?.[1];
let keepScroll = false;

function shell(title, sub, actions, ...content) {
  const current = currentNav();
  const section = navLabel(current);
  const side = h('aside', { class: 'side', id: 'side' },
    h('a', { class: 'brand', href: '#/' }, h('span', { class: 'mark', 'aria-hidden': 'true' }, 'SB'), h('span', {}, 'Sunil Bishnoi', h('small', {}, 'Admin'))),
    h('nav', { class: 'menu', 'aria-label': 'Admin' },
      NAV.map(([group, items]) => h('div', { class: 'menu-group' }, h('p', { class: 'menu-label' }, group),
        items.map(([href, label, ic]) => h('a', { href, 'aria-current': href === current ? 'page' : null, onpointerenter: () => prefetch(href), onfocus: () => prefetch(href), onclick: closeSide },
          icon(ic), h('span', {}, label),
          href === '#/leads' && newCount ? h('span', { class: 'count', 'aria-label': `${newCount} new` }, newCount) : null))))),
    h('div', { class: 'who' },
      h('span', { class: 'avatar avatar--sm', 'aria-hidden': 'true' }, (me?.email || '?')[0].toUpperCase()),
      h('span', { class: 'who-mail' }, me?.email || ''),
      h('button', { class: 'icon-btn', type: 'button', onclick: logout, 'aria-label': 'Log out', title: 'Log out' }, icon('logout'))));
  app.replaceChildren(
    h('div', { class: 'shell' },
      side,
      h('div', { class: 'scrim', onclick: closeSide }),
      h('div', { class: 'frame' },
        h('header', { class: 'topbar' },
          h('button', { class: 'icon-btn menu-btn', type: 'button', 'aria-label': 'Open menu', 'aria-controls': 'side', onclick: openSide }, icon('menu')),
          h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' },
            section && section !== title ? [h('a', { href: current }, section), h('span', { 'aria-hidden': 'true' }, '/')] : null,
            h('span', { 'aria-current': 'page' }, title)),
          h('button', { class: 'searchbox', type: 'button', onclick: palette, 'aria-keyshortcuts': 'Control+K' }, icon('search'), h('span', {}, 'Search or jump to…'), h('kbd', {}, 'Ctrl K')),
          newMenu()),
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

// "+ New" menu in the top bar.
function newMenu() {
  return menuButton(h('span', { class: 'btn btn--sm new-btn' }, icon('plus'), 'New'), [
    ['New client', 'users', () => (location.hash = '#/clients/new')],
    ['New invoice', 'file', () => invoiceDialog(null, () => route())],
  ], 'Create new');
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
async function logout() { try { await api('logout', { method: 'POST' }); } catch { /* ignore */ } rememberMe(null); cache.clear(); location.hash = '#/login'; }

// ---------- public pages: login / forgot / reset ----------
function authCard(title, intro, ...kids) {
  app.replaceChildren(h('div', { class: 'auth' },
    h('div', { class: 'auth-card' }, h('p', { class: 'auth-brand' }, 'Sunil Bishnoi'), h('h1', {}, title), intro ? h('p', { class: 'sub' }, intro) : null, ...kids),
    h('p', { class: 'auth-foot' }, h('a', { href: '/' }, '← Back to website'))));
  document.title = `${title} · Admin`;
}

function loginPage() {
  const err = errorBox();
  const email = h('input', { type: 'email', name: 'email', autocomplete: 'username', required: true });
  const password = h('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true });
  const btn = h('button', { class: 'btn btn--block', type: 'submit' }, 'Log in');
  authCard('Welcome back', 'Log in to manage enquiries, clients and invoices.',
    h('form', {
      class: 'stack',
      onsubmit: async (e) => {
        e.preventDefault();
        err.textContent = '';
        btn.disabled = true;
        try {
          await api('login', { method: 'POST', body: { email: email.value, password: password.value } });
          rememberMe(await api('me'));
          warm();
          location.hash = '#/';
        } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
      },
    }, err, h('label', {}, 'Email', email),
      h('label', {}, h('span', { class: 'row' }, 'Password', h('a', { href: '#/forgot', class: 'small' }, 'Forgot password?')), password), btn));
  email.focus();
}

function forgotPage() {
  const err = errorBox();
  const email = h('input', { type: 'email', autocomplete: 'username', required: true });
  const btn = h('button', { class: 'btn btn--block', type: 'submit' }, 'Send reset link');
  const form = h('form', {
    class: 'stack',
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      btn.disabled = true;
      try {
        await api('forgot', { method: 'POST', body: { email: email.value } });
        form.replaceWith(h('div', { class: 'notice' }, h('b', {}, 'Check your inbox. '), `If ${email.value} is the admin email, a reset link is on its way. It works once and expires in 30 minutes.`));
      } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
    },
  }, err, h('label', {}, 'Admin email', email), btn, h('a', { href: '#/login', class: 'small center' }, 'Back to login'));
  authCard('Reset your password', 'Enter your admin email and you’ll get a link to choose a new password.', form);
  email.focus();
}

function resetPage(token) {
  const err = errorBox();
  const pw = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: 12 });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: 12 });
  const btn = h('button', { class: 'btn btn--block', type: 'submit' }, 'Save new password');
  authCard('Choose a new password', 'At least 12 characters, with letters and a number.',
    h('form', {
      class: 'stack',
      onsubmit: async (e) => {
        e.preventDefault();
        err.textContent = '';
        if (pw.value !== pw2.value) { err.textContent = 'The two passwords don’t match.'; return; }
        btn.disabled = true;
        try {
          await api('reset', { method: 'POST', body: { token, password: pw.value } });
          history.replaceState(null, '', '#/login');
          loginPage();
          toast('Password changed. Log in with your new password.');
        } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
      },
    }, err, h('label', {}, 'New password', pw), h('label', {}, 'Type it again', pw2), btn));
  pw.focus();
}

// ---------- shared bits for dashboards ----------
const num = (n) => Number(n || 0).toLocaleString('en-IN');
const COUNTRY = new Intl.DisplayNames(['en'], { type: 'region' });
const countryName = (c) => { try { return c && c !== '??' ? COUNTRY.of(c) : 'Unknown'; } catch { return c; } };
const PAGE = { '/': 'Home page', '/privacy/': 'Privacy policy' };
const pageName = (p) => PAGE[p] || p;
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
async function dashboardPage() {
  const d = await api('dashboard');
  if (d.email && !me) rememberMe({ email: d.email });
  newCount = d.leads.new || 0;
  const t = d.traffic;
  const visitors30 = t.series.reduce((a, r) => a + r.visitors, 0);
  const leads30 = t.series.reduce((a, r) => a + r.leads, 0);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(new Date()));
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  shell(greet, new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }), [h('a', { class: 'btn btn--ghost', href: '#/analytics' }, 'Full analytics')],
    !d.mail ? h('div', { class: 'alert' }, h('b', {}, 'Emails are off. '), 'Add ZEPTOMAIL_TOKEN and MAIL_FROM in Cloudflare → sunilbishnoi → Settings → Variables, then redeploy. ', h('a', { href: '#/settings' }, 'Test email')) : null,
    h('div', { class: 'kpis' },
      kpi('On the site now', num(t.live), t.live ? 'Updated just now' : 'Nobody right now', { liveDot: t.live > 0, href: '#/analytics' }),
      kpi('Visitors today', num(t.today.visitors), `${num(t.today.views)} page views`, { href: '#/analytics?days=7' }),
      kpi('New enquiries', num(d.leads.new), `${num(d.leads.open)} in progress`, { tone: d.leads.new ? 'hot' : null, href: '#/leads?status=new' }),
      kpi('Monthly income', rupees(d.clients.mrr_paise), `${num(d.clients.live)} live · ${num(d.clients.in_progress)} in progress`, { href: '#/clients' }),
      kpi('Unpaid', rupees(d.money.unpaid_paise), d.overdue.n ? `${d.overdue.n} overdue · ${rupees(d.overdue.paise)}` : `${rupees(d.money.paid_month_paise)} received this month`, { tone: d.overdue.n ? 'warn' : null, href: d.overdue.n ? '#/invoices?status=overdue' : '#/invoices' })),
    h('div', { class: 'grid-dash' },
      h('section', { class: 'card span-2' },
        cardHead('Visitors · last 30 days', h('span', { class: 'sub small' }, `${num(visitors30)} visitors · ${num(leads30)} enquiries · ${visitors30 ? ((leads30 / visitors30) * 100).toFixed(1) : '0'}% became enquiries`)),
        areaChart(t.series, 'visitors', 'Visitors'),
        h('h3', { class: 'mini' }, 'Enquiries per day'),
        barChart(t.series, 'leads', 'Enquiries')),
      h('section', { class: 'card' }, cardHead('Most viewed pages', h('a', { href: '#/analytics', class: 'small' }, 'More')),
        barList(t.pages.map((p) => ({ k: p.path, views: p.views, visitors: p.views })), { label: pageName, value: 'views', empty: 'Visits will show here once people open the website.' })),
      h('section', { class: 'card' },
        cardHead('Latest enquiries', h('a', { href: '#/leads', class: 'small' }, 'See all')),
        d.recent.length
          ? h('ul', { class: 'list' }, d.recent.map((l) => h('li', {}, h('a', { href: `#/leads/${l.id}` },
            h('span', { class: 'avatar', 'aria-hidden': 'true' }, l.name[0].toUpperCase()),
            h('span', { class: 'grow' }, h('b', {}, l.name), h('small', {}, `${NEED[l.need]} · ${ago(l.created_at)}`)),
            badge(l.status)))))
          : h('p', { class: 'empty' }, 'No enquiries yet. They’ll appear here the moment someone fills the form.')),
      h('section', { class: 'card' },
        cardHead('Waiting for payment', h('a', { href: '#/invoices?status=sent', class: 'small' }, 'All')),
        d.due.length
          ? h('ul', { class: 'list' }, d.due.map((i) => h('li', {}, h('a', { href: `#/clients/${i.client_id}` },
            h('span', { class: 'grow' }, h('b', {}, i.client_name), h('small', {}, `${i.number} · due ${when(i.due_date)}`)),
            h('b', { class: i.due_date < today() ? 'neg' : '' }, rupees(i.amount_paise))))))
          : h('p', { class: 'empty' }, 'Nothing unpaid.'))));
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
async function leadsPage(params) {
  const status = params.get('status') || '';
  const q = params.get('q') || '';
  const qs = new URLSearchParams({ ...(status && { status }), ...(q && { q }) });
  const { leads, counts } = await api('leads?' + qs);
  newCount = counts.new || 0;
  const search = h('input', { class: 'search', type: 'search', placeholder: 'Search name, phone, city…', value: q, 'aria-label': 'Search enquiries' });
  const go = () => (location.hash = `#/leads?${new URLSearchParams({ ...(status && { status }), ...(search.value && { q: search.value }) })}`);
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  shell('Enquiries', `${total} total · ${counts.new || 0} new`, [search, h('a', { class: 'btn btn--ghost', href: '/api/admin/leads.csv' }, 'Export CSV')],
    h('div', { class: 'stack' },
      filterBar('status', LEAD_STATUS.map((s) => [s, cap(s)]), status, '#/leads', counts),
      leads.length
        ? table(['Name', 'Phone', 'Needs', 'Option', 'Status', 'Email', 'Received'], leads.map((l) => ({
          href: `#/leads/${l.id}`,
          cells: [h('span', { class: 'cell-main' }, h('b', {}, l.name), h('small', {}, [l.business, l.city].filter(Boolean).join(' · ') || l.ref)), l.phone, NEED[l.need], PLAN[l.plan], badge(l.status), badge(l.mail_status, MAIL[l.mail_status]), ago(l.created_at)],
        })))
        : h('div', { class: 'card empty' }, q || status ? 'No enquiries match.' : 'No enquiries yet.')));
}

async function leadPage(id) {
  const { lead: l, notes } = await api(`leads/${id}`);
  const digits = l.phone.replace(/\D/g, '').replace(/^0+/, '');
  const wa = 'https://wa.me/' + (digits.length === 10 ? '91' + digits : digits) + '?text=' + encodeURIComponent(`Hi ${l.name.split(' ')[0]}, this is Sunil — thanks for your website enquiry.`);
  const setStatus = async (s) => { try { await api(`leads/${id}`, { method: 'PATCH', body: { status: s } }); toast(`Marked as ${s}`); leadPage(id); } catch (x) { toast(x.message, true); } };
  const note = h('textarea', { maxlength: 2000, placeholder: 'Call notes, quote sent, next step…', 'aria-label': 'New note' });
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
          dl([['Phone', l.phone], ['Email', l.email], ['Business', l.business], ['City', l.city], ['Needs', NEED[l.need]], ['Option', PLAN[l.plan]], ['Message', l.message], ['Country', l.country]])),
        h('section', { class: 'card' }, h('h2', {}, 'Notes'),
          h('form', { class: 'stack', onsubmit: async (e) => { e.preventDefault(); if (!note.value.trim()) return; try { await api(`leads/${id}/notes`, { method: 'POST', body: { body: note.value } }); toast('Note added'); leadPage(id); } catch (x) { toast(x.message, true); } } },
            note, h('div', {}, h('button', { class: 'btn btn--sm', type: 'submit' }, 'Add note'))),
          notes.length ? h('ul', { class: 'notes' }, notes.map((n) => h('li', {}, h('small', {}, `${when(n.created_at)} · ${n.author || 'admin'}`), n.body))) : h('p', { class: 'empty small' }, 'No notes yet.'))),
      h('div', { class: 'stack' },
        h('section', { class: 'card' }, h('h2', {}, 'Status'),
          h('div', { class: 'pipeline', role: 'group', 'aria-label': 'Status' }, LEAD_STATUS.map((s) => h('button', { type: 'button', class: `p-${s}`, 'aria-pressed': String(l.status === s), onclick: () => setStatus(s) }, cap(s))))),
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
  const { clients } = await api('clients');
  const list = stage ? clients.filter((c) => c.stage === stage) : clients;
  const counts = {};
  clients.forEach((c) => { counts[c.stage] = (counts[c.stage] || 0) + 1; });
  shell('Clients', `${clients.length} total`, [h('a', { class: 'btn', href: '#/clients/new' }, icon('plus'), 'Add client')],
    h('div', { class: 'stack' },
      filterBar('stage', STAGES.map((s) => [s, cap(s)]), stage, '#/clients', counts),
      list.length
        ? table(['Client', 'Plan', 'Stage', 'Domain', 'Monthly', 'Unpaid', ''], list.map((c) => ({ href: `#/clients/${c.id}`, cells: [h('span', { class: 'cell-person' }, h('span', { class: 'avatar avatar--sm', 'aria-hidden': 'true' }, c.name[0].toUpperCase()), h('span', { class: 'cell-main' }, h('b', {}, c.name), h('small', {}, [c.business, c.city].filter(Boolean).join(' · ')))), PLAN[c.plan], badge(c.stage), c.domain, c.plan === 'managed' ? rupees(c.monthly_fee_paise) : '—', c.due_paise ? h('b', { class: 'neg' }, rupees(c.due_paise)) : '—',
          menuButton(icon('more'), [['Open', 'arrow', () => (location.hash = `#/clients/${c.id}`)], ['New invoice', 'file', () => invoiceDialog(c.id, () => route())], ['Delete client', 'trash', () => deleteClient(c), { danger: true }]], `Actions for ${c.name}`)] })), [4, 5])
        : h('div', { class: 'card empty' }, 'No clients yet. Convert an enquiry or add one.')));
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
    h('label', {}, 'Notes', h('textarea', { name: 'notes', maxlength: 4000 }, c.notes || '')),
    h('div', { class: 'form-actions' }, save));

  const due = data.invoices.filter((i) => i.status === 'sent').reduce((a, i) => a + i.amount_paise, 0);
  shell(isNew ? 'New client' : c.name, isNew ? null : [c.business, PLAN[c.plan], due ? `${rupees(due)} unpaid` : null].filter(Boolean).join(' · '),
    isNew ? null : [h('button', { class: 'btn', onclick: () => invoiceDialog(c.id, () => clientPage(id)) }, icon('plus'), 'New invoice'),
      menuButton(h('span', { class: 'btn btn--ghost btn--icon' }, icon('more')), [['Delete client', 'trash', () => deleteClient({ ...c, invoice_count: data.invoices.length }), { danger: true }]], 'More actions')],
    h('div', { class: 'stack' }, form,
      isNew ? null : h('section', { class: 'stack' }, h('h2', { class: 'section-title' }, 'Invoices'), invoiceTable(data.invoices, () => clientPage(id), false)),
      isNew ? null : h('section', { class: 'card card--danger danger-zone' },
        h('div', {}, h('h2', {}, 'Delete this client'), h('p', { class: 'sub small' }, `Removes ${c.name} and ${data.invoices.length ? `their ${data.invoices.length} invoice(s)` : 'their details'} for good. Enquiries stay, unlinked.`)),
        h('button', { class: 'btn btn--danger btn--sm', type: 'button', onclick: () => deleteClient({ ...c, invoice_count: data.invoices.length }) }, icon('trash'), 'Delete client'))));
}

async function deleteClient(c) {
  const n = c.invoice_count || 0;
  const ok = await confirmDialog({
    title: `Delete ${c.name}?`,
    body: n ? `This also deletes their ${n} invoice(s), including paid ones, so they’ll disappear from your income totals. This can’t be undone. To keep the record, set the stage to “Cancelled” instead.` : 'Their details are removed for good. This can’t be undone.',
    action: 'Delete client', typeToConfirm: n ? c.name : null,
  });
  if (!ok) return;
  try { const r = await api(`clients/${c.id}`, { method: 'DELETE' }); toast(r.invoices ? `Client and ${r.invoices} invoice(s) deleted` : 'Client deleted'); if (location.hash === '#/clients') route(); else location.hash = '#/clients'; } catch (x) { toast(x.message, true); }
}

async function deleteInvoice(i, after) {
  const ok = await confirmDialog({
    title: `Delete invoice ${i.number}?`,
    body: i.status === 'paid' ? `This invoice is paid (${rupees(i.amount_paise)}). Deleting it removes the payment from your records. This can’t be undone.` : `${rupees(i.amount_paise)} · ${i.description}. This can’t be undone.`,
    action: 'Delete invoice',
  });
  if (!ok) return;
  try { await api(`invoices/${i.id}`, { method: 'DELETE' }); toast(`Invoice ${i.number} deleted`); after(); } catch (x) { toast(x.message, true); }
}

function invoiceTable(rows, reload, showClient = true) {
  if (!rows.length) return h('div', { class: 'card empty' }, 'No invoices.');
  const state = (i) => (i.status === 'sent' && i.due_date < today() ? 'overdue' : i.status);
  const headers = ['Number', ...(showClient ? ['Client'] : []), 'Description', 'Due', 'Status', 'Amount', ''];
  return table(headers,
    rows.map((i) => ({
      href: `#/invoices/${i.id}`,
      cells: [h('b', { class: 'mono' }, i.number), ...(showClient ? [h('a', { href: `#/clients/${i.client_id}`, onclick: (e) => e.stopPropagation() }, i.client_name)] : []), i.description, when(i.due_date), badge(state(i)), h('b', {}, rupees(i.amount_paise)),
        h('span', { class: 'row-actions' },
          i.status === 'sent' ? h('button', { class: 'btn btn--ghost btn--sm', onclick: (e) => { e.stopPropagation(); paidDialog(i, reload); } }, 'Mark paid') : i.status === 'paid' ? h('small', { class: 'sub' }, `Paid ${when(i.paid_on)}`) : null,
          menuButton(icon('more'), [
            ['View invoice', 'file', () => (location.hash = `#/invoices/${i.id}`)],
            ['Download PDF', 'download', () => (location.hash = `#/invoices/${i.id}?print=1`)],
            i.status !== 'cancelled' ? ['Email to client', 'send', async () => { try { const { invoice } = await api(`invoices/${i.id}`); emailInvoiceDialog(invoice, reload); } catch (x) { toast(x.message, true); } }] : null,
            i.status === 'sent' ? ['Mark as paid', 'check', () => paidDialog(i, reload)] : null,
            ['Delete invoice', 'trash', () => deleteInvoice(i, reload), { danger: true }],
          ], `Actions for ${i.number}`))],
    })),
    [showClient ? 5 : 4]);
}

function modal(title, body, onSave, saveLabel = 'Save') {
  const err = errorBox();
  const d = h('dialog', { 'aria-label': title });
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

async function invoiceDialog(clientId, reload) {
  let days = 7;
  try { days = Number((await api('settings')).settings.due_days) || 0; } catch { /* keep 7 */ }
  const due = new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
  let pick = null;
  if (!clientId) {
    let clients = [];
    try { clients = (await api('clients')).clients.filter((c) => c.stage !== 'cancelled'); } catch (x) { toast(x.message, true); return; }
    if (!clients.length) { toast('Add a client first, then create an invoice.', true); location.hash = '#/clients/new'; return; }
    pick = h('label', {}, 'Client', h('select', { name: 'client_id', required: true }, clients.map((c) => h('option', { value: c.id }, c.business ? `${c.name} — ${c.business}` : c.name))));
  }
  modal('New invoice', h('div', { class: 'stack' }, pick,
    h('label', {}, 'Description', h('input', { name: 'description', required: true, maxlength: 300, placeholder: 'Website build — 50% advance' })),
    h('div', { class: 'grid grid-2' },
      h('label', {}, 'Amount (₹)', h('input', { name: 'amount', required: true, inputmode: 'decimal' })),
      h('label', {}, 'Due date', h('input', { name: 'due_date', type: 'date', value: due, required: true })))),
  async (fd) => { const r = await api('invoices', { method: 'POST', body: { client_id: clientId, ...Object.fromEntries(fd) } }); toast('Invoice created'); if (clientId) reload(); else location.hash = `#/invoices/${r.id}`; });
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
  const { invoices } = await api('invoices' + (status ? `?status=${encodeURIComponent(status)}` : ''));
  const reload = () => invoicesPage(params);
  const monthly = h('button', { class: 'btn', type: 'button' }, 'Create this month’s invoices');
  monthly.addEventListener('click', () => busy(monthly, async () => { const r = await api('invoices/monthly', { method: 'POST' }); toast(r.created ? `${r.created} monthly invoice(s) created` : 'All managed clients are already invoiced this month'); reload(); }));
  const total = invoices.reduce((a, i) => a + i.amount_paise, 0);
  shell('Invoices', `${invoices.length} shown · ${rupees(total)}`, [h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => invoiceDialog(null, reload) }, icon('plus'), 'New invoice'), monthly],
    h('div', { class: 'stack' },
      filterBar('status', [['sent', 'Unpaid'], ['overdue', 'Overdue'], ['paid', 'Paid'], ['draft', 'Draft'], ['cancelled', 'Cancelled']], status, '#/invoices'),
      h('p', { class: 'sub small' }, 'Monthly invoices are made for managed clients in the Build or Live stage. For one-time work, open the client and click “New invoice”.'),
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
          h('h2', {}, 'Invoice'),
          h('p', { class: 'mono' }, i.number),
          h('span', { class: `inv-stamp inv-stamp--${state}` }, STAMP[state]))),
      h('div', { class: 'inv-meta' },
        h('div', {}, h('p', { class: 'inv-label' }, 'Billed to'),
          h('p', { class: 'inv-client' }, i.client_name),
          i.client_business ? h('p', {}, i.client_business) : null,
          i.client_city ? h('p', { class: 'inv-muted' }, i.client_city) : null,
          i.client_phone ? h('p', { class: 'inv-muted' }, i.client_phone) : null,
          i.client_email ? h('p', { class: 'inv-muted' }, i.client_email) : null),
        h('div', { class: 'inv-dates' }, rows([['Invoice date', when(i.issue_date)], ['Due date', when(i.due_date)], ['Period', i.period ? i.period.split('-').reverse().join('-') : null], ['Website', i.client_domain]]))),
      h('table', { class: 'inv-table' },
        h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Description'), h('th', { class: 'num' }, 'Amount'))),
        h('tbody', {}, h('tr', {}, h('td', {}, '1'), h('td', {}, i.description), h('td', { class: 'num' }, money(i.amount_paise))))),
      h('div', { class: 'inv-sum' },
        h('div', { class: 'inv-words' }, h('p', { class: 'inv-label' }, 'Amount in words'), h('p', {}, inWords(i.amount_paise))),
        h('div', { class: 'inv-totals' }, rows([['Subtotal', money(i.amount_paise)]]), h('div', { class: 'inv-kv inv-total' }, h('span', {}, i.status === 'paid' ? 'Total paid' : 'Total due'), h('b', {}, money(i.amount_paise))))),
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
async function activityPage() {
  const { activity } = await api('activity');
  shell('Activity', 'Every change made in the admin panel', null, activity.length
    ? table(['When', 'What', 'Item', 'Detail', 'Who'], activity.map((a) => ({
      href: /delete$/.test(a.action) ? null : a.entity === 'lead' && a.entity_id ? `#/leads/${a.entity_id}` : a.entity === 'client' && a.entity_id ? `#/clients/${a.entity_id}` : a.entity === 'invoice' && a.entity_id ? `#/invoices/${a.entity_id}` : null,
      cells: [when(a.created_at), ACTION[a.action] || a.action, a.entity ? `${cap(a.entity)} #${a.entity_id ?? ''}` : '', a.detail, a.email],
    })))
    : h('div', { class: 'card empty' }, 'Nothing yet.'));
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
function field(s, key, label, { type = 'text', hint, placeholder, max, prefix, rows } = {}) {
  const attrs = { name: key, value: s[key] ?? '', placeholder: placeholder || '', ...(max ? { maxlength: max } : {}) };
  let input;
  if (type === 'bool') {
    input = h('input', { type: 'checkbox', name: key, role: 'switch', ...(s[key] === '1' ? { checked: true } : {}) });
    return h('label', { class: 'switch-row' }, h('span', { class: 'switch-text' }, h('b', {}, label), hint ? h('small', { class: 'sub' }, hint) : null), input);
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
    for (const el of form.elements) if (el.name) body[el.name] = el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value;
    await busy(save, async () => {
      try { const r = await api('settings', { method: 'PUT', body }); Object.assign(s, r.settings); saved.textContent = 'Saved ✓'; toast('Settings saved'); after?.(); }
      catch (x) { err.textContent = x.message; throw x; }
    }).catch(() => {});
  } }, h('h2', {}, title), err, ...kids, h('div', { class: 'tools' }, save, saved));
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
      h('p', { class: 'sub small' }, 'Sessions end after 12 hours. Changing your password logs out every other device.'));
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
      settingsForm(s, 'Announcement banner', [
        h('p', { class: 'sub' }, 'A thin bar at the very top of the website — for offers, holidays or news.'),
        field(s, 'banner_on', 'Show the banner', { type: 'bool' }),
        field(s, 'banner_text', 'Banner text', { max: 140, placeholder: 'Diwali offer: 10% off every website booked this month' }),
        field(s, 'banner_link', 'Link (optional)', { placeholder: '/#contact', hint: 'A page on this site starting with /, or a full https:// address.' }),
      ]),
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
    if (parts[0] === 'reset') return resetPage(parts[1] || '');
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
    else if (parts[0] === 'activity') await activityPage();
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
