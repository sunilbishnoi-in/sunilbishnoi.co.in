// POST /api/lead — validate, store in D1, email via ZeptoMail.
//
// Bindings / variables (Cloudflare Pages → Settings). Secrets marked *.
//   DB                 D1 binding to "sb-leads"                     (required)
//   IP_SALT *          random string used to hash IPs               (required)
//   ZEPTOMAIL_TOKEN *  ZeptoMail "Send Mail" token                  ┐ needed for
//   MAIL_FROM          verified sender, e.g. hello@sunilbishnoi.co.in │ email
//   LEAD_NOTIFY_TO     where new-enquiry alerts go                  ┘
//   MAIL_FROM_NAME     default "Sunil Bishnoi"
//   ZEPTO_HOST         default "api.zeptomail.in" (India region)
//   TURNSTILE_SECRET * when set, a Turnstile token is required

import { ownerAlert, customerAck, sendZepto } from '../../lib/emails.js';

const BUSINESS_TYPES = new Set([
  'Food stall, cafe or restaurant', 'Clinic or doctor', 'Shop or retail',
  'Salon, gym or coaching', 'Company or manufacturer', 'Something else',
]);
const PLANS = new Set(['not-sure', 'build', 'managed']);
const MAX = { name: 80, phone: 20, email: 120, business: 120, city: 60, type: 60, plan: 20, message: 2000, page: 120 };
const MAX_BODY = 8 * 1024;
const PER_IP_10MIN = 5;
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'-]{1,79}$/u;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });

// Strip control characters and bidi overrides, trim, cap length
const clean = (v, max) =>
  String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩]/g, '').trim().slice(0, max);

export async function onRequestPost({ request, env, waitUntil }) {
  // 1. Same-origin only. Browsers always send Origin on a cross-site or fetch POST.
  const origin = request.headers.get('Origin');
  if (!origin || new URL(origin).host !== new URL(request.url).host) return json({ ok: false, error: 'Forbidden.' }, 403);

  if (!env.DB || !env.IP_SALT) {
    console.error('lead: missing', !env.DB ? 'DB binding' : '', !env.IP_SALT ? 'IP_SALT' : '');
    return json({ ok: false, error: 'The form is not available right now. Please email hello@sunilbishnoi.co.in.' }, 503);
  }

  // 2. Parse, with a real size limit (Content-Length can lie)
  if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) return json({ ok: false, error: 'Unsupported request.' }, 415);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ ok: false, error: 'Request too large.' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ ok: false, error: 'Invalid request.' }, 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ ok: false, error: 'Invalid request.' }, 400);

  // Honeypot: pretend success to bots
  if (body.website) return json({ ok: true, ref: 'SB-000000' });

  // 3. Validate against allow-lists
  const lead = {};
  for (const k of Object.keys(MAX)) lead[k] = clean(body[k], MAX[k]);
  lead.phoneDigits = lead.phone.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  lead.email = lead.email.toLowerCase();

  if (!NAME_RE.test(lead.name)) return json({ ok: false, error: 'Please enter your name (letters only).', field: 'name' }, 422);
  if (!/^\d{10,13}$/.test(lead.phoneDigits)) return json({ ok: false, error: 'Please enter a 10-digit mobile number.', field: 'phone' }, 422);
  if (lead.email && !EMAIL_RE.test(lead.email)) return json({ ok: false, error: 'That email doesn’t look right.', field: 'email' }, 422);
  if (!BUSINESS_TYPES.has(lead.type)) return json({ ok: false, error: 'Please choose your type of business.', field: 'type' }, 422);
  if (!PLANS.has(lead.plan)) lead.plan = 'not-sure';
  if (!lead.page.startsWith('/')) lead.page = '/';

  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';

  // 4. Bot check
  if (env.TURNSTILE_SECRET) {
    const token = clean(body['cf-turnstile-response'], 2048);
    if (!token) return json({ ok: false, error: 'Please complete the “I’m human” check.' }, 422);
    const fd = new FormData();
    fd.append('secret', env.TURNSTILE_SECRET);
    fd.append('response', token);
    fd.append('remoteip', ip);
    const v = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: fd }).then((r) => r.json()).catch(() => ({}));
    if (!v.success) return json({ ok: false, error: 'The spam check failed. Please refresh the page and try again.' }, 403);
  }

  // 5. Rate limit by hashed IP; deduplicate repeat submissions from the same phone
  const ipHash = await sha256(`${env.IP_SALT}:${ip}`);
  const recent = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM leads WHERE ip_hash = ?1 AND created_at > datetime('now','-10 minutes')"
  ).bind(ipHash).first('n');
  if (recent >= PER_IP_10MIN) return json({ ok: false, error: 'Too many requests. Please try again in a few minutes.' }, 429);

  const dup = await env.DB.prepare(
    "SELECT ref FROM leads WHERE phone_digits = ?1 AND created_at > datetime('now','-30 minutes') ORDER BY id DESC LIMIT 1"
  ).bind(lead.phoneDigits).first('ref');
  if (dup) return json({ ok: true, ref: dup, duplicate: true });

  // 6. Store. ref is computed inside the same statement so it can't collide.
  const row = await env.DB.prepare(
    `INSERT INTO leads (name, phone, phone_digits, email, business, city, type, plan, message, page, ip_hash, country)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
     RETURNING id, created_at`
  ).bind(
    lead.name, lead.phone, lead.phoneDigits, lead.email || null, lead.business || null, lead.city || null,
    lead.type, lead.plan, lead.message || null, lead.page, ipHash, request.cf?.country || null
  ).first();

  const ref = `SB-${row.created_at.slice(2, 4)}${row.created_at.slice(5, 7)}-${String(row.id).padStart(4, '0')}`;
  await env.DB.prepare('UPDATE leads SET ref = ?1 WHERE id = ?2').bind(ref, row.id).run();

  // 7. Emails + housekeeping after the response (visitor doesn't wait)
  waitUntil(afterSave(env, { ...lead, id: row.id, ref, receivedAt: istTime(row.created_at) }, new URL(request.url).host));

  return json({ ok: true, ref });
}

export const onRequest = () => json({ ok: false, error: 'Method not allowed.' }, 405);

async function afterSave(env, lead, host) {
  let status = 'skipped';
  try {
    if (env.ZEPTOMAIL_TOKEN && env.MAIL_FROM && env.LEAD_NOTIFY_TO) {
      const a = ownerAlert(lead);
      await sendZepto(env, { to: env.LEAD_NOTIFY_TO, subject: a.subject, html: a.html, text: a.text, replyTo: lead.email ? { address: lead.email, name: lead.name } : null });
      status = 'alert-sent';
      if (lead.email) {
        const c = customerAck(lead, host);
        await sendZepto(env, { to: lead.email, toName: lead.name, subject: c.subject, html: c.html, text: c.text, replyTo: { address: env.LEAD_NOTIFY_TO, name: env.MAIL_FROM_NAME || 'Sunil Bishnoi' } });
        status = 'both-sent';
      }
    } else {
      console.warn('lead: email skipped — set ZEPTOMAIL_TOKEN, MAIL_FROM and LEAD_NOTIFY_TO');
    }
  } catch (e) {
    status = 'failed';
    console.error('lead: email failed', lead.ref, e.message);
  }
  await env.DB.prepare('UPDATE leads SET mail_status = ?1 WHERE id = ?2').bind(status, lead.id).run();
  // Retention promised in the privacy policy: drop old enquiries that never became clients
  await env.DB.prepare("DELETE FROM leads WHERE status IN ('new','contacted','lost') AND created_at < datetime('now','-12 months')").run();
}

async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function istTime(utc) {
  return new Date(utc.replace(' ', 'T') + 'Z').toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) + ' IST';
}
