// POST /api/lead — saves an enquiry to D1 and emails it via Zoho Mail.
//
// Bindings / env vars (Cloudflare Pages → Settings):
//   DB                    D1 database binding (required)
//   TURNSTILE_SECRET      Turnstile secret key (optional; when set, token is required)
//   ZOHO_CLIENT_ID        Zoho API console client id      ┐
//   ZOHO_CLIENT_SECRET    Zoho API console client secret  │ all four needed
//   ZOHO_REFRESH_TOKEN    scope ZohoMail.messages.CREATE  │ for email alerts
//   ZOHO_ACCOUNT_ID       Zoho Mail account id            ┘
//   ZOHO_FROM             sender, e.g. hello@sunilbishnoi.co.in
//   LEAD_NOTIFY_TO        where alerts go (defaults to ZOHO_FROM)
//   ZOHO_DC               Zoho data centre domain suffix, default "in" (zoho.in)

const MAX = { name: 80, phone: 20, email: 120, business: 120, city: 60, type: 60, plan: 20, message: 2000, page: 200 };
const PLANS = new Set(['not-sure', 'build', 'managed']);
const RATE_LIMIT = 5; // submissions per IP per 10 minutes

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function onRequestPost({ request, env, waitUntil }) {
  // Same-origin only (blocks other sites posting to our API)
  const origin = request.headers.get('Origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return json({ ok: false, error: 'Forbidden' }, 403);

  if (!env.DB) {
    console.error('lead: D1 binding "DB" is missing');
    return json({ ok: false, error: 'Server not configured. Please email us directly.' }, 500);
  }

  let body;
  try {
    const ct = request.headers.get('Content-Type') || '';
    if (!ct.includes('application/json')) return json({ ok: false, error: 'Invalid request' }, 415);
    if (Number(request.headers.get('Content-Length') || 0) > 10_000) return json({ ok: false, error: 'Too large' }, 413);
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'Invalid request' }, 400);
  }

  // Honeypot: bots fill hidden "website" field — pretend success
  if (body.website) return json({ ok: true });

  const lead = {};
  for (const k of Object.keys(MAX)) lead[k] = clean(body[k], MAX[k]);
  const phoneDigits = lead.phone.replace(/\D/g, '');

  if (lead.name.length < 2) return json({ ok: false, error: 'Kripya apna naam likhein.' }, 422);
  if (phoneDigits.length < 10 || phoneDigits.length > 13) return json({ ok: false, error: 'Kripya sahi phone number likhein.' }, 422);
  if (lead.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(lead.email)) return json({ ok: false, error: 'Email sahi nahi hai.' }, 422);
  if (!lead.type) return json({ ok: false, error: 'Kripya business type chunein.' }, 422);
  if (!PLANS.has(lead.plan)) lead.plan = 'not-sure';

  const ip = request.headers.get('CF-Connecting-IP') || '0.0.0.0';

  // Turnstile (only enforced when the secret is configured)
  if (env.TURNSTILE_SECRET) {
    const token = clean(body['cf-turnstile-response'], 2048);
    if (!token) return json({ ok: false, error: 'Kripya "I am human" check complete karein.' }, 422);
    const fd = new FormData();
    fd.append('secret', env.TURNSTILE_SECRET);
    fd.append('response', token);
    fd.append('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: fd });
    const out = await r.json().catch(() => ({}));
    if (!out.success) return json({ ok: false, error: 'Spam check fail hua. Page refresh karke dobara try karein.' }, 403);
  }

  // Rate limit per IP (hashed, we don't store raw IPs)
  const ipHash = await sha256(ip + (env.IP_SALT || 'sb-salt'));
  const { recent } = await env.DB
    .prepare("SELECT COUNT(*) AS recent FROM leads WHERE ip_hash = ?1 AND created_at > datetime('now', '-10 minutes')")
    .bind(ipHash)
    .first();
  if (recent >= RATE_LIMIT) return json({ ok: false, error: 'Bahut saari requests. Thodi der baad try karein.' }, 429);

  const ua = clean(request.headers.get('User-Agent'), 300);
  const country = request.cf?.country || '';
  const res = await env.DB
    .prepare(`INSERT INTO leads (name, phone, email, business, city, type, plan, message, page, ip_hash, country, user_agent)
              VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`)
    .bind(lead.name, lead.phone, lead.email, lead.business, lead.city, lead.type, lead.plan, lead.message, lead.page, ipHash, country, ua)
    .run();
  const id = res.meta?.last_row_id;

  // Email alert in the background — the visitor doesn't wait for Zoho
  waitUntil(notify(env, { ...lead, id, country }).catch((e) => console.error('lead: zoho notify failed', e?.message || e)));

  return json({ ok: true, id });
}

export const onRequest = () => json({ ok: false, error: 'Method not allowed' }, 405);

async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function notify(env, lead) {
  const need = ['ZOHO_CLIENT_ID', 'ZOHO_CLIENT_SECRET', 'ZOHO_REFRESH_TOKEN', 'ZOHO_ACCOUNT_ID', 'ZOHO_FROM'];
  const missing = need.filter((k) => !env[k]);
  if (missing.length) {
    console.warn('lead: email alert skipped, missing env:', missing.join(', '));
    return;
  }
  const dc = env.ZOHO_DC || 'in';

  const tokenRes = await fetch(`https://accounts.zoho.${dc}/oauth/v2/token`, {
    method: 'POST',
    body: new URLSearchParams({
      refresh_token: env.ZOHO_REFRESH_TOKEN,
      client_id: env.ZOHO_CLIENT_ID,
      client_secret: env.ZOHO_CLIENT_SECRET,
      grant_type: 'refresh_token',
    }),
  });
  const tok = await tokenRes.json();
  if (!tok.access_token) throw new Error('Zoho token refresh failed: ' + JSON.stringify(tok));

  const rows = [
    ['Name', lead.name], ['Phone', lead.phone], ['Email', lead.email], ['Business', lead.business],
    ['City', lead.city], ['Type', lead.type], ['Plan', lead.plan], ['Message', lead.message],
    ['Page', lead.page], ['Country', lead.country], ['Lead #', String(lead.id ?? '')],
  ].filter(([, v]) => v);
  const waNum = lead.phone.replace(/\D/g, '').replace(/^0+/, '');
  const wa = `https://wa.me/${waNum.length === 10 ? '91' + waNum : waNum}`;
  const html = `<h2>New website lead 🎉</h2>
<table cellpadding="6" style="border-collapse:collapse;font-family:Arial,sans-serif">
${rows.map(([k, v]) => `<tr><td style="color:#64748b">${k}</td><td><b>${esc(v).replace(/\n/g, '<br>')}</b></td></tr>`).join('')}
</table>
<p><a href="${wa}">Reply on WhatsApp →</a></p>`;

  const sendRes = await fetch(`https://mail.zoho.${dc}/api/accounts/${env.ZOHO_ACCOUNT_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Zoho-oauthtoken ${tok.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fromAddress: env.ZOHO_FROM,
      toAddress: env.LEAD_NOTIFY_TO || env.ZOHO_FROM,
      subject: `New lead: ${lead.name} — ${lead.type}${lead.city ? ' (' + lead.city + ')' : ''}`,
      content: html,
      mailFormat: 'html',
    }),
  });
  if (!sendRes.ok) throw new Error(`Zoho send failed ${sendRes.status}: ${await sendRes.text()}`);
}
