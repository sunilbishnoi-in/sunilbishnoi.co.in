// Applies the owner's Settings (Admin → Settings → Website) to the public pages at the edge,
// so prices, contact details and the banner change without a redeploy.
// Only HTML pages pass through here (see public/_routes.json); assets are served straight from the CDN.
import { cachedSettings, DEFAULTS, rupees } from '../lib/settings.js';

const HTML_PATHS = /^\/(index\.html)?$|^\/(privacy|terms|business-software)\/?(index\.html)?$/;

export async function onRequest(ctx) {
  const { request, env, next } = ctx;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !HTML_PATHS.test(url.pathname) || !env.DB) return next();

  const [res, s] = await Promise.all([next(), cachedSettings(env).catch(() => null)]);
  if (!s || !res.ok || !(res.headers.get('Content-Type') || '').includes('text/html')) return res;
  if (Object.keys(DEFAULTS).every((k) => s[k] === DEFAULTS[k])) return res; // nothing changed: serve the file as built

  const text = (k) => ({
    opt_build: `One-time build (from ${rupees(s.price_starter_build)})`,
    opt_managed: `Fully managed (from ${rupees(s.price_starter_managed)}/month)`,
    reply_time: s.reply_time,
  }[k] ?? (k.startsWith('price_') && s[k] != null ? rupees(s[k]) : null));
  const swap = (v) => String(v || '')
    .replace('₹4,999', rupees(s.price_starter_build)).replace('₹999 ', `${rupees(s.price_starter_managed)} `);
  const wa = s.whatsapp ? `https://wa.me/${s.whatsapp}?text=${encodeURIComponent('Hi Sunil, I need a website for my business.')}` : '';

  const out = new HTMLRewriter()
    .on('[data-s]', { element(el) { const t = text(el.getAttribute('data-s')); if (t != null) el.setInnerContent(t); } })
    .on('a[data-s-email]', { element(el) { el.setAttribute('href', `mailto:${s.contact_email}`); el.setInnerContent(s.contact_email); } })
    .on('[data-s-wa]', { element(el) { if (wa) el.removeAttribute('hidden'); else el.setAttribute('hidden', ''); } })
    .on('[data-s-wa] a', { element(el) { if (wa) el.setAttribute('href', wa); } })
    .on('[data-s-busy]', { element(el) { if (s.accepting_work === '0') { el.removeAttribute('hidden'); el.setInnerContent(s.busy_message); } } })
    .on('[data-s-banner]', { element(el) { if (s.banner_on === '1' && s.banner_text) el.removeAttribute('hidden'); } })
    .on('[data-s-banner-text]', { element(el) { el.setInnerContent(s.banner_text || ''); } })
    .on('[data-s-banner-link]', { element(el) { if (s.banner_link) { el.setAttribute('href', s.banner_link); el.removeAttribute('hidden'); } } })
    .on('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]', { element(el) { el.setAttribute('content', swap(el.getAttribute('content'))); } })
    .transform(res);

  // The body changed, so the file's ETag no longer describes it.
  const h = new Headers(out.headers);
  h.delete('ETag');
  h.delete('Content-Length');
  h.set('Cache-Control', 'public, max-age=0, must-revalidate');
  return new Response(out.body, { status: out.status, headers: h });
}
