// Settings the owner can change from the admin panel (Settings page).
// Stored in D1 table `settings` as key → text. Anything not saved yet uses the default below,
// and the defaults match what the static website shows, so an empty table changes nothing.
import { SITE } from '../src/site.mjs';
import { HttpError } from './http.js';

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

// type: text | email | phone | digits | int | bool | link | gstin | upi | choice
export const FIELDS = {
  // Business details (invoices, emails)
  business_name: { type: 'text', max: 80, def: SITE.brand, required: true },
  tagline: { type: 'text', max: 80, def: 'Websites for businesses' },
  contact_email: { type: 'email', def: SITE.email, required: true },
  phone: { type: 'phone', def: '' },
  whatsapp: { type: 'digits', min: 10, max: 15, def: SITE.whatsapp || '' },
  address: { type: 'text', max: 200, def: SITE.region },
  // Invoices
  gstin: { type: 'gstin', def: SITE.billing?.gstin || '' },
  upi_id: { type: 'upi', def: SITE.billing?.upi || '' },
  bank_details: { type: 'text', max: 200, def: SITE.billing?.bank || '' },
  due_days: { type: 'int', min: 0, max: 90, def: '7' },
  invoice_note: { type: 'text', max: 300, def: 'Thank you for your business.' },
  // Website (applied to the live site within about a minute, no redeploy)
  banner_on: { type: 'bool', def: '0' },
  banner_text: { type: 'text', max: 140, def: '' },
  banner_link: { type: 'link', def: '' },
  banner_style: { type: 'choice', options: ['offer', 'dark', 'soft'], def: 'offer' },
  banner_cta: { type: 'text', max: 30, def: 'Find out more' },
  // Maintenance mode: visitors see a "back soon" page; you (logged in to the admin) still see the site.
  maintenance_on: { type: 'bool', def: '0' },
  maintenance_title: { type: 'text', max: 80, def: 'We’re making a few improvements' },
  maintenance_message: { type: 'text', max: 300, def: 'The website is being updated and will be back shortly. You can still reach me by email or WhatsApp.' },
  maintenance_until: { type: 'text', max: 60, def: '' },
  accepting_work: { type: 'bool', def: '1' },
  busy_message: { type: 'text', max: 200, def: 'I’m fully booked right now. Send your details anyway and I’ll reply with the next free date.' },
  reply_time: { type: 'text', max: 60, def: 'Within one business day (Monday to Saturday)', required: true },
  price_starter_build: { type: 'int', min: 0, max: 10000000, def: '4999' },
  price_business_build: { type: 'int', min: 0, max: 10000000, def: '14999' },
  price_advanced_build: { type: 'int', min: 0, max: 10000000, def: '49999' },
  price_starter_managed: { type: 'int', min: 0, max: 1000000, def: '999' },
  price_business_managed: { type: 'int', min: 0, max: 1000000, def: '1999' },
  price_advanced_managed: { type: 'int', min: 0, max: 1000000, def: '4999' },
  price_starter_setup: { type: 'int', min: 0, max: 1000000, def: '1999' },
  price_business_setup: { type: 'int', min: 0, max: 1000000, def: '4999' },
  // Emails
  alert_email: { type: 'email', def: '' }, // empty = the LEAD_NOTIFY_TO variable / contact email
  send_ack: { type: 'bool', def: '1' },
  invoice_cc_me: { type: 'bool', def: '1' },
};

export const DEFAULTS = Object.fromEntries(Object.entries(FIELDS).map(([k, f]) => [k, f.def]));

// Checks one value; returns the cleaned value or throws a message the owner can act on.
function check(key, raw) {
  const f = FIELDS[key];
  let v = String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  const label = key.replace(/_/g, ' ');
  if (!v) {
    if (f.required) throw new HttpError(400, `“${label}” can’t be empty.`);
    return f.type === 'bool' ? '0' : f.type === 'int' ? f.def : '';
  }
  switch (f.type) {
    case 'text': if (v.length > f.max) throw new HttpError(400, `“${label}” is too long (max ${f.max} characters).`); return v;
    case 'email': v = v.toLowerCase(); if (v.length > 120 || !EMAIL_RE.test(v)) throw new HttpError(400, `“${label}” isn’t a valid email address.`); return v;
    case 'phone': if (!/^\+?[\d\s-]{8,20}$/.test(v)) throw new HttpError(400, 'Phone: use digits, spaces or dashes (8–20).'); return v;
    case 'digits': {
      let d = v.replace(/\D/g, '');
      if (d.length === 10) d = '91' + d; // Indian mobile without country code
      if (d.length < f.min || d.length > f.max) throw new HttpError(400, 'WhatsApp: enter the mobile number with country code, e.g. 919876543210.');
      return d;
    }
    case 'int': {
      const n = Number(v.replace(/[,\s₹]/g, ''));
      if (!Number.isInteger(n) || n < f.min || n > f.max) throw new HttpError(400, `“${label}” must be a whole number from ${f.min} to ${f.max}.`);
      return String(n);
    }
    case 'bool': return v === '1' || v === 'true' || v === 'on' ? '1' : '0';
    case 'link': if (!(/^\/[^\s]*$/.test(v) || /^https:\/\/[^\s<>"]+$/.test(v)) || v.length > 200) throw new HttpError(400, 'Banner link must start with / (a page on this site) or https://'); return v;
    case 'gstin': v = v.toUpperCase(); if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v)) throw new HttpError(400, 'GSTIN should look like 08ABCDE1234F1Z5 (15 characters).'); return v;
    case 'choice': if (!f.options.includes(v)) throw new HttpError(400, `“${label}” must be one of: ${f.options.join(', ')}.`); return v;
    case 'upi': if (!/^[\w.-]{2,60}@[a-zA-Z]{2,30}$/.test(v)) throw new HttpError(400, 'UPI ID should look like name@okhdfc.'); return v;
  }
  return v;
}

export function validate(input) {
  const out = {};
  for (const [k, v] of Object.entries(input || {})) {
    if (!Object.hasOwn(FIELDS, k)) continue; // unknown keys are ignored, never stored
    out[k] = check(k, v);
  }
  if (out.banner_on === '1' && !(out.banner_text ?? '').trim()) throw new HttpError(400, 'Write the banner text, or turn the banner off.');
  return out;
}

export async function readSettings(env) {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  const s = { ...DEFAULTS };
  for (const r of results) if (Object.hasOwn(FIELDS, r.key)) s[r.key] = r.value;
  return s;
}

// Cached copy for the public website and the enquiry form: one database read per minute per data centre.
const CACHE_KEY = 'https://settings.internal/v1';
let mem = null;
export async function cachedSettings(env) {
  if (mem && Date.now() - mem.at < 60_000) return mem.s;
  const cache = globalThis.caches?.default;
  let s = null;
  if (cache) {
    const hit = await cache.match(CACHE_KEY).catch(() => null);
    if (hit) s = await hit.json().catch(() => null);
  }
  if (!s) {
    s = await readSettings(env);
    if (cache) await cache.put(CACHE_KEY, new Response(JSON.stringify(s), { headers: { 'Cache-Control': 'max-age=60', 'Content-Type': 'application/json' } })).catch(() => {});
  }
  mem = { at: Date.now(), s: { ...DEFAULTS, ...s } };
  return mem.s;
}

export async function forgetCachedSettings() {
  mem = null;
  await globalThis.caches?.default?.delete(CACHE_KEY).catch(() => {});
}

// Prices written inside plain text (page titles, FAQ answers, data for Google, llms.txt) are found by their
// default amount, so they follow the admin settings too. "₹4,999" and "₹4,999 a month" are different prices.
const byDefault = (keys) => Object.fromEntries(keys.map((k) => [DEFAULTS[k], k]));
const ONCE = byDefault(['price_starter_build', 'price_business_build', 'price_advanced_build']);
const MONTHLY = byDefault(['price_starter_managed', 'price_business_managed', 'price_advanced_managed']);
const PRICE_RE = /₹(\d+(?:,\d+)*)( (?:a|per) month|\/month)?/g;
const mapPrices = (text, fn) => String(text ?? '').replace(PRICE_RE, (all, n, per = '') => {
  const key = (per ? MONTHLY : ONCE)[n.replace(/,/g, '')];
  return key ? fn(key, `₹${n}`) + per : all;
});
export const currentPrices = (text, s) => mapPrices(text, (key) => rupees(s[key]));
// The same for JSON-LD, which also holds bare amounts: "price":"4999".
export const currentPricesLd = (json, s) => currentPrices(json, s)
  .replace(/"price":"(\d+)"/g, (all, n) => { const key = ONCE[n] || (MONTHLY[n] === 'price_starter_managed' && MONTHLY[n]); return key ? `"price":"${s[key]}"` : all; });
// Used at build time: wraps each price in the marker the edge rewrites.
export const markPrices = (html) => mapPrices(html, (key, shown) => `<span data-s="${key}">${shown}</span>`);

export const rupees = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
