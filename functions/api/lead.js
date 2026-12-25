// POST /api/lead — validate, store in D1, email via ZeptoMail.
//
// Bindings / variables (Cloudflare Pages → Settings). Secrets marked *.
//   DB                 D1 binding to "sb-leads"                     (required)
//   IP_SALT *          random string used to hash IPs               (required)
//   ZEPTOMAIL_TOKEN *  ZeptoMail "Send Mail" token                  ┐
//   MAIL_FROM          verified sender address                      │ needed for email
//   LEAD_NOTIFY_TO     where new-enquiry alerts go                  ┘
//   MAIL_FROM_NAME     default "Sunil Bishnoi"
//   ZEPTO_HOST         default "api.zeptomail.in"
//   TURNSTILE_SECRET * when set, a Turnstile token is required

import { sendLeadEmails } from '../../lib/emails.js';
import { cachedSettings } from '../../lib/settings.js';
import { json, clean, ipHash, sameOrigin, readJson } from '../../lib/http.js';
import { istDateTime } from '../../lib/time.js';
import { PAGE_RE } from '../../lib/pages.js';

const NEEDS = new Set(['new', 'redo', 'shop', 'care', 'system', 'unsure']);
const PLANS = new Set(['not-sure', 'build', 'managed']);
const MAX = { name: 80, phone: 20, email: 120, business: 120, city: 60, need: 10, plan: 20, message: 2000, page: 120 };
const PER_IP_10MIN = 5;
const TERMS_VERSION = '2026-12'; // which Terms of Service the visitor accepted
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'-]{1,79}$/u;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

export async function onRequestPost({ request, env, waitUntil }) {
  if (!sameOrigin(request)) return json({ ok: false, error: 'Forbidden.' }, 403);
  if (!env.DB || !env.IP_SALT) {
    console.error('lead: missing DB binding or IP_SALT');
    return json({ ok: false, error: 'The form is not available right now. Please email me instead.' }, 503);
  }

  let body;
  try { body = await readJson(request, 8 * 1024); } catch (e) { return json({ ok: false, error: e.message }, e.status || 400); }

  if (body.website) return json({ ok: true, ref: 'SB-0000-0000' }); // honeypot

  const lead = {};
  for (const k of Object.keys(MAX)) lead[k] = clean(body[k], MAX[k]);
  lead.phoneDigits = lead.phone.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  lead.email = lead.email.toLowerCase();

  if (!NAME_RE.test(lead.name)) return json({ ok: false, error: 'Please enter your name (letters only).', field: 'name' }, 422);
  if (!/^\d{10,13}$/.test(lead.phoneDigits)) return json({ ok: false, error: 'Please enter a 10-digit mobile number.', field: 'phone' }, 422);
  if (lead.email && !EMAIL_RE.test(lead.email)) return json({ ok: false, error: 'That email doesn’t look right.', field: 'email' }, 422);
  if (!NEEDS.has(lead.need)) return json({ ok: false, error: 'Please choose what you need.', field: 'need' }, 422);
  if (body.agree !== 'yes' && body.agree !== true) return json({ ok: false, error: 'Please accept the Terms of Service and Privacy Policy to continue.', field: 'agree' }, 422);
  if (!PLANS.has(lead.plan)) lead.plan = 'not-sure';
  if (!PAGE_RE.test(lead.page)) lead.page = '/';

  if (env.TURNSTILE_SECRET) {
    const fd = new FormData();
    fd.append('secret', env.TURNSTILE_SECRET);
    fd.append('response', clean(body['cf-turnstile-response'], 2048));
    fd.append('remoteip', request.headers.get('CF-Connecting-IP') || '');
    const v = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: fd }).then((r) => r.json()).catch(() => ({}));
    if (!v.success) return json({ ok: false, error: 'The spam check failed. Please refresh the page and try again.' }, 403);
  }

  try {
    const ipH = await ipHash(request, env);
    const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM leads WHERE ip_hash = ?1 AND created_at > datetime('now','-10 minutes')").bind(ipH).first('n');
    if (recent >= PER_IP_10MIN) return json({ ok: false, error: 'Too many requests. Please try again in a few minutes.' }, 429);

    // Only an accidental double submit (same phone AND same answers within 2 minutes) is merged.
    // Any real new enquiry, even from the same number, is saved and emailed.
    const dup = await env.DB.prepare(
      `SELECT ref FROM leads WHERE phone_digits = ?1 AND created_at > datetime('now','-2 minutes')
         AND email IS ?2 AND need = ?3 AND plan = ?4 AND message IS ?5 ORDER BY id DESC LIMIT 1`
    ).bind(lead.phoneDigits, lead.email || null, lead.need, lead.plan, lead.message || null).first('ref');
    if (dup) return json({ ok: true, ref: dup, duplicate: true });

    const row = await env.DB.prepare(
      `INSERT INTO leads (name, phone, phone_digits, email, business, city, need, plan, message, page, ip_hash, country, terms_version)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13) RETURNING id, created_at`
    ).bind(lead.name, lead.phone, lead.phoneDigits, lead.email || null, lead.business || null, lead.city || null,
      lead.need, lead.plan, lead.message || null, lead.page, ipH, request.cf?.country || null, TERMS_VERSION).first();

    const ref = `SB-${row.created_at.slice(2, 4)}${row.created_at.slice(5, 7)}-${String(row.id).padStart(4, '0')}`;
    await env.DB.prepare('UPDATE leads SET ref = ?1 WHERE id = ?2').bind(ref, row.id).run();
    waitUntil(afterSave(env, { ...lead, id: row.id, ref, receivedAt: istDateTime(row.created_at) + ' IST' }, new URL(request.url).host));
    return json({ ok: true, ref });
  } catch (e) {
    console.error('lead: db error', e.message);
    return json({ ok: false, error: 'Something went wrong on my side. Please try again, or email me.' }, 500);
  }
}

export const onRequest = () => json({ ok: false, error: 'Method not allowed.' }, 405);

async function afterSave(env, lead, host) {
  const st = await cachedSettings(env).catch(() => ({}));
  const { status, error } = await sendLeadEmails(env, lead, host, { alertEmail: st.alert_email, sendAck: st.send_ack !== '0' });
  if (error) console.error('lead: email problem', lead.ref, error);
  await env.DB.prepare('UPDATE leads SET mail_status = ?1, mail_error = ?2 WHERE id = ?3').bind(status, error, lead.id).run();
  await env.DB.prepare("DELETE FROM leads WHERE status IN ('new','contacted','quoted','lost') AND client_id IS NULL AND created_at < datetime('now','-12 months')").run();
}


