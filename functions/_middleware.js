// Applies the owner's Settings (Admin → Settings → Website) to the public pages at the edge,
// so prices, contact details and the banner change without a redeploy.
// Only HTML pages pass through here (see public/_routes.json); assets are served straight from the CDN.
import { cachedSettings, DEFAULTS, rupees } from '../lib/settings.js';
import { currentUser } from '../lib/auth.js';
import { maintenancePage } from '../lib/maintenance.js';

const HTML_PATHS = /^\/(index\.html)?$|^\/(privacy|terms|business-software|industries(\/[a-z-]+)?)\/?(index\.html)?$/;

export async function onRequest(ctx) {
  const { request, env, next } = ctx;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !HTML_PATHS.test(url.pathname) || !env.DB) return next();

  const [res, s] = await Promise.all([next(), cachedSettings(env).catch(() => null)]);
  if (!s || !res.ok || !(res.headers.get('Content-Type') || '').includes('text/html')) return res;
  // Maintenance mode: visitors get a 503 "back soon" page (search engines treat 503 as temporary).
  // The logged-in owner still sees the real site, with a reminder bar at the top.
  let ownerPreview = false;
  if (s.maintenance_on === '1') {
    ownerPreview = !!(await currentUser(request, env).catch(() => null));
    if (!ownerPreview) {
      return new Response(maintenancePage(s), {
        status: 503,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '3600', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
      });
    }
  }
  if (!ownerPreview && Object.keys(DEFAULTS).every((k) => s[k] === DEFAULTS[k])) return res; // nothing changed: serve the file as built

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
    .on('[data-s-banner]', { element(el) {
      if (ownerPreview) {
        el.removeAttribute('hidden'); el.setAttribute('class', 'site-banner sb--maint');
      } else if (s.banner_on === '1' && s.banner_text) {
        el.removeAttribute('hidden'); el.setAttribute('class', `site-banner sb--${s.banner_style || 'offer'}`);
      }
    } })
    .on('[data-s-banner-text]', { element(el) { el.setInnerContent(ownerPreview ? 'Maintenance mode is ON. Visitors see the “back soon” page; only you can see the website.' : s.banner_text || ''); } })
    .on('[data-s-banner-cta]', { element(el) { el.setInnerContent(ownerPreview ? 'Turn it off' : s.banner_cta || 'Find out more'); } })
    .on('[data-s-banner-link]', { element(el) {
      const href = ownerPreview ? '/admin/#/settings/website' : s.banner_link;
      if (href) { el.setAttribute('href', href); el.removeAttribute('hidden'); }
    } })
    .on('[data-banner-close]', { element(el) { if (ownerPreview) el.remove(); } })
    .on('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]', { element(el) { el.setAttribute('content', swap(el.getAttribute('content'))); } })
    .transform(res);

  // The body changed, so the file's ETag no longer describes it.
  const h = new Headers(out.headers);
  h.delete('ETag');
  h.delete('Content-Length');
  h.set('Cache-Control', ownerPreview ? 'private, no-store' : 'public, max-age=0, must-revalidate');
  return new Response(out.body, { status: out.status, headers: h });
}
