// /api/admin/* — admin panel API. Every route except /login needs a valid session.
// Safety: same-origin check on writes, HttpOnly SameSite=Strict session cookie, parameterised SQL only,
// allow-listed fields and values, audit log for every change.
import { json, clean, ipHash, sameOrigin, crossSite, readJson, HttpError } from '../../../lib/http.js';
import { login, currentUser, sessionCookie, clearCookie, changePassword, requestPasswordReset, resetPassword, SESSION_IDLE_MIN } from '../../../lib/auth.js';
import { istDateTime, istDay } from '../../../lib/time.js';
import { parseItems, computeInvoice, gstFor, NEW_GST_RATES, GSTIN_RE, STATE_NAMES, DEFAULT_SAC } from '../../../lib/gst.js';
import { passwordResetCode, testEmail, sendZepto, sendLeadEmails, invoiceEmail } from '../../../lib/emails.js';
import { readSettings, validate as validateSettings, forgetCachedSettings } from '../../../lib/settings.js';

const OWNER_EMAIL = 'contact@sunilbishnoi.co.in';
const mailReady = (env) => !!(env.ZEPTOMAIL_TOKEN && env.MAIL_FROM);

const LEAD_STATUS = ['new', 'contacted', 'quoted', 'won', 'lost'];
const STAGES = ['onboarding', 'design', 'build', 'live', 'paused', 'cancelled'];
const INV_STATUS = ['draft', 'sent', 'paid', 'cancelled'];
const METHODS = ['upi', 'bank', 'cash', 'card', 'other'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

export async function onRequest(ctx) {
  const { request, env } = ctx;
  try {
    if (!env.DB || !env.IP_SALT) throw new HttpError(503, 'Server not configured (DB / IP_SALT).');
    const method = request.method;
    if (crossSite(request) || (method !== 'GET' && !sameOrigin(request))) throw new HttpError(403, 'Forbidden.');
    if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) throw new HttpError(405, 'Method not allowed.');
    const parts = (ctx.params.path || []).map(String);
    const route = `${method} /${parts.map((p) => (/^\d+$/.test(p) ? ':id' : p)).join('/')}`;
    const id = Number(parts.find((p) => /^\d+$/.test(p)) || 0);

    if (route === 'POST /login') return await doLogin(request, env, ctx);
    if (route === 'POST /forgot') {
      const b = await readJson(request, 1024);
      const email = clean(b.email, 120).toLowerCase();
      if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Enter the admin email address.');
      const devLog = String(env.DEV_MAIL_LOG ?? '').trim() === '1'; // local testing only: the code is printed in the terminal; never set in production
      if (!mailReady(env) && !devLog) throw new HttpError(503, 'Email is not set up yet, so a code can’t be sent. Use: npm run admin:create');
      const country = request.cf?.country || '';
      await requestPasswordReset(env, {
        ipH: await ipHash(request, env), email,
        // Sent in the background so the response time is the same whether or not the account exists.
        send: async ({ to, code, minutes }) => {
          if (devLog && !mailReady(env)) { console.log(`[dev] reset code for ${to}: ${code}`); return; }
          const m = passwordResetCode({ code, minutes, country });
          ctx.waitUntil(sendZepto(env, { to, subject: m.subject, html: m.html, text: m.text }).catch((e) => console.error('reset mail failed', e.message)));
        },
      });
      return json({ ok: true });
    }
    if (route === 'POST /reset') {
      const b = await readJson(request, 1024);
      const email = clean(b.email, 120).toLowerCase();
      if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Enter the admin email address.');
      const userId = await resetPassword(env, { ipH: await ipHash(request, env), email, code: String(b.code || '').replace(/\s/g, ''), next: String(b.password || '').slice(0, 200) });
      await env.DB.prepare('INSERT INTO audit_log (user_id, action, entity, entity_id) VALUES (?1, ?2, ?3, ?4)').bind(userId, 'password.reset', 'user', userId).run();
      return json({ ok: true });
    }

    // Reads: check the session and run the queries at the same time (one database round trip instead of two).
    // Nothing is sent back unless the session is valid.
    const sessionP = currentUser(request, env);
    if (method === 'GET' && READS.has(route)) {
      const [session, out] = await Promise.all([sessionP, read(route, id, request, env).then((v) => ({ v }), (e) => ({ e }))]);
      if (!session) throw new HttpError(401, 'Please log in.');
      if (out.e) throw out.e;
      return json({ ok: true, email: session.user.email, idle: SESSION_IDLE_MIN, ...out.v });
    }
    const session = await sessionP;
    if (!session) throw new HttpError(401, 'Please log in.');
    const u = session.user;
    // The audit row is written in the background, so the response doesn't wait for a second database trip.
    const audit = (action, entity, entityId, detail) => {
      ctx.waitUntil(env.DB.prepare('INSERT INTO audit_log (user_id, action, entity, entity_id, detail) VALUES (?1, ?2, ?3, ?4, ?5)')
        .bind(u.id, action, entity, entityId ?? null, detail ? String(detail).slice(0, 500) : null).run().catch((e) => console.error('audit failed', e.message)));
    };

    switch (route) {
      case 'POST /logout':
        await env.DB.prepare('DELETE FROM admin_sessions WHERE token_hash = ?1').bind(session.tokenHash).run();
        return json({ ok: true }, 200, { 'Set-Cookie': clearCookie() });
      case 'POST /password': {
        const b = await readJson(request);
        const current = String(b.current || ''), next = String(b.next || '');
        if (!current) throw new HttpError(400, 'Enter your current password.');
        if (next === current) throw new HttpError(400, 'The new password must be different from the current one.');
        if (next.toLowerCase().includes(u.email.split('@')[0].toLowerCase())) throw new HttpError(400, 'Don’t use your email name inside the password.');
        // Guessing the current password from a stolen session is capped like the login: 5 wrong tries per 15 minutes.
        const ipH = await ipHash(request, env);
        const fails = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip_hash = ?1 AND ok = 0 AND created_at > datetime('now','-15 minutes')").bind(ipH).first('n');
        if (fails >= 5) throw new HttpError(429, 'Too many wrong passwords. Try again in 15 minutes.');
        try { await changePassword(env, u.id, current, next); } catch (e) {
          if (/wrong/i.test(e.message)) await env.DB.prepare('INSERT INTO login_attempts (ip_hash, ok) VALUES (?1, 0)').bind(ipH).run();
          throw e;
        }
        const out = await env.DB.prepare('DELETE FROM admin_sessions WHERE user_id = ?1 AND token_hash != ?2').bind(u.id, session.tokenHash).run();
        await audit('password.change', 'user', u.id);
        return json({ ok: true, loggedOut: out.meta.changes });
      }
      case 'GET /sessions': {
        const { results } = await env.DB.prepare(
          "SELECT token_hash, created_at, last_seen_at, user_agent FROM admin_sessions WHERE user_id = ?1 AND expires_at > datetime('now') ORDER BY last_seen_at DESC"
        ).bind(u.id).all();
        return json({ ok: true, email: u.email, sessions: results.map((r) => ({ current: r.token_hash === session.tokenHash, created_at: r.created_at, last_seen_at: r.last_seen_at, device: deviceName(r.user_agent) })) });
      }
      case 'POST /sessions/logout-others': {
        const out = await env.DB.prepare('DELETE FROM admin_sessions WHERE user_id = ?1 AND token_hash != ?2').bind(u.id, session.tokenHash).run();
        await audit('session.logout_others', 'user', u.id, `${out.meta.changes} device(s)`);
        return json({ ok: true, loggedOut: out.meta.changes });
      }
      case 'PUT /settings': {
        const b = await readJson(request, 16 * 1024);
        const vals = validateSettings(b);
        const keys = Object.keys(vals);
        if (!keys.length) throw new HttpError(400, 'Nothing to save.');
        await env.DB.batch(keys.map((k) => env.DB.prepare(
          "INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
        ).bind(k, vals[k])));
        await forgetCachedSettings();
        await audit('settings.update', null, null, keys.join(', '));
        return json({ ok: true, settings: await readSettings(env) });
      }
      case 'POST /test-email': {
        if (!mailReady(env)) throw new HttpError(400, 'ZEPTOMAIL_TOKEN or MAIL_FROM is missing in Cloudflare → Settings → Variables. Redeploy after adding them.');
        const st = await readSettings(env);
        const to = st.alert_email || env.LEAD_NOTIFY_TO || OWNER_EMAIL;
        const m = testEmail(to);
        try {
          await sendZepto(env, { to, subject: m.subject, html: m.html, text: m.text });
        } catch (e) { throw new HttpError(502, `ZeptoMail refused the email: ${e.message.slice(0, 250)}`); }
        await audit('mail.test', null, null, to);
        return json({ ok: true, to });
      }
      case 'POST /leads/:id/resend': {
        if (!mailReady(env)) throw new HttpError(400, 'Email is not set up yet (ZEPTOMAIL_TOKEN / MAIL_FROM).');
        const l = await env.DB.prepare('SELECT * FROM leads WHERE id = ?1').bind(id).first();
        if (!l) throw new HttpError(404, 'Not found.');
        const lead = { ...l, receivedAt: istDateTime(l.created_at) + ' IST' };
        const st = await readSettings(env);
        const { status, error } = await sendLeadEmails(env, lead, new URL(request.url).host, { alertEmail: st.alert_email, sendAck: st.send_ack !== '0' });
        await env.DB.prepare('UPDATE leads SET mail_status = ?1, mail_error = ?2 WHERE id = ?3').bind(status, error, id).run();
        await audit('lead.resend', 'lead', id, status);
        if (error) throw new HttpError(502, error.slice(0, 300));
        return json({ ok: true, status });
      }

      // ---- leads ----
      case 'PATCH /leads/:id': {
        const b = await readJson(request);
        if ('follow_up_on' in b) {
          const f = b.follow_up_on === null || b.follow_up_on === '' ? null : DATE_RE.test(b.follow_up_on) ? b.follow_up_on : undefined;
          if (f === undefined) throw new HttpError(400, 'Invalid follow-up date.');
          const r = await env.DB.prepare("UPDATE leads SET follow_up_on = ?1, updated_at = datetime('now') WHERE id = ?2").bind(f, id).run();
          if (!r.meta.changes) throw new HttpError(404, 'Not found.');
          audit('lead.followup', 'lead', id, f || 'cleared');
          return json({ ok: true, follow_up_on: f });
        }
        if (!LEAD_STATUS.includes(b.status)) throw new HttpError(400, 'Invalid status.');
        // Closing an enquiry clears its follow-up.
        const r = await env.DB.prepare("UPDATE leads SET status = ?1, follow_up_on = CASE WHEN ?1 IN ('won','lost') THEN NULL ELSE follow_up_on END, updated_at = datetime('now') WHERE id = ?2").bind(b.status, id).run();
        if (!r.meta.changes) throw new HttpError(404, 'Not found.');
        audit('lead.status', 'lead', id, b.status);
        return json({ ok: true });
      }
      case 'POST /leads/:id/notes': {
        const b = await readJson(request);
        const body = clean(b.body, 2000);
        if (!body) throw new HttpError(400, 'Note is empty.');
        const n = await env.DB.prepare('INSERT INTO lead_notes (lead_id, user_id, body) VALUES (?1, ?2, ?3) RETURNING id, created_at, body').bind(id, u.id, body).first();
        audit('lead.note', 'lead', id);
        return json({ ok: true, note: { ...n, author: u.email } });
      }
      case 'POST /leads/:id/convert': {
        const lead = await env.DB.prepare('SELECT name, business, phone, email, city, plan, client_id FROM leads WHERE id = ?1').bind(id).first();
        if (!lead) throw new HttpError(404, 'Not found.');
        if (lead.client_id) return json({ ok: true, clientId: lead.client_id });
        const plan = lead.plan === 'build' ? 'build' : 'managed';
        const c = await env.DB.prepare('INSERT INTO clients (name, business, phone, email, city, plan) VALUES (?1, ?2, ?3, ?4, ?5, ?6) RETURNING id')
          .bind(lead.name, lead.business, lead.phone, lead.email, lead.city, plan).first();
        await env.DB.prepare("UPDATE leads SET status = 'won', client_id = ?1, updated_at = datetime('now') WHERE id = ?2").bind(c.id, id).run();
        await audit('lead.convert', 'lead', id, `client ${c.id}`);
        return json({ ok: true, clientId: c.id });
      }
      case 'DELETE /leads/:id': {
        await env.DB.prepare('DELETE FROM leads WHERE id = ?1').bind(id).run();
        await audit('lead.delete', 'lead', id);
        return json({ ok: true });
      }
      case 'GET /leads.csv': {
        const { results } = await env.DB.prepare('SELECT ref, created_at, name, phone, email, business, city, need, plan, status, message FROM leads ORDER BY id DESC').all();
        await audit('lead.export', 'lead', null, `${results.length} rows`);
        return new Response(toCsv(results.map((r) => ({ ...r, created_at: istDateTime(r.created_at) }))), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="leads.csv"', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
      }

      // ---- clients ----
      case 'POST /clients': {
        const c = clientFields(await readJson(request), true);
        const r = await env.DB.prepare(
          `INSERT INTO clients (name, business, phone, email, city, plan, stage, domain, setup_fee_paise, monthly_fee_paise, billing_day, notes, gstin, state)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14) RETURNING id`
        ).bind(c.name, c.business, c.phone, c.email, c.city, c.plan, c.stage, c.domain, c.setup_fee_paise, c.monthly_fee_paise, c.billing_day, c.notes, c.gstin, c.state).first();
        await audit('client.create', 'client', r.id, c.name);
        return json({ ok: true, id: r.id });
      }
      case 'PATCH /clients/:id': {
        const c = clientFields(await readJson(request), false);
        const r = await env.DB.prepare(
          `UPDATE clients SET name=?1, business=?2, phone=?3, email=?4, city=?5, plan=?6, stage=?7, domain=?8,
             setup_fee_paise=?9, monthly_fee_paise=?10, billing_day=?11, notes=?12, gstin=?13, state=?14, updated_at=datetime('now') WHERE id=?15`
        ).bind(c.name, c.business, c.phone, c.email, c.city, c.plan, c.stage, c.domain, c.setup_fee_paise, c.monthly_fee_paise, c.billing_day, c.notes, c.gstin, c.state, id).run();
        if (!r.meta.changes) throw new HttpError(404, 'Not found.');
        await audit('client.update', 'client', id, c.stage);
        return json({ ok: true });
      }

      case 'DELETE /clients/:id': {
        const c = await env.DB.prepare('SELECT name FROM clients WHERE id = ?1').bind(id).first();
        if (!c) throw new HttpError(404, 'Not found.');
        // Invoices are numbered records, so a client who has any is kept.
        const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM invoices WHERE client_id = ?1').bind(id).first('n');
        if (n) throw new HttpError(409, `${c.name} has ${n} invoice(s), so the record has to stay. Set the stage to “Cancelled” instead.`);
        // Enquiries stay, unlinked.
        await env.DB.batch([
          env.DB.prepare('UPDATE leads SET client_id = NULL WHERE client_id = ?1').bind(id),
          env.DB.prepare('DELETE FROM clients WHERE id = ?1').bind(id),
        ]);
        await audit('client.delete', 'client', id, c.name);
        return json({ ok: true });
      }

      // ---- invoices ----
      case 'POST /invoices': {
        const b = await readJson(request, 32768);
        const clientId = Number(b.client_id);
        const due = DATE_RE.test(b.due_date) ? b.due_date : null;
        if (!clientId || !due) throw new HttpError(400, 'Choose a client and a due date.');
        const issue = DATE_RE.test(b.issue_date) ? b.issue_date : istDay();
        if (due < issue) throw new HttpError(400, 'The due date can’t be before the invoice date.');
        // Older form: one description + amount. New form: line items.
        const rawItems = Array.isArray(b.items) ? b.items : [{ d: b.description, q: 1, rate: b.amount }];
        let lines;
        try { lines = parseItems(rawItems); } catch (e) { throw new HttpError(400, e.message); }
        const taxMode = ['none', 'intra', 'inter'].includes(b.tax_mode) ? b.tax_mode : 'none';
        const rate = taxMode === 'none' ? 0 : Number(b.gst_rate);
        if (taxMode !== 'none' && !NEW_GST_RATES.includes(rate)) throw new HttpError(400, `Choose a GST rate (${NEW_GST_RATES.join(' or ')}%).`);
        const [client, st] = await Promise.all([
          env.DB.prepare('SELECT id, gstin, state FROM clients WHERE id = ?1').bind(clientId).first(),
          readSettings(env),
        ]);
        if (!client) throw new HttpError(404, 'Client not found.');
        if (taxMode !== 'none' && !st.gstin) throw new HttpError(400, 'Add your GSTIN in Settings → Invoices & payments before making a GST invoice.');
        const t = computeInvoice({ lines, discount: rupeesToPaise(b.discount), taxMode, rate });
        if (t.total < 100) throw new HttpError(400, 'The invoice total must be at least ₹1.');
        if (t.total > 100000000) throw new HttpError(400, 'The invoice total is too large.');
        const billGstin = clean(b.bill_gstin, 15).toUpperCase() || client.gstin || null;
        if (billGstin && !GSTIN_RE.test(billGstin)) throw new HttpError(400, 'The client’s GSTIN doesn’t look right (15 characters).');
        const pos = STATE_NAMES.includes(b.place_of_supply) ? b.place_of_supply : client.state || null;
        const sac = taxMode === 'none' ? null : (/^\d{4,8}$/.test(String(b.sac || '')) ? String(b.sac) : DEFAULT_SAC);
        const description = (lines[0].d + (lines.length > 1 ? ` + ${lines.length - 1} more` : '')).slice(0, 300);
        const r = await insertInvoice(env, {
          clientId, issue, due, description, lines, t, taxMode, sac, billGstin, supply: pos, notes: clean(b.notes, 500) || null,
        }).first();
        audit('invoice.create', 'invoice', r.id, `₹${t.total / 100}${taxMode !== 'none' ? ` incl. ${t.rate}% GST` : ''}`);
        return json({ ok: true, id: r.id, total: t.total });
      }
      case 'POST /invoices/monthly': {
        // One invoice per active managed client for the current month (IST). UNIQUE(client_id, period) prevents duplicates.
        const issue = istDay();
        const period = issue.slice(0, 7);
        const [{ results: clients }, st] = await Promise.all([
          env.DB.prepare(
            `SELECT id, monthly_fee_paise, billing_day, gstin, state FROM clients
             WHERE plan = 'managed' AND stage IN ('build','live') AND monthly_fee_paise >= 100
               AND id NOT IN (SELECT client_id FROM invoices WHERE period = ?1)`
          ).bind(period).all(),
          readSettings(env),
        ]);
        const description = `Website care — ${period.slice(5)}/${period.slice(0, 4)}`;
        const rows = clients.map((c) => {
          // GST is added on top of the monthly fee when the owner's GSTIN is saved in Settings.
          const { taxMode, supply } = gstFor(st.gstin, c);
          const lines = [{ d: description, q: 1, r: c.monthly_fee_paise }];
          const t = computeInvoice({ lines, taxMode, rate: 18 });
          // Normally due a week after the billing day. Made later than that: the usual number of days from today.
          let due = addDays(`${period}-01`, c.billing_day + 6);
          if (due < issue) due = addDays(issue, Number(st.due_days));
          return insertInvoice(env, { clientId: c.id, issue, due, period, description, lines, t, taxMode, sac: taxMode === 'none' ? null : DEFAULT_SAC, billGstin: taxMode === 'none' ? null : c.gstin, supply, notes: null });
        });
        const made = rows.length ? (await env.DB.batch(rows)).filter((r) => r.results.length).length : 0; // all or none
        const noState = st.gstin ? clients.filter((c) => !c.state && !c.gstin).length : 0;
        await audit('invoice.monthly', 'invoice', null, `${made} created`);
        return json({ ok: true, created: made, noState });
      }
      case 'POST /invoices/:id/send': {
        if (!mailReady(env)) throw new HttpError(400, 'Email is not set up yet (ZEPTOMAIL_TOKEN / MAIL_FROM in Cloudflare).');
        const b = await readJson(request, 1024);
        const to = clean(b.to, 120).toLowerCase();
        if (!EMAIL_RE.test(to)) throw new HttpError(400, 'Enter the client’s email address.');
        const [inv, st] = await Promise.all([invoiceRow(env, id), readSettings(env)]);
        if (!inv) throw new HttpError(404, 'Not found.');
        if (inv.status === 'cancelled') throw new HttpError(400, 'This invoice is cancelled. Change its status before emailing it.');
        const owner = st.alert_email || env.LEAD_NOTIFY_TO || OWNER_EMAIL;
        const m = invoiceEmail(inv, st, new URL(request.url).host);
        try {
          await sendZepto(env, { to, toName: inv.client_name, cc: st.invoice_cc_me === '1' && owner.toLowerCase() !== to ? owner : null, subject: m.subject, html: m.html, text: m.text, replyTo: { address: st.contact_email || owner, name: st.business_name } });
        } catch (e) { throw new HttpError(502, `The email could not be sent: ${e.message.slice(0, 200)}`); }
        await env.DB.batch([
          env.DB.prepare("UPDATE invoices SET emailed_at = datetime('now'), emailed_to = ?1, status = CASE status WHEN 'draft' THEN 'sent' ELSE status END WHERE id = ?2").bind(to, id),
          // Remember the address on the client if it had none.
          env.DB.prepare("UPDATE clients SET email = ?1, updated_at = datetime('now') WHERE id = ?2 AND (email IS NULL OR email = '')").bind(to, inv.client_id),
        ]);
        await audit('invoice.email', 'invoice', id, `${inv.number} → ${to}`);
        return json({ ok: true, to });
      }
      case 'DELETE /invoices/:id': {
        const inv = await env.DB.prepare('SELECT number, amount_paise FROM invoices WHERE id = ?1').bind(id).first();
        if (!inv) throw new HttpError(404, 'Not found.');
        // Invoice numbers must run on without gaps, and a number a client has seen must never be used again.
        const del = await env.DB.prepare(
          `DELETE FROM invoices WHERE id = ?1 AND emailed_at IS NULL AND status != 'paid'
             AND ${NUMBER_SEQ} = (SELECT MAX(${NUMBER_SEQ}) FROM invoices)`
        ).bind(id).run();
        if (!del.meta.changes) throw new HttpError(409, 'Only the newest invoice can be deleted, and only before it is emailed or paid. Use “Cancel invoice” instead, so your invoice numbers have no gaps.');
        await audit('invoice.delete', 'invoice', id, `${inv.number} · ₹${inv.amount_paise / 100}`);
        return json({ ok: true });
      }
      case 'PATCH /invoices/:id': {
        const b = await readJson(request);
        if (!INV_STATUS.includes(b.status)) throw new HttpError(400, 'Invalid status.');
        const paidOn = b.status === 'paid' ? (DATE_RE.test(b.paid_on) ? b.paid_on : new Date().toISOString().slice(0, 10)) : null;
        const method = b.status === 'paid' && METHODS.includes(b.method) ? b.method : null;
        // Cancelling a monthly invoice frees its month, so a corrected one can be made.
        const r = await env.DB.prepare("UPDATE invoices SET status = ?1, paid_on = ?2, method = ?3, period = CASE WHEN ?1 = 'cancelled' THEN NULL ELSE period END WHERE id = ?4").bind(b.status, paidOn, method, id).run();
        if (!r.meta.changes) throw new HttpError(404, 'Not found.');
        await audit('invoice.status', 'invoice', id, b.status);
        return json({ ok: true });
      }

      default: throw new HttpError(404, 'Not found.');
    }
  } catch (e) {
    if (e instanceof HttpError) return json({ ok: false, error: e.message }, e.status);
    console.error('admin api error', e?.message || e);
    const msg = /CHECK constraint|UNIQUE constraint|FOREIGN KEY/.test(e?.message || '') ? 'That value isn’t allowed.' : 'Server error.';
    return json({ ok: false, error: msg }, msg === 'Server error.' ? 500 : 400);
  }
}

const READS = new Set(['GET /settings', 'GET /me', 'GET /dashboard', 'GET /analytics', 'GET /live', 'GET /leads', 'GET /leads/:id', 'GET /clients', 'GET /clients/:id', 'GET /invoices', 'GET /invoices/:id', 'GET /activity']);

// Read-only routes. Called together with the session check; the result is only returned if the session is valid.
async function read(route, id, request, env) {
  const url = new URL(request.url);
  switch (route) {
    case 'GET /me': return {};
    case 'GET /settings': return { settings: await readSettings(env), mail: mailReady(env) };
    case 'GET /dashboard': return { ...(await dashboard(env)), mail: mailReady(env) };
    case 'GET /analytics': {
      const d = Number(url.searchParams.get('days'));
      const days = [7, 30, 90].includes(d) ? d : 30;
      // The heavy numbers change slowly: keep them for 60 seconds per data centre; "live now" is always fresh.
      const hit = ANALYTICS_CACHE.get(days);
      const base = hit && Date.now() - hit.at < 60_000 ? hit.v : await analytics(env, days);
      if (base !== hit?.v) ANALYTICS_CACHE.set(days, { at: Date.now(), v: base });
      return { ...base, live: await live(env) };
    }
    case 'GET /live': return live(env);
    case 'GET /leads': {
      const status = url.searchParams.get('status');
      const due = url.searchParams.get('due');
      const q = clean(url.searchParams.get('q'), 60);
      const where = [];
      const args = [];
      // Next-action date: the follow-up date, or (none set) a first reply due the day after the enquiry came in (IST).
      const DUE = "COALESCE(follow_up_on, date(created_at,'+330 minutes','+1 day'))";
      const OPEN = "status IN ('new','contacted','quoted')";
      if (LEAD_STATUS.includes(status)) { args.push(status); where.push(`status = ?${args.length}`); }
      const need = url.searchParams.get('need');
      if (/^[a-z]{2,10}$/.test(need || '')) { args.push(need); where.push(`need = ?${args.length}`); }
      if (['late', 'today', 'open'].includes(due)) {
        where.push(OPEN);
        if (due !== 'open') { args.push(istDay()); where.push(`${DUE} ${due === 'late' ? '<' : '='} ?${args.length}`); }
      }
      if (q) { args.push(`%${q.replace(/[%_]/g, '')}%`); where.push(`(name LIKE ?${args.length} OR phone LIKE ?${args.length} OR business LIKE ?${args.length} OR city LIKE ?${args.length} OR ref LIKE ?${args.length})`); }
      const [list, counts] = await env.DB.batch([
        env.DB.prepare(`SELECT id, ref, created_at, name, phone, business, city, need, plan, status, mail_status, follow_up_on,
             CASE WHEN ${OPEN} THEN ${DUE} END AS due FROM leads
           ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${due ? `${DUE}, id` : 'id DESC'} LIMIT 200`).bind(...args),
        env.DB.prepare('SELECT status, COUNT(*) AS n FROM leads GROUP BY status'),
      ]);
      return { leads: list.results, counts: Object.fromEntries(counts.results.map((c) => [c.status, c.n])), today: istDay() };
    }
    case 'GET /leads/:id': {
      const [l, n] = await env.DB.batch([
        env.DB.prepare('SELECT id, ref, created_at, updated_at, name, phone, email, business, city, need, plan, message, page, country, status, mail_status, mail_error, client_id, follow_up_on FROM leads WHERE id = ?1').bind(id),
        env.DB.prepare('SELECT n.id, n.created_at, n.body, a.email AS author FROM lead_notes n LEFT JOIN admin_users a ON a.id = n.user_id WHERE lead_id = ?1 ORDER BY n.id DESC').bind(id),
      ]);
      if (!l.results[0]) throw new HttpError(404, 'Not found.');
      return { lead: l.results[0], notes: n.results };
    }
    case 'GET /clients': {
      const { results } = await env.DB.prepare(
        `SELECT c.id, c.name, c.business, c.phone, c.email, c.city, c.plan, c.stage, c.domain, c.monthly_fee_paise, c.setup_fee_paise, c.created_at, c.gstin, c.state,
           (SELECT COALESCE(SUM(amount_paise),0) FROM invoices i WHERE i.client_id = c.id AND i.status = 'paid') AS paid_paise,
           (SELECT COALESCE(SUM(amount_paise),0) FROM invoices i WHERE i.client_id = c.id AND i.status = 'sent') AS due_paise,
           (SELECT COUNT(*) FROM invoices i WHERE i.client_id = c.id) AS invoice_count
         FROM clients c ORDER BY CASE c.stage WHEN 'cancelled' THEN 1 ELSE 0 END, c.id DESC LIMIT 500`
      ).all();
      return { clients: results };
    }
    case 'GET /clients/:id': {
      const [c, i] = await env.DB.batch([
        env.DB.prepare('SELECT * FROM clients WHERE id = ?1').bind(id),
        env.DB.prepare('SELECT id, number, issue_date, due_date, description, amount_paise, status, paid_on, method, tax_mode, tax_paise FROM invoices WHERE client_id = ?1 ORDER BY id DESC').bind(id),
      ]);
      if (!c.results[0]) throw new HttpError(404, 'Not found.');
      return { client: c.results[0], invoices: i.results };
    }
    case 'GET /invoices': {
      const status = url.searchParams.get('status');
      const overdue = status === 'overdue';
      const { results } = await env.DB.prepare(
        `SELECT i.id, i.number, i.issue_date, i.due_date, i.description, i.amount_paise, i.status, i.paid_on, i.method, i.emailed_at, i.tax_mode, i.tax_paise,
           c.id AS client_id, c.name AS client_name, c.business AS client_business
         FROM invoices i JOIN clients c ON c.id = i.client_id
         ${overdue ? "WHERE i.status = 'sent' AND i.due_date < date('now')" : INV_STATUS.includes(status) ? 'WHERE i.status = ?1' : ''}
         ORDER BY i.id DESC LIMIT 500`
      ).bind(...(INV_STATUS.includes(status) && !overdue ? [status] : [])).all();
      return { invoices: results };
    }
    case 'GET /invoices/:id': {
      const [inv, settings] = await Promise.all([invoiceRow(env, id), readSettings(env)]);
      if (!inv) throw new HttpError(404, 'Not found.');
      return { invoice: inv, settings, mail: mailReady(env) };
    }
    case 'GET /activity': {
      const { results } = await env.DB.prepare(
        `SELECT l.id, l.created_at, l.action, l.entity, l.entity_id, l.detail, a.email,
           CASE l.entity WHEN 'lead' THEN (SELECT name FROM leads WHERE id = l.entity_id)
                         WHEN 'client' THEN (SELECT name FROM clients WHERE id = l.entity_id)
                         WHEN 'invoice' THEN (SELECT number FROM invoices WHERE id = l.entity_id) END AS name
         FROM audit_log l LEFT JOIN admin_users a ON a.id = l.user_id ORDER BY l.id DESC LIMIT 300`).all();
      return { activity: results };
    }
  }
  throw new HttpError(404, 'Not found.');
}

async function doLogin(request, env, ctx) {
  if (!sameOrigin(request)) throw new HttpError(403, 'Forbidden.');
  const b = await readJson(request, 2048);
  const email = clean(b.email, 120).toLowerCase();
  const password = String(b.password || '').slice(0, 200);
  if (!email || !password) throw new HttpError(400, 'Enter email and password.');
  const { token } = await login(env, await ipHash(request, env), email, password, request.headers.get('User-Agent'), (p) => ctx.waitUntil(p));
  return json({ ok: true, email, idle: SESSION_IDLE_MIN }, 200, { 'Set-Cookie': sessionCookie(token) });
}

// Everything the home screen needs in ONE round trip to the database.
async function dashboard(env) {
  const today = istDay();
  const from30 = istDay(new Date(Date.now() - 29 * 864e5));
  const q = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  const r = await env.DB.batch([
    q(`SELECT SUM(status='new') AS new, SUM(status IN ('contacted','quoted')) AS open,
         SUM(created_at > datetime('now','-30 days')) AS last30, SUM(status='won' AND updated_at > datetime('now','-30 days')) AS won30
       FROM leads`),
    q(`SELECT SUM(stage IN ('onboarding','design','build')) AS in_progress, SUM(stage='live') AS live,
         COALESCE(SUM(CASE WHEN plan='managed' AND stage IN ('build','live') THEN monthly_fee_paise END),0) AS mrr_paise FROM clients`),
    q(`SELECT COALESCE(SUM(CASE WHEN status='sent' THEN amount_paise END),0) AS unpaid_paise,
         COALESCE(SUM(CASE WHEN status='paid' AND paid_on >= date('now','start of month') THEN amount_paise END),0) AS paid_month_paise FROM invoices`),
    q(`SELECT COUNT(*) AS n, COALESCE(SUM(amount_paise),0) AS paise FROM invoices WHERE status='sent' AND due_date < date('now')`),
    q('SELECT id, ref, created_at, name, need, status FROM leads ORDER BY id DESC LIMIT 6'),
    q("SELECT i.id, i.number, i.due_date, i.amount_paise, c.id AS client_id, c.name AS client_name FROM invoices i JOIN clients c ON c.id = i.client_id WHERE i.status = 'sent' ORDER BY i.due_date LIMIT 5"),
    q('SELECT day, COUNT(*) AS views, COUNT(DISTINCT visitor) AS visitors FROM pageviews WHERE day >= ?1 GROUP BY day', from30),
    q("SELECT date(created_at,'+330 minutes') AS day, COUNT(*) AS n FROM leads WHERE created_at >= datetime(?1,'-330 minutes') GROUP BY day", from30),
    q("SELECT COUNT(DISTINCT visitor) AS n FROM pageviews WHERE last_seen > datetime('now','-75 seconds')"),
    q('SELECT COUNT(*) AS views, COUNT(DISTINCT visitor) AS visitors FROM pageviews WHERE day = ?1', today),
    q('SELECT path, COUNT(*) AS views FROM pageviews WHERE day >= ?1 GROUP BY path ORDER BY views DESC LIMIT 5', from30),
    // 11: open enquiries by follow-up day (no date set = reply due the day after it came in)
    q(`SELECT due, COUNT(*) AS n FROM (SELECT COALESCE(follow_up_on, date(created_at,'+330 minutes','+1 day')) AS due FROM leads
        WHERE status IN ('new','contacted','quoted')) GROUP BY due`),
    // 12: the follow-ups to do first
    q(`SELECT id, ref, name, status, need, COALESCE(follow_up_on, date(created_at,'+330 minutes','+1 day')) AS due, follow_up_on IS NOT NULL AS planned
        FROM leads WHERE status IN ('new','contacted','quoted') ORDER BY due, id LIMIT 8`),
    // 13: how long open enquiries have been waiting
    q(`SELECT CASE WHEN d < 2 THEN 0 WHEN d < 4 THEN 1 WHEN d < 8 THEN 2 WHEN d < 15 THEN 3 ELSE 4 END AS b, COUNT(*) AS n
        FROM (SELECT julianday('now') - julianday(created_at) AS d FROM leads WHERE status IN ('new','contacted','quoted')) GROUP BY b`),
    // 14: pipeline, last 90 days
    q("SELECT status, COUNT(*) AS n FROM leads WHERE created_at > datetime('now','-90 days') GROUP BY status"),
    // 15–16: money per month, last 6 months (billed by issue date, received by paid date)
    q("SELECT substr(issue_date,1,7) AS m, SUM(amount_paise) AS p FROM invoices WHERE status != 'cancelled' AND issue_date >= date('now','start of month','-5 months') GROUP BY m"),
    q("SELECT substr(paid_on,1,7) AS m, SUM(amount_paise) AS p FROM invoices WHERE status = 'paid' AND paid_on >= date('now','start of month','-5 months') GROUP BY m"),
    // 17: unpaid invoices by how late they are
    q(`SELECT CASE WHEN due_date >= date('now') THEN 0 WHEN due_date >= date('now','-30 days') THEN 1 WHEN due_date >= date('now','-60 days') THEN 2 ELSE 3 END AS b,
        COUNT(*) AS n, SUM(amount_paise) AS p FROM invoices WHERE status = 'sent' GROUP BY b`),
    // 18: hours until the first status change, last 90 days
    q(`SELECT AVG((julianday(a.first) - julianday(l.created_at)) * 24) AS h, COUNT(*) AS n FROM leads l
        JOIN (SELECT entity_id, MIN(created_at) AS first FROM audit_log WHERE action = 'lead.status' AND entity = 'lead' GROUP BY entity_id) a ON a.entity_id = l.id
        WHERE l.created_at > datetime('now','-90 days')`),
    // 19: what people ask for, last 90 days
    q("SELECT need, COUNT(*) AS n FROM leads WHERE created_at > datetime('now','-90 days') GROUP BY need ORDER BY n DESC"),
  ]);
  const one = (i) => r[i].results[0] || {};
  const all = (i) => r[i].results;
  return {
    leads: one(0), clients: one(1), money: one(2), overdue: one(3), recent: all(4), due: all(5),
    traffic: { series: fillDays(from30, 30, all(6), all(7)), live: one(8).n || 0, today: one(9), pages: all(10) },
    followups: { byDay: all(11), next: all(12), today }, ageing: all(13), pipeline: Object.fromEntries(all(14).map((x) => [x.status, x.n])),
    revenue: months6(all(15), all(16)), receivables: all(17), response: one(18), needs: all(19),
  };
}

// The last six months (oldest first), with billed and received amounts in paise.
function months6(billed, paid) {
  const b = Object.fromEntries(billed.map((r) => [r.m, r.p])), p = Object.fromEntries(paid.map((r) => [r.m, r.p]));
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1));
    const m = d.toISOString().slice(0, 7);
    return { m, billed: b[m] || 0, paid: p[m] || 0 };
  });
}

// Visitor analytics for the last `days` days (IST), compared with the period before.
const ANALYTICS_CACHE = new Map();
const SEARCH = /google|bing|duckduckgo|yahoo|yandex|ecosia|baidu|brave/i;
const SOCIAL = /facebook|instagram|whatsapp|t\.co|twitter|x\.com|linkedin|youtube|pinterest|reddit|telegram|threads/i;
const AI = /chatgpt|openai|perplexity|gemini|claude|copilot/i;
// Group sources into the few channels a business owner thinks in.
function channels(rows) {
  const out = { Search: 0, Social: 0, 'AI assistants': 0, 'Other websites': 0, Direct: 0 };
  for (const r of rows) {
    const k = String(r.k || '');
    const c = k === 'Direct' ? 'Direct' : AI.test(k) ? 'AI assistants' : SEARCH.test(k) ? 'Search' : SOCIAL.test(k) ? 'Social' : 'Other websites';
    out[c] += r.visitors;
  }
  return Object.entries(out).map(([k, visitors]) => ({ k, visitors, views: visitors })).filter((x) => x.visitors).sort((a, b) => b.visitors - a.visitors);
}

async function analytics(env, days) {
  const start = istDay(new Date(Date.now() - (days - 1) * 864e5));
  const prev = istDay(new Date(Date.now() - (2 * days - 1) * 864e5));
  const q = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  const sessions = (cond) => `SELECT COUNT(*) AS sessions, COALESCE(SUM(v = 1),0) AS bounced, COALESCE(AVG(sec),0) AS avg_sec FROM
      (SELECT session, COUNT(*) AS v, SUM(seconds) AS sec FROM pageviews WHERE ${cond} GROUP BY session)`;
  const top = (col, limit = 8) => q(`SELECT ${col} AS k, COUNT(*) AS views, COUNT(DISTINCT visitor) AS visitors FROM pageviews WHERE day >= ?1 GROUP BY k ORDER BY visitors DESC, views DESC LIMIT ${limit}`, start);
  const r = await env.DB.batch([
    q('SELECT day, COUNT(*) AS views, COUNT(DISTINCT visitor) AS visitors FROM pageviews WHERE day >= ?1 GROUP BY day', start),
    q("SELECT date(created_at,'+330 minutes') AS day, COUNT(*) AS n FROM leads WHERE created_at >= datetime(?1,'-330 minutes') GROUP BY day", start),
    q(sessions('day >= ?1'), start),
    q(sessions('day >= ?1 AND day < ?2'), prev, start),
    q('SELECT COUNT(*) AS views, (SELECT COALESCE(SUM(c),0) FROM (SELECT COUNT(DISTINCT visitor) AS c FROM pageviews WHERE day >= ?1 AND day < ?2 GROUP BY day)) AS visitors FROM pageviews WHERE day >= ?1 AND day < ?2', prev, start),
    q("SELECT COUNT(*) AS n FROM leads WHERE created_at >= datetime(?1,'-330 minutes') AND created_at < datetime(?2,'-330 minutes')", prev, start),
    top('path'),
    top("COALESCE(source, ref, 'Direct')", 40),
    top("COALESCE(country, '??')"),
    top("COALESCE(city, 'Unknown')"),
    top('device', 3),
    top('browser', 6),
    top('os', 6),
    // Busiest times: visits by IST weekday (0 = Sunday) and hour.
    q("SELECT CAST(strftime('%w', created_at, '+330 minutes') AS INTEGER) AS dow, CAST(strftime('%H', created_at, '+330 minutes') AS INTEGER) AS hr, COUNT(*) AS n FROM pageviews WHERE day >= ?1 GROUP BY dow, hr", start),
    // How long people stayed on a page.
    q(`SELECT CASE WHEN seconds < 10 THEN 0 WHEN seconds < 30 THEN 1 WHEN seconds < 60 THEN 2 WHEN seconds < 180 THEN 3 ELSE 4 END AS b, COUNT(*) AS n FROM pageviews WHERE day >= ?1 GROUP BY b`, start),
    // Pages with average time, and first page of each visit.
    q('SELECT path AS k, COUNT(*) AS views, COUNT(DISTINCT visitor) AS visitors, CAST(AVG(seconds) AS INTEGER) AS avg_sec FROM pageviews WHERE day >= ?1 GROUP BY path ORDER BY views DESC LIMIT 10', start),
    q('SELECT AVG(v) AS pps FROM (SELECT COUNT(*) AS v FROM pageviews WHERE day >= ?1 GROUP BY session)', start),
    q('SELECT name, COUNT(*) AS n FROM events WHERE day >= ?1 GROUP BY name', start),
    q('SELECT name, COUNT(*) AS n FROM events WHERE day >= ?1 AND day < ?2 GROUP BY name', prev, start),
  ]);
  const all = (i) => r[i].results;
  const series = fillDays(start, days, all(0), all(1));
  const cur = r[2].results[0];
  const was = r[3].results[0];
  return {
    days, start, series,
    totals: {
      visitors: series.reduce((a, d) => a + d.visitors, 0), views: series.reduce((a, d) => a + d.views, 0),
      leads: series.reduce((a, d) => a + d.leads, 0), sessions: cur.sessions, bounced: cur.bounced, avg_sec: Math.round(cur.avg_sec),
    },
    previous: { visitors: r[4].results[0].visitors, views: r[4].results[0].views, leads: r[5].results[0].n, sessions: was.sessions, bounced: was.bounced, avg_sec: Math.round(was.avg_sec) },
    hours: all(13), timeBuckets: all(14), pageTimes: all(15), pagesPerSession: Math.round((r[16].results[0]?.pps || 0) * 10) / 10,
    channels: channels(all(7)),
    pages: all(6), sources: all(7), countries: all(8), cities: all(9), devices: all(10), browsers: all(11), os: all(12),
    events: Object.fromEntries(all(17).map((e) => [e.name, e.n])), eventsPrev: Object.fromEntries(all(18).map((e) => [e.name, e.n])),
  };
}

// Who is on the site right now (seen in the last 75 seconds) and what they are reading.
async function live(env) {
  const { results } = await env.DB.prepare(
    `SELECT path, country, city, device, browser, seconds, created_at, COALESCE(source, ref, 'Direct') AS src, visitor FROM pageviews
     WHERE last_seen > datetime('now','-75 seconds') ORDER BY last_seen DESC LIMIT 100`
  ).all();
  const seen = new Set();
  const people = [];
  for (const p of results) { if (seen.has(p.visitor)) continue; seen.add(p.visitor); const { visitor, ...rest } = p; people.push(rest); }
  return { count: people.length, people: people.slice(0, 25) };
}

// One row per day, including days with no visits, so the chart has no gaps.
function fillDays(start, days, traffic, leads) {
  const t = Object.fromEntries(traffic.map((d) => [d.day, d]));
  const l = Object.fromEntries(leads.map((d) => [d.day, d.n]));
  const out = [];
  for (let i = 0; i < days; i++) {
    const day = istDay(new Date(Date.parse(start + 'T00:00:00Z') - 330 * 60000 + i * 864e5 + 60000));
    out.push({ day, visitors: t[day]?.visitors || 0, views: t[day]?.views || 0, leads: l[day] || 0 });
  }
  return out;
}

function clientFields(b, creating) {
  const str = (k, max) => clean(b[k], max) || null;
  const name = clean(b.name, 80);
  if (name.length < 2) throw new HttpError(400, 'Name is required.');
  const email = str('email', 120);
  if (email && !EMAIL_RE.test(email)) throw new HttpError(400, 'Email doesn’t look right.');
  const plan = ['build', 'managed'].includes(b.plan) ? b.plan : null;
  if (!plan) throw new HttpError(400, 'Choose a plan.');
  const stage = STAGES.includes(b.stage) ? b.stage : creating ? 'onboarding' : null;
  if (!stage) throw new HttpError(400, 'Invalid stage.');
  const day = Math.min(28, Math.max(1, parseInt(b.billing_day, 10) || 1));
  return {
    name, email, plan, stage, billing_day: day,
    business: str('business', 120), phone: str('phone', 20), city: str('city', 60), domain: str('domain', 120), notes: str('notes', 4000),
    setup_fee_paise: rupeesToPaise(b.setup_fee), monthly_fee_paise: rupeesToPaise(b.monthly_fee),
    gstin: gstinOf(b.gstin), state: STATE_NAMES.includes(b.state) ? b.state : null,
  };
}

function gstinOf(v) {
  const g = clean(v, 20).toUpperCase().replace(/\s/g, '');
  if (!g) return null;
  if (!GSTIN_RE.test(g)) throw new HttpError(400, 'Client GSTIN should be 15 characters, like 08ABCDE1234F1Z5.');
  return g;
}

function rupeesToPaise(v) {
  const n = Number(String(v ?? '').replace(/[,₹\s]/g, ''));
  if (!Number.isFinite(n) || n < 0 || n > 1000000) return 0;
  return Math.round(n * 100);
}

const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

// Invoice numbers look like INV-202612-0007. The last part counts up by one across all invoices.
// It is worked out inside the INSERT itself, so two invoices can't get the same number and none is skipped.
const NUMBER_SEQ = 'CAST(substr(number, 12) AS INTEGER)';
function insertInvoice(env, { clientId, issue, due, period = null, description, lines, t, taxMode, sac, billGstin, supply, notes }) {
  return env.DB.prepare(
    `INSERT INTO invoices (number, client_id, issue_date, due_date, period, description, amount_paise, items, tax_mode, gst_rate, subtotal_paise, discount_paise, tax_paise, sac, bill_gstin, place_of_supply, notes)
     VALUES (?1 || printf('%04d', (SELECT COALESCE(MAX(${NUMBER_SEQ}), 0) + 1 FROM invoices)), ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
     ON CONFLICT (client_id, period) DO NOTHING RETURNING id`
  ).bind(`INV-${issue.slice(0, 4)}${issue.slice(5, 7)}-`, clientId, issue, due, period, description, t.total, JSON.stringify(lines), taxMode, t.rate, t.subtotal, t.discount, t.tax, sac, billGstin, supply, notes);
}

function toCsv(rows) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  // Prefix cells that start with = + - @ so spreadsheets don't run them as formulas (CSV injection)
  const cell = (v) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
}

function invoiceRow(env, id) {
  return env.DB.prepare(
    `SELECT i.id, i.number, i.issue_date, i.due_date, i.period, i.description, i.amount_paise, i.status, i.paid_on, i.method, i.emailed_at, i.emailed_to,
       i.items, i.tax_mode, i.gst_rate, i.subtotal_paise, i.discount_paise, i.tax_paise, i.sac, i.bill_gstin, i.place_of_supply, i.notes,
       c.id AS client_id, c.name AS client_name, c.business AS client_business, c.phone AS client_phone, c.email AS client_email,
       c.city AS client_city, c.domain AS client_domain, c.state AS client_state
     FROM invoices i JOIN clients c ON c.id = i.client_id WHERE i.id = ?1`
  ).bind(id).first();
}

// "Chrome on Android" from a user-agent string (shown in Settings → Security).
function deviceName(ua = '') {
  ua = String(ua || '');
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'unknown device';
  return `${browser} on ${os}`;
}
