import { areaChart, barChart, barList, splitBar, funnel } from './charts.js';

// Admin panel. Plain DOM, hash routing. All data is set with textContent — never innerHTML — so stored text can't inject markup.

const app = document.getElementById('app');
const NEED = { new: 'New website', redo: 'Redo website', shop: 'Orders / bookings / payments', care: 'Website care', unsure: 'Not sure' };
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
// GET answers are kept for 30 s, so going back to a page is instant; any change (POST/PATCH/DELETE) clears them.
const PUBLIC = ['login', 'forgot', 'reset'];
const cache = new Map();
const inflight = new Map();
const progress = document.createElement('div');
progress.className = 'progress';
document.body.append(progress);
let loading = 0;
const setLoading = (d) => { loading = Math.max(0, loading + d); progress.classList.toggle('on', loading > 0); };

async function request(path, method, body) {
  setLoading(1);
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
  } finally { setLoading(-1); }
}
async function api(path, { method = 'GET', body, fresh = false } = {}) {
  if (method !== 'GET') { cache.clear(); return request(path, method, body); }
  const hit = cache.get(path);
  if (!fresh && hit && Date.now() - hit.t < 30000) return hit.v;
  if (inflight.has(path)) return inflight.get(path);
  const p = request(path, 'GET').then((v) => { cache.set(path, { t: Date.now(), v }); return v; }).finally(() => inflight.delete(path));
  inflight.set(path, p);
  return p;
}
// Load a page's data in the background when the mouse/finger reaches its link.
const PREFETCH = { '#/': 'dashboard', '#/analytics': 'analytics?days=30', '#/leads': 'leads?', '#/clients': 'clients', '#/invoices': 'invoices', '#/activity': 'activity' };
const prefetch = (href) => { const p = PREFETCH[href]; if (p && me) api(p).catch(() => {}); };
// Runs an action with a busy button and shows errors as a toast.
async function busy(btn, fn) {
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Working…';
  try { await fn(); } catch (x) { toast(x.message, true); } finally { if (btn.isConnected) { btn.disabled = false; btn.textContent = label; } }
}

// ---------- layout ----------
const NAV = [['#/', 'Dashboard'], ['#/analytics', 'Analytics'], ['#/leads', 'Enquiries'], ['#/clients', 'Clients'], ['#/invoices', 'Invoices'], ['#/activity', 'Activity'], ['#/settings', 'Settings']];
function shell(title, sub, actions, ...content) {
  const current = '#/' + (location.hash.slice(2).split(/[/?]/)[0] || '');
  app.replaceChildren(
    h('div', { class: 'shell' },
      h('aside', { class: 'side' },
        h('a', { class: 'brand', href: '#/' }, h('span', {}, 'Sunil Bishnoi', h('small', {}, 'Admin'))),
        h('nav', { class: 'menu', 'aria-label': 'Admin' },
          NAV.map(([href, label]) => h('a', { href, 'aria-current': href === current ? 'page' : null, onpointerenter: () => prefetch(href), onfocus: () => prefetch(href) }, label,
            href === '#/leads' && newCount ? h('span', { class: 'count', 'aria-label': `${newCount} new` }, newCount) : null))),
        h('div', { class: 'who' }, h('span', {}, me?.email || ''),
          h('button', { class: 'link', type: 'button', onclick: logout }, 'Log out'))),
      h('main', { class: 'main' },
        h('header', { class: 'bar' },
          h('div', {}, h('h1', {}, title), sub ? h('p', { class: 'sub' }, sub) : null),
          actions ? h('div', { class: 'tools' }, actions) : null),
        ...content))
  );
  document.title = `${title} · Admin`;
  window.scrollTo(0, 0);
}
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
      kpi('Avg. time per visit', duration(T.avg_sec), [delta(T.avg_sec, P.avg_sec), ` ${vs}`]),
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
      h('section', { class: 'card' }, cardHead('Pages'), barList(a.pages, { label: pageName })),
      h('section', { class: 'card' }, cardHead('Where visitors came from'), barList(a.sources, { label: (k) => (k === 'Direct' ? 'Direct / typed the address' : k) })),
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
    h('a', { class: 'back', href: '#/leads' }, '← All enquiries'),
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
          h('button', { class: 'btn btn--danger btn--sm', onclick: async () => { if (!confirm(`Delete enquiry ${l.ref}? This can’t be undone.`)) return; await api(`leads/${id}`, { method: 'DELETE' }); toast('Deleted'); location.hash = '#/leads'; } }, 'Delete enquiry')))));
}

// ---------- clients ----------
async function clientsPage(params) {
  const stage = params.get('stage') || '';
  const { clients } = await api('clients');
  const list = stage ? clients.filter((c) => c.stage === stage) : clients;
  const counts = {};
  clients.forEach((c) => { counts[c.stage] = (counts[c.stage] || 0) + 1; });
  shell('Clients', `${clients.length} total`, [h('a', { class: 'btn', href: '#/clients/new' }, '+ Add client')],
    h('div', { class: 'stack' },
      filterBar('stage', STAGES.map((s) => [s, cap(s)]), stage, '#/clients', counts),
      list.length
        ? table(['Client', 'Plan', 'Stage', 'Domain', 'Monthly', 'Unpaid'], list.map((c) => ({ href: `#/clients/${c.id}`, cells: [h('span', { class: 'cell-main' }, h('b', {}, c.name), h('small', {}, [c.business, c.city].filter(Boolean).join(' · '))), PLAN[c.plan], badge(c.stage), c.domain, c.plan === 'managed' ? rupees(c.monthly_fee_paise) : '—', c.due_paise ? h('b', { class: 'neg' }, rupees(c.due_paise)) : '—'] })), [4, 5])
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
    isNew ? null : [h('button', { class: 'btn btn--ghost', onclick: () => invoiceDialog(c.id, () => clientPage(id)) }, '+ New invoice')],
    h('a', { class: 'back', href: '#/clients' }, '← All clients'),
    h('div', { class: 'stack' }, form,
      isNew ? null : h('section', { class: 'stack' }, h('h2', {}, 'Invoices'), invoiceTable(data.invoices, () => clientPage(id), false))));
}

function invoiceTable(rows, reload, showClient = true) {
  if (!rows.length) return h('div', { class: 'card empty' }, 'No invoices.');
  const state = (i) => (i.status === 'sent' && i.due_date < today() ? 'overdue' : i.status);
  const headers = ['Number', ...(showClient ? ['Client'] : []), 'Description', 'Due', 'Status', 'Amount', ''];
  return table(headers,
    rows.map((i) => ({
      cells: [i.number, ...(showClient ? [h('a', { href: `#/clients/${i.client_id}` }, i.client_name)] : []), i.description, when(i.due_date), badge(state(i)), h('b', {}, rupees(i.amount_paise)),
        i.status === 'sent' ? h('button', { class: 'btn btn--ghost btn--sm', onclick: (e) => { e.stopPropagation(); paidDialog(i, reload); } }, 'Mark paid') : i.status === 'paid' ? h('small', { class: 'sub' }, `Paid ${when(i.paid_on)} · ${(i.method || '').toUpperCase()}`) : ''],
    })),
    [showClient ? 5 : 4]);
}

function modal(title, body, onSave) {
  const err = errorBox();
  const d = h('dialog', { 'aria-label': title });
  const save = h('button', { class: 'btn', type: 'submit' }, 'Save');
  const form = h('form', { class: 'stack', onsubmit: async (e) => { e.preventDefault(); save.disabled = true; try { await onSave(new FormData(form)); d.close(); } catch (x) { err.textContent = x.message; } finally { save.disabled = false; } } },
    h('h2', {}, title), err, body,
    h('div', { class: 'tools' }, save, h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => d.close() }, 'Cancel')));
  d.append(form);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(d);
  d.showModal();
}

function invoiceDialog(clientId, reload) {
  const due = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  modal('New invoice', h('div', { class: 'stack' },
    h('label', {}, 'Description', h('input', { name: 'description', required: true, maxlength: 300, placeholder: 'Website build — 50% advance' })),
    h('div', { class: 'grid grid-2' },
      h('label', {}, 'Amount (₹)', h('input', { name: 'amount', required: true, inputmode: 'decimal' })),
      h('label', {}, 'Due date', h('input', { name: 'due_date', type: 'date', value: due, required: true })))),
  async (fd) => { await api('invoices', { method: 'POST', body: { client_id: clientId, ...Object.fromEntries(fd) } }); toast('Invoice created'); reload(); });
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
  shell('Invoices', `${invoices.length} shown · ${rupees(total)}`, [monthly],
    h('div', { class: 'stack' },
      filterBar('status', [['sent', 'Unpaid'], ['overdue', 'Overdue'], ['paid', 'Paid'], ['draft', 'Draft'], ['cancelled', 'Cancelled']], status, '#/invoices'),
      h('p', { class: 'sub small' }, 'Monthly invoices are made for managed clients in the Build or Live stage. For one-time work, open the client and click “New invoice”.'),
      invoiceTable(invoices, reload)));
}

const ACTION = { 'lead.status': 'Changed status', 'lead.note': 'Added a note', 'lead.convert': 'Converted to client', 'lead.delete': 'Deleted enquiry', 'lead.export': 'Exported CSV', 'lead.resend': 'Resent emails', 'client.create': 'Added client', 'client.update': 'Updated client', 'invoice.create': 'Created invoice', 'invoice.monthly': 'Monthly invoices', 'invoice.status': 'Invoice status', 'password.change': 'Changed password', 'password.reset': 'Reset password', 'mail.test': 'Sent test email' };
async function activityPage() {
  const { activity } = await api('activity');
  shell('Activity', 'Every change made in the admin panel', null, activity.length
    ? table(['When', 'What', 'Item', 'Detail', 'Who'], activity.map((a) => ({
      href: a.entity === 'lead' && a.entity_id ? `#/leads/${a.entity_id}` : a.entity === 'client' && a.entity_id ? `#/clients/${a.entity_id}` : null,
      cells: [when(a.created_at), ACTION[a.action] || a.action, a.entity ? `${cap(a.entity)} #${a.entity_id ?? ''}` : '', a.detail, a.email],
    })))
    : h('div', { class: 'card empty' }, 'Nothing yet.'));
}

function settingsPage() {
  const err = errorBox();
  const cur = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const next = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: 12 });
  const testBtn = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Send test email');
  const testOut = h('p', { class: 'sub small' });
  testBtn.addEventListener('click', () => busy(testBtn, async () => {
    testOut.textContent = '';
    try { const r = await api('test-email', { method: 'POST' }); testOut.className = 'ok small'; testOut.textContent = `Sent to ${r.to}. Check the inbox (and spam folder).`; } catch (x) { testOut.className = 'mail-err'; testOut.textContent = x.message; }
  }));
  shell('Settings', null, null,
    h('div', { class: 'cols' },
      h('form', { class: 'card stack', onsubmit: async (e) => { e.preventDefault(); err.textContent = ''; try { await api('password', { method: 'POST', body: { current: cur.value, next: next.value } }); cur.value = next.value = ''; toast('Password changed. Other devices were logged out.'); } catch (x) { err.textContent = x.message; } } },
        h('h2', {}, 'Change password'), err, h('label', {}, 'Current password', cur), h('label', {}, 'New password', next), h('p', { class: 'sub small' }, '12+ characters, letters and at least one number.'), h('div', {}, h('button', { class: 'btn', type: 'submit' }, 'Change password'))),
      h('div', { class: 'stack' },
        h('section', { class: 'card stack' }, h('h2', {}, 'Email'), h('p', { class: 'sub' }, 'Sends a test email to your alert address to check that ZeptoMail is set up correctly.'), h('div', {}, testBtn), testOut),
        h('section', { class: 'card stack' }, h('h2', {}, 'Session'), h('p', { class: 'sub' }, `Logged in as ${me.email}. Sessions expire after 12 hours. Forgot your password? Use “Forgot password?” on the login page.`),
          h('div', {}, h('button', { class: 'btn btn--ghost', onclick: logout }, 'Log out'))))));
}

// ---------- router ----------
async function route() {
  stopLive();
  const [path, query] = location.hash.slice(1).split('?');
  const params = new URLSearchParams(query || '');
  const parts = (path || '/').split('/').filter(Boolean);
  try {
    if (parts[0] === 'login') return loginPage();
    if (parts[0] === 'forgot') return forgotPage();
    if (parts[0] === 'reset') return resetPage(parts[1] || '');
    if (!me) {
      // Fresh tab: ask "who am I?" and start loading the page's data at the same time.
      const pre = PREFETCH['#/' + (parts[0] || '')];
      if (pre && !query && parts.length < 2) api(pre).catch(() => {});
      rememberMe(await api('me'));
    }
    if (!parts.length) return await dashboardPage();
    if (parts[0] === 'leads') return parts[1] ? await leadPage(parts[1]) : await leadsPage(params);
    if (parts[0] === 'clients') return parts[1] ? await clientPage(parts[1]) : await clientsPage(params);
    if (parts[0] === 'invoices') return await invoicesPage(params);
    if (parts[0] === 'activity') return await activityPage();
    if (parts[0] === 'analytics') return await analyticsPage(params);
    if (parts[0] === 'settings') return settingsPage();
    location.hash = '#/';
  } catch (x) {
    if (!me) return loginPage();
    if (/log in/i.test(x.message)) return;
    shell('Something went wrong', null, null, h('div', { class: 'err' }, x.message));
  }
}
window.addEventListener('hashchange', route);
route();
