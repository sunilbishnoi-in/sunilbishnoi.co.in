// POST /api/t — first-party, cookie-free visitor analytics.
// Body (JSON, ≤1 KB): { t: 'pv'|'hb'|'ev', pid, sid, path, ref, src, n, s }
//   pv = page view, hb = heartbeat (still on the page, s = seconds), ev = click event (n = name)
// Privacy: no cookies, no IP stored. The visitor id is a salted hash that changes every IST day.
import { sha256Hex, sameOrigin } from '../../lib/http.js';
import { istDay } from '../../lib/time.js';
import { PAGE_RE } from '../../lib/pages.js'; // only real public pages are counted

const HEX16 = /^[0-9a-f]{16}$/;
const EVENTS = new Set(['whatsapp', 'call', 'email', 'quote_click', 'form_start', 'form_submit']);
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|monitor|curl|wget|python|scrapy|httpclient|axios|node-fetch|go-http|java\//i;
const noContent = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env, waitUntil }) {
  // Always answer fast with 204; nothing a visitor sends can make this endpoint talk back.
  if (!env.DB || !env.IP_SALT || !sameOrigin(request)) return noContent();
  const ua = request.headers.get('User-Agent') || '';
  if (!ua || BOT.test(ua) || request.headers.get('Sec-Purpose')?.includes('prefetch')) return noContent();
  const raw = await request.text();
  if (raw.length > 1024) return noContent();
  let b;
  try { b = JSON.parse(raw); } catch { return noContent(); }
  if (!b || typeof b !== 'object' || !HEX16.test(b.pid) || !HEX16.test(b.sid)) return noContent();
  const path = String(b.path || '');
  if (!PAGE_RE.test(path)) return noContent();

  const day = istDay();
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const visitor = (await sha256Hex(`${env.IP_SALT}|${day}|${ip}|${ua}`)).slice(0, 16);
  const ipd = (await sha256Hex(`${env.IP_SALT}|ip|${day}|${ip}`)).slice(0, 16);
  waitUntil(record(env, b, { day, visitor, ipd, path, ua, cf: request.cf || {}, host: new URL(request.url).host }).catch((e) => console.error('analytics', e.message)));
  return noContent();
}
export const onRequest = () => new Response(null, { status: 405 });

async function record(env, b, { day, visitor, ipd, path, ua, cf, host }) {
  if (b.t === 'hb') {
    const s = Math.min(7200, Math.max(0, Math.round(Number(b.s) || 0)));
    // Only the same visitor can extend their own page view.
    await env.DB.prepare("UPDATE pageviews SET last_seen = datetime('now'), seconds = MAX(seconds, ?1) WHERE pid = ?2 AND visitor = ?3")
      .bind(s, b.pid, visitor).run();
    return;
  }
  if (b.t === 'ev') {
    if (!EVENTS.has(b.n)) return;
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM events WHERE visitor = ?1 AND day = ?2').bind(visitor, day).first('n');
    if (n >= 100) return;
    await env.DB.prepare('INSERT INTO events (day, visitor, name, path) VALUES (?1, ?2, ?3, ?4)').bind(day, visitor, b.n, path).run();
    return;
  }
  if (b.t !== 'pv') return;
  // Flood guards: per visitor and per network (changing the browser name doesn't get around the second one).
  const [v, i] = await env.DB.batch([
    env.DB.prepare('SELECT COUNT(*) AS n FROM pageviews WHERE visitor = ?1 AND day = ?2').bind(visitor, day),
    env.DB.prepare('SELECT COUNT(*) AS n FROM pageviews WHERE ipd = ?1 AND day = ?2').bind(ipd, day),
  ]);
  if (v.results[0].n >= 300 || i.results[0].n >= 1500) return;

  let ref = null;
  try { const h = new URL(String(b.ref || '')).hostname.replace(/^www\./, ''); if (h && h !== host.replace(/^www\./, '')) ref = h.slice(0, 80); } catch { /* no referrer */ }
  const source = String(b.src || '').replace(/[^\w.-]/g, '').slice(0, 40) || null;
  await env.DB.prepare(
    `INSERT OR IGNORE INTO pageviews (pid, day, visitor, session, path, ref, source, country, city, device, browser, os, ipd)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`
  ).bind(b.pid, day, visitor, b.sid, path, ref, source, String(cf.country || '').slice(0, 2) || null, String(cf.city || '').slice(0, 60) || null,
    device(ua), browser(ua), os(ua), ipd).run();
  // Keep about 13 months of history.
  if (Math.random() < 0.01) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM pageviews WHERE created_at < datetime('now','-400 days')"),
      env.DB.prepare("DELETE FROM events WHERE created_at < datetime('now','-400 days')"),
    ]);
  }
}

const device = (ua) => (/iPad|Tablet|(Android(?!.*Mobile))/i.test(ua) ? 'tablet' : /Mobi|iPhone|Android/i.test(ua) ? 'mobile' : 'desktop');
const browser = (ua) => (/Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
  : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other');
const os = (ua) => (/Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Other');
