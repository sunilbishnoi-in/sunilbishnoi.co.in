// Admin panel. Plain DOM, hash routing. All data is set with textContent — never innerHTML — so stored text can't inject markup.

const app = document.getElementById('app');
const NEED = { new: 'New website', redo: 'Redo website', shop: 'Orders / bookings / payments', care: 'Website care', unsure: 'Not sure' };
const PLAN = { build: 'One-time', managed: 'Managed', 'not-sure': 'Not sure' };
const LEAD_STATUS = ['new', 'contacted', 'quoted', 'won', 'lost'];
const STAGES = ['onboarding', 'design', 'build', 'live', 'paused', 'cancelled'];
let me = null;

// ---------- tiny DOM helper ----------
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}
const svgLogo = () => {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 32 32');
  s.setAttribute('aria-hidden', 'true');
  const add = (t, a) => { const e = document.createElementNS(ns, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); s.append(e); };
  add('rect', { width: 32, height: 32, rx: 7, fill: '#c6613f' });
  add('path', { d: 'M7 22h18', stroke: '#faf9f5', 'stroke-width': 2.5, 'stroke-linecap': 'round' });
  add('path', { d: 'M10 22a6 6 0 0 1 12 0', fill: '#faf9f5' });
  return s;
};

const rupees = (p) => '₹' + Math.round((p || 0) / 100).toLocaleString('en-IN');
const when = (utc) => (utc ? new Date(utc.replace(' ', 'T') + (utc.length > 10 ? 'Z' : '')).toLocaleString('en-IN', { dateStyle: 'medium', ...(utc.length > 10 ? { timeStyle: 'short' } : {}) }) : '—');
const badge = (s, label) => h('span', { class: `badge b-${s}` }, label || s);
const today = () => new Date().toISOString().slice(0, 10);

function toast(msg) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 2500);
}

// ---------- API ----------
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api/admin/' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const out = await res.json().catch(() => ({ ok: false, error: 'Unexpected response.' }));
  if (res.status === 401 && path !== 'login') { me = null; location.hash = '#/login'; throw new Error('Please log in.'); }
  if (!res.ok || !out.ok) throw new Error(out.error || 'Request failed.');
  return out;
}

// ---------- layout ----------
const NAV = [['#/', 'Dashboard'], ['#/leads', 'Enquiries'], ['#/clients', 'Clients'], ['#/invoices', 'Invoices'], ['#/activity', 'Activity'], ['#/settings', 'Settings']];
function shell(title, actions, ...content) {
  const current = '#/' + (location.hash.slice(2).split('/')[0] || '');
  app.replaceChildren(
    h('div', { class: 'shell' },
      h('nav', { class: 'side', 'aria-label': 'Admin' },
        h('div', { class: 'brand' }, svgLogo(), 'Admin'),
        NAV.map(([href, label]) => h('a', { href, 'aria-current': href === current ? 'page' : null }, label)),
        h('div', { class: 'who' }, me?.email || '')),
      h('main', { class: 'main' },
        h('div', { class: 'bar' }, h('h1', {}, title), actions ? h('div', { class: 'tools' }, actions) : null),
        ...content))
  );
  document.title = `${title} · Admin`;
}
const errorBox = () => h('div', { class: 'err', role: 'alert' });

// ---------- pages ----------
function loginPage() {
  const err = errorBox();
  const email = h('input', { type: 'email', name: 'email', autocomplete: 'username', required: true });
  const password = h('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true });
  const btn = h('button', { class: 'btn', type: 'submit' }, 'Log in');
  const form = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      btn.disabled = true;
      try {
        await api('login', { method: 'POST', body: { email: email.value, password: password.value } });
        me = await api('me');
        location.hash = '#/';
        route();
      } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
    },
  }, svgLogo(), h('h1', {}, 'Admin login'), err, h('label', {}, 'Email', email), h('label', {}, 'Password', password), btn);
  form.querySelector('svg').classList.add('logo');
  app.replaceChildren(h('div', { class: 'login' }, form));
  document.title = 'Login · Admin';
  email.focus();
}

async function dashboardPage() {
  const d = await api('dashboard');
  const stat = (label, value, sub, warn) => h('div', { class: `card stat${warn ? ' warn' : ''}` }, h('small', {}, label), h('b', {}, value), sub ? h('span', {}, sub) : null);
  shell('Dashboard', null,
    h('div', { class: 'stats' },
      stat('New enquiries', d.leads.new ?? 0, `${d.leads.open ?? 0} in progress`),
      stat('Last 30 days', d.leads.last30 ?? 0, `${d.leads.won30 ?? 0} won`),
      stat('Monthly recurring', rupees(d.clients.mrr_paise), `${d.clients.live ?? 0} live · ${d.clients.in_progress ?? 0} in progress`),
      stat('Unpaid invoices', rupees(d.money.unpaid_paise), d.overdue.n ? `${d.overdue.n} overdue (${rupees(d.overdue.paise)})` : `${rupees(d.money.paid_month_paise)} received this month`, d.overdue.n > 0)),
    h('div', { class: 'cols' },
      h('div', { class: 'card' }, h('h2', {}, 'Latest enquiries'),
        d.recent.length ? table(['Ref', 'Name', 'Needs', 'Status'], d.recent.map((l) => ({ href: `#/leads/${l.id}`, cells: [l.ref, h('span', {}, l.name, h('span', { class: 'sub' }, when(l.created_at))), NEED[l.need], badge(l.status)] }))) : h('p', { class: 'empty' }, 'No enquiries yet.')),
      h('div', { class: 'card' }, h('h2', {}, 'Quick actions'),
        h('div', { class: 'stack' },
          h('a', { class: 'btn btn--ghost', href: '#/leads?status=new' }, 'Reply to new enquiries'),
          h('a', { class: 'btn btn--ghost', href: '#/invoices?status=overdue' }, 'Chase overdue invoices'),
          h('a', { class: 'btn btn--ghost', href: '#/clients/new' }, 'Add a client')))));
}

function table(headers, rows, numericCols = []) {
  return h('div', { class: 'table-wrap' }, h('table', {},
    h('thead', {}, h('tr', {}, headers.map((t, i) => h('th', { class: numericCols.includes(i) ? 'num' : null }, t)))),
    h('tbody', {}, rows.map((r) => h('tr', { 'data-href': r.href || null, onclick: r.href ? () => (location.hash = r.href) : null },
      r.cells.map((c, i) => h('td', { class: numericCols.includes(i) ? 'num' : null }, c ?? '—')))))));
}

function filterBar(param, options, current, base) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': 'Filter' },
    [['', 'All'], ...options].map(([v, label]) => h('button', { type: 'button', 'aria-pressed': String((current || '') === v), onclick: () => (location.hash = v ? `${base}?${param}=${v}` : base) }, label)));
}

async function leadsPage(params) {
  const status = params.get('status') || '';
  const q = params.get('q') || '';
  const qs = new URLSearchParams({ ...(status && { status }), ...(q && { q }) });
  const { leads } = await api('leads?' + qs);
  const search = h('input', { class: 'search', type: 'search', placeholder: 'Search name, phone, city…', value: q, 'aria-label': 'Search' });
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') location.hash = `#/leads?${new URLSearchParams({ ...(status && { status }), q: search.value })}`; });
  shell('Enquiries', [search, h('a', { class: 'btn btn--ghost', href: '/api/admin/leads.csv' }, 'Export CSV')],
    h('div', { class: 'stack' },
      filterBar('status', LEAD_STATUS.map((s) => [s, s[0].toUpperCase() + s.slice(1)]), status, '#/leads'),
      leads.length
        ? table(['Ref', 'Name', 'Phone', 'Needs', 'Option', 'Status', 'Email'], leads.map((l) => ({ href: `#/leads/${l.id}`, cells: [l.ref, h('span', {}, l.name, h('span', { class: 'sub' }, [l.business, l.city].filter(Boolean).join(' · ') || when(l.created_at))), l.phone, NEED[l.need], PLAN[l.plan], badge(l.status), badge(l.mail_status)] })))
        : h('div', { class: 'card empty' }, 'No enquiries match.')));
}

async function leadPage(id) {
  const { lead: l, notes } = await api(`leads/${id}`);
  const err = errorBox();
  const wa = 'https://wa.me/' + (l.phone.replace(/\D/g, '').replace(/^0+/, '').replace(/^(\d{10})$/, '91$1'));
  const setStatus = async (s) => { try { await api(`leads/${id}`, { method: 'PATCH', body: { status: s } }); toast('Status updated'); leadPage(id); } catch (x) { err.textContent = x.message; } };
  const note = h('textarea', { maxlength: 2000, placeholder: 'Call notes, quote sent, next step…', 'aria-label': 'New note' });
  const dl = (pairs) => h('dl', { class: 'dl' }, pairs.filter(([, v]) => v).map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  shell(l.name, [
    h('a', { class: 'btn btn--ghost', href: wa, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'),
    h('a', { class: 'btn btn--ghost', href: 'tel:' + l.phone.replace(/[^\d+]/g, '') }, 'Call'),
    l.client_id ? h('a', { class: 'btn', href: `#/clients/${l.client_id}` }, 'Open client') : h('button', { class: 'btn', onclick: async () => { try { const r = await api(`leads/${id}/convert`, { method: 'POST' }); toast('Client created'); location.hash = `#/clients/${r.clientId}`; } catch (x) { err.textContent = x.message; } } }, 'Convert to client'),
  ],
    h('div', { class: 'cols' },
      h('div', { class: 'stack' },
        err,
        h('div', { class: 'card' }, h('h2', {}, 'Details'),
          dl([['Reference', l.ref], ['Received', when(l.created_at)], ['Phone', l.phone], ['Email', l.email], ['Business', l.business], ['City', l.city], ['Needs', NEED[l.need]], ['Option', PLAN[l.plan]], ['Message', l.message], ['Page', l.page], ['Country', l.country], ['Email sent', l.mail_status]])),
        h('div', { class: 'card' }, h('h2', {}, 'Notes'),
          h('form', { class: 'stack', onsubmit: async (e) => { e.preventDefault(); if (!note.value.trim()) return; try { await api(`leads/${id}/notes`, { method: 'POST', body: { body: note.value } }); leadPage(id); } catch (x) { err.textContent = x.message; } } },
            note, h('div', {}, h('button', { class: 'btn', type: 'submit' }, 'Add note'))),
          notes.length ? h('ul', { class: 'notes' }, notes.map((n) => h('li', {}, h('small', {}, `${when(n.created_at)} · ${n.author || 'admin'}`), n.body))) : null)),
      h('div', { class: 'stack' },
        h('div', { class: 'card' }, h('h2', {}, 'Status'),
          h('div', { class: 'seg', role: 'group', 'aria-label': 'Status' }, LEAD_STATUS.map((s) => h('button', { type: 'button', 'aria-pressed': String(l.status === s), onclick: () => setStatus(s) }, s)))),
        h('div', { class: 'card' }, h('h2', {}, 'Delete'),
          h('p', { class: 'sub' }, 'Removes this enquiry and its notes for good (e.g. if the person asks you to delete their data).'),
          h('button', { class: 'btn btn--danger', onclick: async () => { if (!confirm(`Delete enquiry ${l.ref}? This can’t be undone.`)) return; await api(`leads/${id}`, { method: 'DELETE' }); toast('Deleted'); location.hash = '#/leads'; } }, 'Delete enquiry')))));
}

async function clientsPage(params) {
  const stage = params.get('stage') || '';
  const { clients } = await api('clients');
  const list = stage ? clients.filter((c) => c.stage === stage) : clients;
  shell('Clients', [h('a', { class: 'btn', href: '#/clients/new' }, 'Add client')],
    h('div', { class: 'stack' },
      filterBar('stage', STAGES.map((s) => [s, s[0].toUpperCase() + s.slice(1)]), stage, '#/clients'),
      list.length
        ? table(['Client', 'Plan', 'Stage', 'Domain', 'Monthly', 'Unpaid'], list.map((c) => ({ href: `#/clients/${c.id}`, cells: [h('span', {}, c.name, h('span', { class: 'sub' }, [c.business, c.city].filter(Boolean).join(' · '))), PLAN[c.plan], badge(c.stage), c.domain, c.plan === 'managed' ? rupees(c.monthly_fee_paise) : '—', c.due_paise ? rupees(c.due_paise) : '—'] })), [4, 5])
        : h('div', { class: 'card empty' }, 'No clients yet. Convert an enquiry or add one.')));
}

async function clientPage(id) {
  const isNew = id === 'new';
  const data = isNew ? { client: { plan: 'managed', stage: 'onboarding', billing_day: 1 }, invoices: [] } : await api(`clients/${id}`);
  const c = data.client;
  const err = errorBox();
  const f = (name, label, attrs = {}) => h('label', {}, label, h('input', { name, value: c[name] ?? '', ...attrs }));
  const sel = (name, label, opts) => h('label', {}, label, h('select', { name }, opts.map(([v, t]) => h('option', { value: v, selected: c[name] === v }, t))));
  const form = h('form', {
    class: 'card stack',
    onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      const body = Object.fromEntries(new FormData(form).entries());
      try {
        if (isNew) { const r = await api('clients', { method: 'POST', body }); toast('Client added'); location.hash = `#/clients/${r.id}`; }
        else { await api(`clients/${id}`, { method: 'PATCH', body }); toast('Saved'); clientPage(id); }
      } catch (x) { err.textContent = x.message; }
    },
  },
    err,
    h('div', { class: 'grid grid-2' }, f('name', 'Name', { required: true, maxlength: 80 }), f('business', 'Business', { maxlength: 120 })),
    h('div', { class: 'grid grid-3' }, f('phone', 'Phone', { maxlength: 20 }), f('email', 'Email', { type: 'email', maxlength: 120 }), f('city', 'City', { maxlength: 60 })),
    h('div', { class: 'grid grid-3' }, sel('plan', 'Plan', [['managed', 'Fully managed'], ['build', 'One-time build']]), sel('stage', 'Stage', STAGES.map((s) => [s, s])), f('domain', 'Domain', { maxlength: 120, placeholder: 'example.in' })),
    h('div', { class: 'grid grid-3' },
      h('label', {}, 'Setup / build fee (₹)', h('input', { name: 'setup_fee', inputmode: 'decimal', value: c.setup_fee_paise ? c.setup_fee_paise / 100 : '' })),
      h('label', {}, 'Monthly fee (₹)', h('input', { name: 'monthly_fee', inputmode: 'decimal', value: c.monthly_fee_paise ? c.monthly_fee_paise / 100 : '' })),
      f('billing_day', 'Billing day (1–28)', { type: 'number', min: 1, max: 28 })),
    h('label', {}, 'Notes', h('textarea', { name: 'notes', maxlength: 4000 }, c.notes || '')),
    h('div', {}, h('button', { class: 'btn', type: 'submit' }, isNew ? 'Add client' : 'Save changes')));

  shell(isNew ? 'New client' : c.name, isNew ? null : [h('button', { class: 'btn btn--ghost', onclick: () => invoiceDialog(c.id, () => clientPage(id)) }, 'New invoice')],
    h('div', { class: 'stack' }, form,
      isNew ? null : h('div', { class: 'stack' }, h('h2', {}, 'Invoices'), invoiceTable(data.invoices, () => clientPage(id), false))));
}

function invoiceTable(rows, reload, showClient = true) {
  if (!rows.length) return h('div', { class: 'card empty' }, 'No invoices.');
  const state = (i) => (i.status === 'sent' && i.due_date < today() ? 'overdue' : i.status);
  return table(
    ['Number', ...(showClient ? ['Client'] : []), 'Description', 'Due', 'Status', 'Amount', ''],
    rows.map((i) => ({
      cells: [i.number, ...(showClient ? [h('a', { href: `#/clients/${i.client_id}` }, i.client_name)] : []), i.description, when(i.due_date), badge(state(i)), rupees(i.amount_paise),
        i.status === 'sent' ? h('button', { class: 'btn btn--ghost', onclick: () => paidDialog(i, reload) }, 'Mark paid') : i.status === 'paid' ? `${when(i.paid_on)} · ${i.method || ''}` : ''],
    })),
    [showClient ? 5 : 4]
  );
}

function modal(title, body, onSave) {
  const err = errorBox();
  const d = h('dialog', { 'aria-label': title });
  const form = h('form', { class: 'stack', onsubmit: async (e) => { e.preventDefault(); try { await onSave(new FormData(form)); d.close(); } catch (x) { err.textContent = x.message; } } },
    h('h2', {}, title), err, body,
    h('div', { class: 'tools' }, h('button', { class: 'btn', type: 'submit' }, 'Save'), h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => d.close() }, 'Cancel')));
  d.append(form);
  d.addEventListener('close', () => d.remove());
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
  modal(`Mark ${inv.number} paid`, h('div', { class: 'grid grid-2' },
    h('label', {}, 'Paid on', h('input', { name: 'paid_on', type: 'date', value: today(), required: true })),
    h('label', {}, 'Method', h('select', { name: 'method' }, ['upi', 'bank', 'cash', 'card', 'other'].map((m) => h('option', { value: m }, m.toUpperCase()))))),
  async (fd) => { await api(`invoices/${inv.id}`, { method: 'PATCH', body: { status: 'paid', ...Object.fromEntries(fd) } }); toast('Marked as paid'); reload(); });
}

async function invoicesPage(params) {
  const status = params.get('status') || '';
  const { invoices } = await api('invoices' + (status ? `?status=${encodeURIComponent(status)}` : ''));
  const reload = () => invoicesPage(params);
  shell('Invoices', [h('button', { class: 'btn', onclick: async () => { const r = await api('invoices/monthly', { method: 'POST' }); toast(r.created ? `${r.created} monthly invoice(s) created` : 'All managed clients are already invoiced this month'); reload(); } }, 'Create this month’s invoices')],
    h('div', { class: 'stack' },
      filterBar('status', [['sent', 'Unpaid'], ['overdue', 'Overdue'], ['paid', 'Paid'], ['draft', 'Draft'], ['cancelled', 'Cancelled']], status, '#/invoices'),
      h('p', { class: 'sub' }, 'Monthly invoices are created for managed clients in the Build or Live stage. To bill one-time work, open the client and click “New invoice”.'),
      invoiceTable(invoices, reload)));
}

async function activityPage() {
  const { activity } = await api('activity');
  shell('Activity', null, activity.length
    ? table(['When', 'Who', 'Action', 'Item', 'Detail'], activity.map((a) => ({ cells: [when(a.created_at), a.email, a.action, a.entity ? `${a.entity} #${a.entity_id ?? ''}` : '', a.detail] })))
    : h('div', { class: 'card empty' }, 'Nothing yet.'));
}

function settingsPage() {
  const err = errorBox();
  const cur = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const next = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: 12 });
  shell('Settings', null,
    h('div', { class: 'cols' },
      h('form', { class: 'card stack', onsubmit: async (e) => { e.preventDefault(); err.textContent = ''; try { await api('password', { method: 'POST', body: { current: cur.value, next: next.value } }); cur.value = next.value = ''; toast('Password changed. Other devices were logged out.'); } catch (x) { err.textContent = x.message; } } },
        h('h2', {}, 'Change password'), err, h('label', {}, 'Current password', cur), h('label', {}, 'New password (12+ characters, letters and a number)', next), h('div', {}, h('button', { class: 'btn', type: 'submit' }, 'Change password'))),
      h('div', { class: 'card stack' }, h('h2', {}, 'Session'), h('p', {}, `Logged in as ${me.email}. Sessions expire after 12 hours.`),
        h('div', {}, h('button', { class: 'btn btn--ghost', onclick: async () => { await api('logout', { method: 'POST' }); me = null; location.hash = '#/login'; } }, 'Log out')))));
}

// ---------- router ----------
async function route() {
  const [path, query] = location.hash.slice(1).split('?');
  const params = new URLSearchParams(query || '');
  const parts = (path || '/').split('/').filter(Boolean);
  try {
    if (parts[0] === 'login') return loginPage();
    if (!me) me = await api('me');
    if (!parts.length) return await dashboardPage();
    if (parts[0] === 'leads') return parts[1] ? await leadPage(parts[1]) : await leadsPage(params);
    if (parts[0] === 'clients') return parts[1] ? await clientPage(parts[1]) : await clientsPage(params);
    if (parts[0] === 'invoices') return await invoicesPage(params);
    if (parts[0] === 'activity') return await activityPage();
    if (parts[0] === 'settings') return settingsPage();
    location.hash = '#/';
  } catch (x) {
    if (!me) return loginPage();
    shell('Something went wrong', null, h('div', { class: 'err' }, x.message));
  }
}
window.addEventListener('hashchange', route);
route();
