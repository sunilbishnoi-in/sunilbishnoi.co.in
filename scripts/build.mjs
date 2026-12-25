// Build: bundle + minify JS/CSS with esbuild (content-hashed names), copy fonts, generate HTML.
// Run: npm run build   → output in ./public
import { build } from 'esbuild';
import { mkdir, writeFile, copyFile, rm, readdir, readFile } from 'node:fs/promises';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, NEEDS } from '../src/site.mjs';
import { markPrices } from '../lib/settings.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public');
const ASSETS = join(OUT, 'assets');
const YEAR = new Date().getFullYear();
// Change a date only when the wording of that page changes.
const UPDATED = { privacy: '2026-12-25', terms: '2026-12-10' };

// ---------- assets ----------
await mkdir(join(ASSETS, 'fonts'), { recursive: true });
for (const f of await readdir(ASSETS)) if (/^(site|admin|admin-app|main)-[A-Z0-9]+\.(js|css)$/i.test(f)) await rm(join(ASSETS, f));

const FONTS = {
  'serif.woff2': '@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2',
  'serif-italic.woff2': '@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-italic.woff2',
  'sans.woff2': '@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2',
};
for (const [to, from] of Object.entries(FONTS)) await copyFile(join(ROOT, 'node_modules', from), join(ASSETS, 'fonts', to));

const result = await build({
  entryPoints: { site: 'src/styles/site.css', admin: 'src/styles/admin.css', main: 'src/js/main.js', 'admin-app': 'src/js/admin.js' },
  absWorkingDir: ROOT,
  outdir: ASSETS,
  entryNames: '[name]-[hash]',
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['chrome100', 'safari15', 'firefox100', 'edge100'],
  external: ['/assets/*'],
  legalComments: 'none',
  metafile: true,
  logLevel: 'warning',
});
const asset = {};
for (const [file, meta] of Object.entries(result.metafile.outputs)) {
  const key = { 'site.css': 'css', 'admin.css': 'adminCss', 'main.js': 'js', 'admin.js': 'adminJs' }[basename(meta.entryPoint || '')];
  if (key) asset[key] = '/assets/' + basename(file);
}

// ---------- helpers ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Lucide outline icons (ISC licence). One set, one stroke weight, used everywhere on the site.
const ICONS = {
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  school: '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M8 12h.01"/><path d="M12 12h.01"/><path d="M16 12h.01"/>',
  bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
  boxes: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
  chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  plug: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
  phone: '<path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  pin: '<path d="M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  whatsapp: '<path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21"/><path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1"/>',
};
const icon = (name, cls = 'ic', sw = 1.75) => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
const wa = (t) => (SITE.whatsapp ? `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(t)}` : '');
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

const TAGLINE = 'Websites that bring customers. Software that saves hours.';
const BUSINESS = {
  '@context': 'https://schema.org',
  '@type': 'ProfessionalService',
  '@id': `${SITE.url}/#business`,
  name: `${SITE.brand} — Websites for businesses`,
  founder: { '@type': 'Person', name: SITE.brand },
  url: SITE.url,
  email: SITE.email,
  description: 'Websites for any business in India — built once from ₹4,999, or fully managed from ₹999 a month.',
  areaServed: { '@type': 'Country', name: 'India' },
  address: { '@type': 'PostalAddress', addressRegion: 'Rajasthan', addressCountry: 'IN' },
  priceRange: '₹4,999 – ₹49,999',
  ...(SITE.whatsapp ? { telephone: `+${SITE.whatsapp}` } : {}),
};
// Extra structured data so Google and AI answer engines (ChatGPT, Perplexity, Gemini, Claude) can
// state clearly who this is, what is offered, for how much, and where.
Object.assign(BUSINESS, {
  '@type': ['ProfessionalService', 'LocalBusiness'],
  alternateName: 'Sunil Bishnoi Web Design',
  slogan: TAGLINE,
  sameAs: ['https://github.com/sunilbishnoi-in'],
  areaServed: [{ '@type': 'Country', name: 'India' }, { '@type': 'State', name: 'Rajasthan' }],
  knowsAbout: ['Website design', 'Website development', 'Small business websites', 'Local SEO', 'Google Business Profile', 'Website maintenance', 'Online booking and payments', 'Custom business software', 'CRM for small businesses', 'WhatsApp automation', 'Appointment booking systems', 'GST invoicing software'],
  availableLanguage: ['English', 'Hindi'],
  openingHoursSpecification: { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '10:00', closes: '19:00' },
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: 'Website plans',
    itemListElement: [
      { '@type': 'Offer', name: 'One-time website build', description: 'A fast, mobile-friendly website you own: design, build, domain and Google setup.', price: '4999', priceCurrency: 'INR', itemOffered: { '@type': 'Service', name: 'Website design and development' } },
      { '@type': 'Offer', name: 'Custom business software', description: 'Enquiry tracking (CRM), booking systems, WhatsApp reminders, stock and GST invoices, quoted after a free call.', priceCurrency: 'INR', url: `${SITE.url}/business-software/`, itemOffered: { '@type': 'Service', name: 'Custom software and automation for businesses' } },
      { '@type': 'Offer', name: 'Fully managed website', description: 'Website built, hosted, updated and looked after every month.', priceCurrency: 'INR', priceSpecification: { '@type': 'UnitPriceSpecification', price: '999', priceCurrency: 'INR', unitText: 'MONTH' }, itemOffered: { '@type': 'Service', name: 'Website management and maintenance' } },
    ],
  },
});
const WEBSITE = { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${SITE.url}/#website`, url: SITE.url, name: SITE.brand, alternateName: 'Sunil Bishnoi Web Design', description: TAGLINE, inLanguage: 'en-IN', publisher: { '@id': `${SITE.url}/#business` } };
const PERSON = { '@context': 'https://schema.org', '@type': 'Person', '@id': `${SITE.url}/#sunil`, name: SITE.brand, jobTitle: 'Web and software developer', sameAs: ['https://github.com/sunilbishnoi-in'], knowsAbout: ['Web development', 'Business software', 'Automation', 'SEO'], worksFor: { '@id': `${SITE.url}/#business` }, homeLocation: { '@type': 'Place', name: 'Rajasthan, India' }, url: SITE.url };
const faqLd = (list) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: list.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });

const fontPreload = ['serif', 'sans'].map((f) => `<link rel="preload" href="/assets/fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`).join('\n');

function page({ path, title, description, body, schema = [], noindex = false }) {
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${SITE.url}${path}">`}
<meta name="theme-color" content="#f6f4ee">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE.brand)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE.url}${path}">
<meta property="og:locale" content="en_IN">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="author" content="${esc(SITE.brand)}">
<meta name="geo.region" content="IN-RJ">
<meta name="geo.placename" content="Rajasthan, India">
${noindex ? '' : `<link rel="alternate" hreflang="en-IN" href="${SITE.url}${path}">
<link rel="alternate" hreflang="x-default" href="${SITE.url}${path}">`}
<link rel="icon" href="data:,">
${fontPreload}
<link rel="stylesheet" href="${asset.css}">
<script type="module" src="${asset.js}"></script>
${[BUSINESS, WEBSITE, PERSON, ...schema].map(jsonLd).join('\n')}
</head>
<body>
<div class="site-banner sb--offer" data-s-banner hidden role="region" aria-label="Announcement"><div class="sb-in"><span class="sb-dot" aria-hidden="true"></span><p class="sb-text" data-s-banner-text></p><a class="sb-link" data-s-banner-link hidden href="/"><span data-s-banner-cta>Find out more</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg></a><button class="sb-x" type="button" data-banner-close aria-label="Hide announcement"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></div></div>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="wrap">
    <a class="brand" href="/">Sunil Bishnoi</a>
    <nav class="nav" id="nav" aria-label="Main">
      <a href="/#why">Why a website</a>
      <a href="/#options">Options</a>
      <a href="/#prices">Prices</a>
      <a href="/business-software/">Software</a>
      <a href="/#process">How it works</a>
      <a href="/#faq">FAQ</a>
    </nav>
    <a class="btn btn--sm" href="/#contact">Get a quote</a>
    <button class="menu-btn" type="button" aria-controls="nav" aria-expanded="false" aria-label="Menu"><span></span></button>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="foot">
  <div class="wrap">
    <div>
      <a class="brand" href="/">Sunil Bishnoi</a>
      <p class="foot-tag">${TAGLINE}</p>
      <p>Website design, custom software and care for businesses across India. Based in ${esc(SITE.region)}.</p>
      <p><a href="mailto:${SITE.email}" data-s-email>${SITE.email}</a></p>
    </div>
    <nav aria-label="Footer"><a href="/#prices">Prices</a><a href="/business-software/">Software</a><a href="/#contact">Contact</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a><span>© ${YEAR}</span></nav>
  </div>
</footer>
</body>
</html>`;
}

// ---------- blocks ----------
function contactBlock() {
  const w = wa('Hi Sunil, I need a website for my business.');
  return `
<section class="sec sec--alt" id="contact" aria-labelledby="contact-h">
  <div class="wrap contact">
    <div class="contact-intro">
      <p class="label">Free quote</p>
      <h2 id="contact-h">Tell me about your business</h2>
      <p class="muted">Takes about a minute. I’ll reply within one business day with a clear plan and a fixed price — and if a website won’t help you, I’ll tell you that too.</p>
      <p class="busy-note" data-s-busy hidden></p>
      <ul class="facts">
        <li><span>Reply</span><span data-s="reply_time">Within one business day (Monday to Saturday)</span></li>
        <li><span>Email</span><a href="mailto:${SITE.email}" data-s-email>${SITE.email}</a></li>
        <li data-s-wa${w ? '' : ' hidden'}><span>WhatsApp</span><a href="${w || '#contact'}" target="_blank" rel="noopener">Message me</a></li>
        <li><span>Cost</span><span>The quote is free. No obligation.</span></li>
        <li><span>Privacy</span><span>Your number is only used to reply to you.</span></li>
      </ul>
      <div class="next">
        <p class="next-h">What happens after you send this</p>
        <ol>
          <li><b>I read your request</b> and look at your current website or listing, if you have one.</li>
          <li><b>I call or WhatsApp you</b> to understand what you need. No sales pitch.</li>
          <li><b>You get a fixed, written quote.</b> You decide in your own time.</li>
        </ol>
      </div>
    </div>
    <form class="form" id="lead-form" action="/api/lead" method="post" novalidate>
      <div class="form-top"><div><b>Get your free quote</b><small>About 1 minute · No obligation</small></div><span class="form-badge">Reply in 1 business day</span></div>
      <div class="form-step"><span>1</span>About you</div>
      <div class="pair">
        <div class="field"><label for="f-name">Your name</label><input id="f-name" name="name" autocomplete="name" required minlength="2" maxlength="80" placeholder="Ramesh Kumar" aria-describedby="e-name"><span class="err" id="e-name"></span></div>
        <div class="field"><label for="f-phone">Phone / WhatsApp</label><input id="f-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" placeholder="98765 43210" aria-describedby="e-phone"><span class="err" id="e-phone"></span></div>
      </div>
      <div class="field"><label for="f-email">Email <small>— optional, you’ll get a confirmation</small></label><input id="f-email" name="email" type="email" inputmode="email" autocomplete="email" maxlength="120" placeholder="you@example.com" aria-describedby="e-email"><span class="err" id="e-email"></span></div>
      <div class="pair pair--tight">
        <div class="field"><label for="f-business">Business <small>— optional</small></label><input id="f-business" name="business" autocomplete="organization" maxlength="120"></div>
        <div class="field"><label for="f-city">City <small>— optional</small></label><input id="f-city" name="city" autocomplete="address-level2" maxlength="60"></div>
      </div>
      <div class="form-step"><span>2</span>What you need</div>
      <div class="pair">
        <div class="field"><label for="f-need">What do you need?</label>
          <select id="f-need" name="need" required aria-describedby="e-need"><option value="" selected disabled>Choose one…</option>${NEEDS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select>
          <span class="err" id="e-need"></span></div>
        <div class="field"><label for="f-plan">Which option? <small>— optional</small></label>
          <select id="f-plan" name="plan"><option value="not-sure" selected>Not sure yet — suggest one</option><option value="build" data-s="opt_build">One-time build (from ₹4,999)</option><option value="managed" data-s="opt_managed">Fully managed (from ₹999/month)</option></select></div>
      </div>
      <div class="field"><label for="f-msg">Anything else? <small>— optional</small></label><textarea id="f-msg" name="message" maxlength="2000" placeholder="What does your business do? Do you have a website already?"></textarea></div>
      <div class="hp" aria-hidden="true"><label for="f-web">Leave empty</label><input id="f-web" name="website" tabindex="-1" autocomplete="off"></div>
      ${SITE.turnstileSiteKey ? `<div class="cf-turnstile" data-sitekey="${SITE.turnstileSiteKey}"></div>` : ''}
      <div class="form-error" role="alert"></div>
      <div class="agree-row">
        <label class="agree" for="f-agree"><input id="f-agree" name="agree" type="checkbox" value="yes" required aria-describedby="e-agree"><span class="agree-box" aria-hidden="true"></span><span class="agree-text">I agree to the <a href="/terms/" target="_blank" rel="noopener">Terms of Service</a> and <a href="/privacy/" target="_blank" rel="noopener">Privacy Policy</a>, and I’m happy to be contacted about this request by phone, WhatsApp or email.</span></label>
        <span class="err" id="e-agree"></span>
      </div>
      <button class="btn btn--lg btn--block" type="submit">Send my request</button>
      <p class="legal"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>Free and without obligation. Your details are never shared or sold.</p>
    </form>
  </div>
</section>
<dialog class="done" id="done" aria-labelledby="done-h">
  <div class="in">
    <div class="tick" aria-hidden="true"></div>
    <h2 id="done-h">Thank you<span data-name></span></h2>
    <p>I’ve got your request and will contact you on <b data-phone></b> within one business day.</p>
    <p class="done-mail" data-mail hidden>A confirmation is on its way to <b data-email></b>.</p>
    <div class="ref">Reference <b data-ref></b></div>
    <form method="dialog"><button class="btn btn--block" type="submit">Done</button></form>
  </div>
</dialog>
<div class="wa-fab" data-s-wa${w ? '' : ' hidden'}><a href="${w || '#contact'}" target="_blank" rel="noopener" aria-label="Chat on WhatsApp">${icon('whatsapp', 'ic', 2)}<span>WhatsApp</span></a></div>
<div class="dock" id="dock" aria-hidden="true"><a class="btn btn--block" href="#contact" tabindex="-1">Get a free quote</a></div>`;
}

const FAQ = [
  ['How long does it take?', 'It depends on the number of pages and how quickly your text and photos are ready. Your quote includes a clear schedule, and you see a preview link on your phone before anything goes live.'],
  ['What’s the difference between the two options?', 'With the one-time build I make the site and hand everything over — domain, code and logins. You own it and run it. With the managed plan I also host it, keep it updated and backed up, make your changes and send you a short monthly report.'],
  ['Are there any other costs?', 'Only the domain name, usually ₹500–1,200 a year, registered in your name. Hosting is on Cloudflare, which is free for most sites. No hidden charges.'],
  ['Will my business show up in ChatGPT or Google’s AI answers?', 'AI assistants quote websites that clearly say who you are, what you offer, where and for how much. Every site I build has that written plainly, with structured data and an llms.txt file AI tools can read. No one can guarantee a mention, but you give them the right facts to work with.'],
  ['How do I know you won’t disappear with my money?', 'You pay 50% to start and the rest only after you’ve seen and approved the design on a preview link. Your domain is registered in your name from day one, and you get a proper invoice for every payment.'],
  ['Will my business show up on Google?', 'Every site is set up to be found: proper page titles, a sitemap, structured data, Google Search Console, and help with your Google Business Profile. Nobody can honestly promise the #1 spot, but nothing technical will hold you back.'],
  ['I don’t know anything about websites. Is that a problem?', 'Not at all. You tell me about your business in plain words; I handle everything technical. On the managed plan you never have to log in to anything.'],
  ['Can you redo my existing website?', 'Yes. I can rebuild an old, slow or broken site and move it to fast free hosting, keeping your domain and Google ranking. Send me the link and I’ll tell you what needs fixing.'],
  ['Can I update the website myself?', 'On the one-time build you get everything you need to edit it yourself, and I show you how. On the managed plan you don’t have to — just send changes on WhatsApp.'],
  ['Can customers book, order or pay online?', 'Yes — booking forms, WhatsApp ordering, product catalogues and UPI/card payments through Razorpay are all possible. Tell me what you need and I’ll quote for it.'],
  ['What do I need to give you?', 'Your business name, what you offer, your prices if you want them shown, a few photos and your contact details. If you don’t have good photos or text, I help you write and arrange them.'],
  ['Do you build software or automation, not just websites?', 'Yes. I build custom systems such as enquiry and customer tracking (CRM), booking and appointment scheduling, WhatsApp reminders, stock lists, invoices and owner dashboards, for any kind of business. Tell me how your business works today and I will suggest what is worth automating.'],
  ['How much does a website cost for a small business in India?', 'Most small business websites in India cost between ₹5,000 and ₹50,000, depending on the number of pages and features. With me, a one-time build starts at ₹4,999, or a fully managed website starts at ₹999 a month. The only other cost is the domain name, usually ₹500–1,200 a year.'],
  ['Do you work with businesses outside Rajasthan?', 'Yes. I am based in Rajasthan and work with businesses anywhere in India over phone, WhatsApp and video calls. You see every step on a preview link, so there is no need to meet in person.'],
  ['How do payments work?', '50% to start and 50% once you approve the design, before it goes live. UPI or bank transfer, with a proper invoice. The managed plan is billed monthly, or yearly with two months free.'],
];


// ---------- laptop dashboard charts (demo data, drawn at build time) ----------
const rand = ((seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(7);
const cumulative = (days, total) => {
  const raw = Array.from({ length: days }, (_, i) => 1 + (rand() - 0.5) * 0.9 + (i % 7 >= 5 ? 0.4 : 0));
  const sum = raw.reduce((a, b) => a + b, 0);
  let acc = 0;
  return raw.map((v) => (acc += (v / sum) * total));
};
const smooth = (pts) => pts.map((p, i) => {
  if (!i) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  const p0 = pts[i - 2] || pts[i - 1], p1 = pts[i - 1], p3 = pts[i + 1] || p;
  const c1 = [p1[0] + (p[0] - p0[0]) / 6, p1[1] + (p[1] - p0[1]) / 6], c2 = [p[0] - (p3[0] - p1[0]) / 6, p[1] - (p3[1] - p1[1]) / 6];
  return `C${c1.map((n) => n.toFixed(1)).join(' ')} ${c2.map((n) => n.toFixed(1)).join(' ')} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
}).join(' ');
const spark = (arr) => {
  const mn = Math.min(...arr), mx = Math.max(...arr);
  const pts = arr.map((v, i) => [(i / (arr.length - 1)) * 100, 26 - ((v - mn) / (mx - mn || 1)) * 22]);
  const d = smooth(pts);
  return `<svg class="ld-spark" viewBox="0 0 100 28" preserveAspectRatio="none"><path class="sk-a" d="${d} L100 28 L0 28 Z"/><path class="sk-l" d="${d}" pathLength="1"/></svg>`;
};
const revChart = (() => {
  const W = 640, H = 230, L = 46, R = 70, T = 14, B = 28, MAX = 400000;
  const x = (d) => L + (d / 30) * (W - L - R);
  const y = (v) => H - B - (v / MAX) * (H - T - B);
  const pts = (series) => [[x(0), y(0)], ...series.map((v, i) => [x(i + 1), y(v)])];
  const thisM = pts(cumulative(24, 384250)), lastM = pts(cumulative(30, 314900));
  const grid = [0, 1, 2, 3, 4].map((n) => `<line class="gl" x1="${L}" x2="${W - R}" y1="${y(n * 100000).toFixed(1)}" y2="${y(n * 100000).toFixed(1)}"/><text class="ax" x="${L - 8}" y="${(y(n * 100000) + 3.5).toFixed(1)}" text-anchor="end">${n ? `₹${n}L` : '0'}</text>`).join('');
  const xs = [1, 10, 20, 30].map((d) => `<text class="ax" x="${x(d).toFixed(1)}" y="${H - 8}" text-anchor="middle">${d === 1 ? 'Day 1' : d}</text>`).join('');
  const tl = smooth(thisM), ll = smooth(lastM);
  const end = thisM[thisM.length - 1], lend = lastM[lastM.length - 1];
  return `<svg class="ld-area" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="ldg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f97316" stop-opacity=".32"/><stop offset="1" stop-color="#f97316" stop-opacity="0"/></linearGradient></defs>${grid}${xs}`
    + `<line class="today" x1="${end[0].toFixed(1)}" x2="${end[0].toFixed(1)}" y1="${T}" y2="${H - B}"/>`
    + `<path class="ar-last" d="${ll}" pathLength="1"/>`
    + `<path class="ar-fill" d="${tl} L${end[0].toFixed(1)} ${H - B} L${x(0)} ${H - B} Z" fill="url(#ldg)"/>`
    + `<path class="ar-this" d="${tl}" pathLength="1"/>`
    + `<g class="ar-end"><circle cx="${end[0].toFixed(1)}" cy="${end[1].toFixed(1)}" r="9" class="halo"/><circle cx="${end[0].toFixed(1)}" cy="${end[1].toFixed(1)}" r="4.5" class="dot"/><text class="lbl" x="${(end[0] + 10).toFixed(1)}" y="${(end[1] - 10).toFixed(1)}">Today ₹3.84L</text></g>`
    + `<text class="ax lbl-l" x="${(lend[0] + 8).toFixed(1)}" y="${(lend[1] + 4).toFixed(1)}">₹3.15L</text></svg>`;
})();
const donut = (() => {
  const segs = [[42, 'd1'], [28, 'd2'], [18, 'd3'], [12, 'd4']];
  let acc = 0;
  const arcs = segs.map(([a, c]) => { const el = `<circle class="${c}" cx="21" cy="21" r="15.915" stroke-dasharray="${a - 0.8} ${100 - a + 0.8}" stroke-dashoffset="${25 - acc}"/>`; acc += a; return el; }).join('');
  return `<div class="ld-donut"><svg viewBox="0 0 42 42">${arcs}<circle class="dn-cover" cx="21" cy="21" r="15.915" transform="rotate(-90 21 21)" pathLength="100"/></svg><span><b>₹3.84L</b><small>this month</small></span></div>`;
})();

const home = `
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <p class="label">Websites for any business</p>
      <h1>Your business deserves a website that <em>brings in customers.</em></h1>
      <p class="lede">A fast, professional website that shows up on Google and turns visitors into calls and WhatsApp messages. I build it for you — and if you like, I look after it every month so you never have to think about it.</p>
      <div class="actions">
        <a class="btn btn--lg" href="#contact">Get a free quote</a>
        <a class="btn btn--lg btn--ghost" href="#prices">See prices</a>
      </div>
      <ul class="reassure"><li>Fixed price from <span data-s="price_starter_build">₹4,999</span></li><li>See the design before paying in full</li><li>Domain and website in your name</li></ul>
    </div>
    <div class="stage-track">
    <div class="stage" aria-hidden="true">
      <div class="scene">
        <div class="phone">
          <div class="screen">
            <div class="s-status"><span class="s-time">9:41</span><i class="s-island"></i><span class="s-icons"><i></i><i></i><i></i></span></div>
            <div class="scr scr-search">
              <p class="g-logo">Search</p>
              <div class="g-bar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="g-q">Your Business near me</span><i class="caret"></i></div>
              <div class="g-chips"><span>Near me</span><span>Open now</span><span>Top rated</span></div>
              <div class="g-sugg"><i></i><i></i><i></i></div>
              <p class="s-hint">Scroll to watch</p>
            </div>
            <div class="scr scr-results">
              <div class="g-bar g-bar--sm"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span>Your Business near me</span></div>
              <p class="g-meta">About 1,20,000 results</p>
              <div class="g-list">
                <div class="g-row g-me"><small>yourbusiness.in</small><b>Your Business — near you</b><span><em>★★★★★</em> 4.9 · Open now</span><mark>#1</mark><span class="tap"></span></div>
                <div class="g-row g-c1"><small>directory-listing.com</small><i></i><i></i></div>
                <div class="g-row g-c2"><small>another-site.in</small><i></i><i></i></div>
                <div class="g-row g-c3"><small>old-website.com</small><i></i><i></i></div>
              </div>
              <div class="toast toast--rank"><span class="t-ic"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg></span><div><b>Now #1 on Google</b><small>Up 3 places this month</small></div></div>
            </div>
            <div class="scr scr-site">
              <div class="w-view">
                <div class="w-page">
                  <div class="w-nav"><b class="w-logo"><i></i>Your Business</b><span class="w-book">Book</span><span class="w-burger"><i></i></span></div>
                  <div class="w-hero">
                    <span class="w-rate"><b>4.9</b><span class="w-stars">★★★★★</span>230 Google reviews</span>
                    <b class="w-h1">Trusted by families across the city since 2012.</b>
                    <span class="w-open"><i></i>Open now · until 8 pm</span>
                    <span class="w-btns"><span class="w-cta">Book a visit</span><span class="w-cta2">Call us</span></span>
                  </div>
                  <div class="w-stats"><div><b>12+</b><small>Years</small></div><div><b>5,000+</b><small>Customers</small></div><div><b>4.9★</b><small>Rating</small></div></div>
                  <p class="w-h">Popular services</p>
                  <div class="w-svc">
                    <div><span class="w-ic">${icon('calendar', 'ic', 2)}</span><span><b>Consultation</b><small>30 min · in store</small></span><em>₹499</em></div>
                    <div><span class="w-ic">${icon('home', 'ic', 2)}</span><span><b>Home visit</b><small>Same-day slots</small></span><em>₹799</em></div>
                    <div><span class="w-ic">${icon('boxes', 'ic', 2)}</span><span><b>Yearly package</b><small>Save 20%</small></span><em>₹4,999</em></div>
                  </div>
                  <div class="w-gal"><i></i><i></i><i></i></div>
                  <div class="w-quote"><span class="w-av">P</span><div><b>Priya Sharma</b><span class="w-stars">★★★★★</span></div><p>“Quick, friendly and very professional. Booked on the website and got a reply in minutes.”</p></div>
                  <div class="w-visit"><div class="w-map"><span></span></div><b>Visit us</b><small>Main Market Road · Open daily 10 am – 8 pm</small></div>
                </div>
              </div>
              <div class="w-bar"><span>Call now</span><span class="w-wa">WhatsApp</span></div>
              <div class="toast toast--lead"><i class="dot"></i><div><b>New enquiry</b><small>Priya wants a quote · now</small></div></div>
            </div>
          </div>
        </div>
      </div>
    </div>
    </div>
  </div>
</section>

<section class="sec sec--alt" id="why" aria-labelledby="why-h">
  <div class="wrap">
    <div class="head"><p class="label">Why a website</p><h2 id="why-h">The three reasons people put it off — and why they don’t hold up</h2></div>
    <div class="qa">
      <article><q>I already have Instagram and WhatsApp.</q><p>Keep them. But people searching Google for what you do won’t find an Instagram post. A website is the one place you own, that shows up in search, and that looks the same to everyone.</p></article>
      <article><q>Websites are too expensive.</q><p>A good one-page site costs <span data-s="price_starter_build">₹4,999</span> once, and hosting is free. That’s less than most businesses spend on a month of printed flyers.</p></article>
      <article><q>I don’t have time to manage it.</q><p>You don’t have to. On the managed plan you send changes on WhatsApp and I take care of them for you.</p></article>
    </div>
  </div>
</section>

<section class="sec" aria-labelledby="does-h">
  <div class="wrap">
    <div class="head"><p class="label">What it does for you</p><h2 id="does-h">A website works for your business even when you don’t</h2><p>Before people call, visit or buy, most of them look the business up on their phone first. If they can’t find you, or what they find looks out of date, they move on to someone else.</p></div>
    <div class="outcomes">
      <article>${icon('search')}<h3>People find you on Google</h3><p>When someone nearby searches for what you offer, your business shows up with your own page — not just a listing.</p></article>
      <article>${icon('store')}<h3>You look established</h3><p>A clean, fast site with your work, prices and reviews makes people trust you before they’ve met you.</p></article>
      <article>${icon('message')}<h3>Enquiries come in 24/7</h3><p>Call, WhatsApp and enquiry buttons on every page. Every message lands in your inbox, even at midnight.</p></article>
      <article>${icon('phone')}<h3>Fewer repeat questions</h3><p>Timings, location, prices and services are all written down, so you spend less time answering the same calls.</p></article>
      <article>${icon('sparkle')}<h3>Named in AI answers</h3><p>More people now ask Google’s AI, ChatGPT or Gemini “who does this near me?”. Clear pages with your services and prices give them something accurate to quote.</p></article>
      <article>${icon('pin')}<h3>Your Google Maps listing works harder</h3><p>Your Business Profile links to a real website with photos, prices and a form — so people who find you on Maps can act straight away.</p></article>
    </div>
  </div>
</section>

<section class="sec sec--alt" id="options" aria-labelledby="options-h">
  <div class="wrap">
    <div class="head"><p class="label">Two options</p><h2 id="options-h">Buy it once, or let me run it for you</h2></div>
    <div class="offers">
      <article class="offer">
        <h3>One-time build</h3>
        <p class="muted">I build your site, put it online and hand over everything. You own it and you run it.</p>
        <div class="price"><span data-s="price_starter_build">₹4,999</span> <small>onwards, paid once</small></div>
        <ul class="ticks">
          <li>Designed for your business, not a template</li>
          <li>Domain and free hosting set up in your name</li>
          <li>Enquiry form, WhatsApp and call buttons</li>
          <li>Google Search Console and sitemap</li>
          <li>All code and logins handed over</li>
          <li>15 days of free fixes after launch</li>
        </ul>
        <a class="btn btn--ghost" href="#contact" data-plan="build">Ask about a one-time build</a>
      </article>
      <article class="offer offer--main">
        <span class="pill">Most people choose this</span>
        <h3>Fully managed</h3>
        <p class="muted">Everything in the one-time build, and then I look after it every month.</p>
        <div class="price"><span data-s="price_starter_managed">₹999</span> <small>a month onwards, plus setup</small></div>
        <ul class="ticks">
          <li>Changes to text, prices and photos — just send them on WhatsApp</li>
          <li>Every enquiry saved, plus a short monthly report</li>
          <li>Daily backups, security updates, uptime checks</li>
          <li>Google Business Profile kept up to date</li>
          <li>Monthly invoice, cancel any time</li>
          <li>Direct support from me, by phone or WhatsApp</li>
        </ul>
        <a class="btn" href="#contact" data-plan="managed">Ask about the managed plan</a>
      </article>
    </div>
  </div>
</section>

<section class="sec sys-sec" id="systems" aria-labelledby="systems-h">
  <div class="wrap">
    <div class="head sys-head">
      <p class="label">Beyond websites</p>
      <h2 id="systems-h">Custom software for the work you repeat every day</h2>
      <p>Enquiries in WhatsApp, follow-ups in someone’s memory, records in a notebook. I build simple online systems that keep it all in one place and do the repetitive parts for you, made around how your business already works.</p>
    </div>
  </div>
  <div class="lap-track">
    <div class="lap-stage" aria-hidden="true">
      <div class="laptop">
        <div class="lid"><div class="lscreen">
          <div class="lc"><i></i><i></i><i></i><span>app.yourbusiness.in/dashboard</span></div>
          <div class="ld-app">
            <div class="ld-side">
              <b class="ld-brand"><i></i>YourBusiness</b>
              <span class="on">${icon('chart', 'ic', 2)}Dashboard</span>
              <span>${icon('users', 'ic', 2)}Enquiries<em>12</em></span>
              <span>${icon('calendar', 'ic', 2)}Bookings</span>
              <span>${icon('receipt', 'ic', 2)}Invoices</span>
              <span>${icon('boxes', 'ic', 2)}Stock</span>
              <span>${icon('message', 'ic', 2)}WhatsApp</span>
              <div class="ld-plan"><b>Daily summary</b><small>Sent to your WhatsApp every morning at 9</small></div>
            </div>
            <div class="ld-view"><div class="ld-page">
              <div class="ld-head"><div><b>Good morning, Amit</b><small>Here is how your business is doing this month</small></div><span class="ld-range">This month</span><span class="ld-live">Live</span></div>
              <div class="ld-kpi">
                <div><small>Revenue this month</small><b data-count="384250" data-rupee>₹3,84,250</b><em class="up">▲ 22% vs last month</em>${spark([12, 14, 13, 17, 16, 20, 19, 24, 23, 27])}</div>
                <div><small>New enquiries</small><b data-count="126">126</b><em class="up">▲ 31 this week</em>${spark([6, 9, 7, 10, 12, 11, 14, 13, 16, 18])}</div>
                <div><small>Bookings</small><b data-count="52">52</b><em class="up">▲ 9 this week</em>${spark([4, 5, 5, 7, 6, 8, 7, 9, 10, 11])}</div>
                <div><small>Conversion</small><b><span data-count="41">41</span>%</b><em class="up">▲ 6 points</em>${spark([30, 31, 33, 32, 35, 34, 37, 38, 40, 41])}</div>
              </div>
              <div class="ld-row">
                <div class="ld-card ld-rev">
                  <div class="ld-ch"><b>Revenue: this month vs last month</b><span class="ld-leg"><i class="la"></i>Last month<i class="lb2"></i>This month</span></div>
                  <div class="ld-tot"><div><small>This month so far</small><b>₹3,84,250</b></div><div><small>All of last month</small><b class="muted2">₹3,14,900</b></div><em class="up">Already ₹69,350 ahead</em></div>
                  ${revChart}
                </div>
                <div class="ld-card ld-mix">
                  <b class="ld-t">Revenue by service</b>
                  ${donut}
                  <ul class="ld-dl">
                    <li><i class="d1"></i>Consultations<em>42%</em></li>
                    <li><i class="d2"></i>Home visits<em>28%</em></li>
                    <li><i class="d3"></i>Packages<em>18%</em></li>
                    <li><i class="d4"></i>Products<em>12%</em></li>
                  </ul>
                </div>
              </div>
              <div class="ld-row">
                <div class="ld-card ld-wk">
                  <div class="ld-ch"><b>Week by week</b><span class="ld-leg"><i class="la"></i>Last month<i class="lb2"></i>This month</span></div>
                  <div class="ld-bars"><div class="lb"><i class="lb-a"></i><i class="lb-b"><b>₹86k</b></i><small>Week 1</small></div><div class="lb"><i class="lb-a"></i><i class="lb-b"><b>₹1.03L</b></i><small>Week 2</small></div><div class="lb"><i class="lb-a"></i><i class="lb-b"><b>₹95k</b></i><small>Week 3</small></div><div class="lb"><i class="lb-a"></i><i class="lb-b"><b>₹1L</b></i><small>Week 4</small></div></div>
                </div>
                <div class="ld-card ld-book">
                  <div class="ld-ch"><b>Today’s bookings</b><span class="ld-n">4 of 6 slots</span></div>
                  <p><time>10:00</time><span>Priya S.<small>Consultation</small></span><em class="ok">Confirmed</em></p>
                  <p><time>11:30</time><span>Arjun K.<small>Home visit</small></span><em class="go">On the way</em></p>
                  <p><time>1:00</time><span>Meena R.<small>Yearly package</small></span><em class="ok">Confirmed</em></p>
                  <p><time>4:30</time><span>Vikram T.<small>Consultation</small></span><em class="wt">Reminder sent</em></p>
                </div>
              </div>
              <div class="ld-card ld-pipe">
                <b class="ld-t">Enquiry pipeline</b>
                <div class="pc"><p><span>New</span><em>5</em></p><i class="pk">Rahul M.<small>Website form · 2 min ago</small></i><i class="pk">Kavya S.<small>Google Maps · 1 hr ago</small></i></div>
                <div class="pc"><p><span>Follow-up</span><em>4</em></p><i class="pk">Suresh P.<small>Call back at 4 pm</small></i><i class="pk">Imran A.<small>Quote sent · ₹18,000</small></i></div>
                <div class="pc"><p><span>Won</span><em>3</em></p><i class="pk pk--won">Neha J.<small>Paid ₹12,500</small></i><i class="pk pk--won">Rohit V.<small>Paid ₹8,000</small></i></div>
              </div>
              <div class="ld-two">
                <div class="ld-card ld-auto">
                  <b class="ld-t">WhatsApp automations</b>
                  <p><i></i><span>Instant reply to new enquiry<small>126 sent this month</small></span><em>On</em></p>
                  <p><i></i><span>Booking reminder, a day before<small>48 sent</small></span><em>On</em></p>
                  <p><i></i><span>Payment reminder<small>17 sent · ₹41,000 collected</small></span><em>On</em></p>
                  <p><i></i><span>Ask for a Google review<small>22 sent · 14 new reviews</small></span><em>On</em></p>
                </div>
                <div class="ld-card ld-src">
                  <b class="ld-t">Where enquiries came from</b>
                  <p><span>Website</span><i class="s1"></i><em>46%</em></p>
                  <p><span>Google Maps</span><i class="s2"></i><em>24%</em></p>
                  <p><span>WhatsApp</span><i class="s3"></i><em>18%</em></p>
                  <p><span>Walk-in</span><i class="s4"></i><em>12%</em></p>
                </div>
              </div>
              <div class="ld-card ld-inv">
                <div class="ld-ch"><b>Recent invoices</b><span class="ld-n">GST included</span></div>
                <p class="ld-th"><span>Invoice</span><span>Customer</span><span>Amount</span><span>Status</span></p>
                <p><span>#1048</span><span>Neha Jain</span><span>₹12,500</span><em class="ok">Paid</em></p>
                <p><span>#1047</span><span>Rohit Verma</span><span>₹8,000</span><em class="ok">Paid</em></p>
                <p><span>#1046</span><span>Sana Khan</span><span>₹4,999</span><em class="wt">Due Friday</em></p>
                <p><span>#1045</span><span>Ajay Rao</span><span>₹15,200</span><em class="ok">Paid</em></p>
              </div>
            </div></div>
          </div>
          <div class="ld-toast">${icon('whatsapp', 'ic', 2)}<span><b>Daily summary sent</b>To the owner’s WhatsApp at 9:00 am</span></div>
        </div></div>
        <div class="deck"><i></i></div>
      </div>
    </div>
  </div>
  <div class="wrap">
    <ul class="sys2-list">
      <li>${icon('users')}<span><b>Every enquiry in one list</b>From your website, calls, WhatsApp and walk-ins, with who is following up and when.</span></li>
      <li>${icon('message')}<span><b>Automatic WhatsApp messages</b>Instant replies, booking confirmations and reminders, sent from your own number.</span></li>
      <li>${icon('chart')}<span><b>A clear view for the owner</b>Revenue, enquiries and bookings on one screen, and a short daily summary on your phone.</span></li>
    </ul>
    <div class="sys2-cta">
      <a class="btn btn--lg" href="#contact" data-need="system">Discuss your requirement</a>
      <a class="btn btn--lg btn--ghost" href="/business-software/">See what I can build</a>
    </div>
  </div>
</section>

<section class="sec" aria-labelledby="feat-h">
  <div class="wrap">
    <div class="head"><p class="label">Included as standard</p><h2 id="feat-h">Built to the standard of a large company website</h2><p>The things your customers notice, and the things they never see but still depend on. Every website gets all of them, whatever the budget.</p></div>
    <div class="feat">
      <article><span class="feat-ic"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg></span><h3>Opens quickly, even on slow internet</h3><p>Most of your customers will visit on a phone, often on patchy mobile data. Your website is kept light so it still opens quickly, and nobody gives up and goes to a competitor.</p></article>
      <article><span class="feat-ic"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M13 8H7"/><path d="M17 12H7"/></svg></span><h3>Easy for customers to contact you</h3><p>Call, WhatsApp and a short enquiry form on every page. One tap and the customer is talking to you, not searching for your number.</p></article>
      <article><span class="feat-ic"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg></span><h3>Set up to be found on Google</h3><p>I tell Google clearly what you do, where you are and when you’re open, and connect your website to Google’s own tools, so you can see who is searching for you.</p></article>
      <article><span class="feat-ic"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg></span><h3>Safe for you and your customers</h3><p>The padlock in the address bar, protection from spam and attacks, and regular checks. On the managed plan I keep an eye on it for you.</p></article>
      <article><span class="feat-ic"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="16" cy="4" r="1"/><path d="m18 19 1-7-6 1"/><path d="m5 8 3-3 5.5 3-2.36 3.5"/><path d="M4.24 14.5a5 5 0 0 0 6.88 6"/><path d="M13.76 17.5a5 5 0 0 0-6.88-6"/></svg></span><h3>Comfortable for everyone to use</h3><p>Clear text, good contrast and big buttons, so it works just as well for your older customers as for your younger ones.</p></article>
      <article><span class="feat-ic"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/></svg></span><h3>Yours to keep</h3><p>The domain, the website and every enquiry belong to you. No long contracts, and if you ever want to move, you take everything with you.</p></article>
    </div>
  </div>
</section>

<section class="sec sec--alt" id="prices" aria-labelledby="prices-h">
  <div class="wrap">
    <div class="head"><p class="label">Prices</p><h2 id="prices-h">Fixed prices, written down</h2><p>You get a fixed quote before any work starts. If the scope doesn’t change, the price doesn’t either.</p></div>
    <table class="rates">
      <thead><tr><th>Package</th><th>What you get</th><th>One-time build</th><th>Fully managed</th></tr></thead>
      <tbody>
        <tr><td class="pkg">Starter</td><td data-k="What you get" class="muted">One page: about you, services and prices, photos, map, WhatsApp, enquiry form</td><td data-k="One-time build" class="amt"><span data-s="price_starter_build">₹4,999</span></td><td data-k="Fully managed" class="amt"><span data-s="price_starter_managed">₹999</span><small> / month</small></td></tr>
        <tr><td class="pkg">Business</td><td data-k="What you get" class="muted">5–8 pages, gallery, reviews, booking or enquiry forms, full Google setup</td><td data-k="One-time build" class="amt"><span data-s="price_business_build">₹14,999</span></td><td data-k="Fully managed" class="amt"><span data-s="price_business_managed">₹1,999</span><small> / month</small></td></tr>
        <tr><td class="pkg">Advanced</td><td data-k="What you get" class="muted">15+ pages, product catalogue, online payments, two languages, enquiry dashboard</td><td data-k="One-time build" class="amt"><span data-s="price_advanced_build">₹49,999</span><small>+</small></td><td data-k="Fully managed" class="amt"><span data-s="price_advanced_managed">₹4,999</span><small> / month</small></td></tr>
      </tbody>
    </table>
    <p class="fine">Managed plans have a one-time setup fee: Starter <span data-s="price_starter_setup">₹1,999</span>, Business <span data-s="price_business_setup">₹4,999</span>, Advanced quoted. Pay yearly and get two months free. GST extra where applicable.</p>
  </div>
</section>

<section class="sec" id="process" aria-labelledby="process-h">
  <div class="wrap">
    <div class="head"><p class="label">How it works</p><h2 id="process-h">From your first message to a website that works</h2><p>A simple process with no surprises. You know the price and the plan before any work starts.</p></div>
    <ol class="steps">
      <li><small>Step 1</small><h3>We talk</h3><p>A short call about your business, your customers and what you want the website to do. You get a fixed, written quote.</p></li>
      <li><small>Step 2</small><h3>You see the design</h3><p>A preview link you can open on your phone. Tell me what to change until you are happy with it.</p></li>
      <li><small>Step 3</small><h3>I build and test it</h3><p>Pages, forms, domain, Google setup, and checks on speed and security across phones and computers.</p></li>
      <li><small>Step 4</small><h3>It goes live</h3><p>I hand everything over, or keep looking after it for you on the managed plan.</p></li>
    </ol>
  </div>
</section>

<section class="sec sec--alt" aria-labelledby="about-h">
  <div class="wrap about-grid">
    <div class="about">
      <p class="label" id="about-h">Who you’ll work with</p>
      <blockquote>I’m Sunil Bishnoi, a web and software developer based in Rajasthan. I design, build and look after websites and business systems for companies across India. From the first call to long after launch, you deal with me, the person doing the work.</blockquote>
      <p class="muted">No middlemen and no outsourcing. I take on a limited number of projects at a time, so every client gets my full attention and a direct line to me.</p>
    </div>
    <ul class="promises" aria-label="My promises">
      <li><b>Fixed price, in writing.</b> The quote you approve is what you pay.</li>
      <li><b>You own everything.</b> Domain, website and enquiries are in your name.</li>
      <li><b>No lock-in.</b> Managed plan is month to month — cancel any time.</li>
      <li><b>Honest advice.</b> No fake reviews, no “#1 on Google” promises.</li>
      <li><b>15 days of free fixes</b> after every launch.</li>
    </ul>
  </div>
</section>

<section class="sec" id="faq" aria-labelledby="faq-h">
  <div class="wrap">
    <div class="head"><p class="label">Questions</p><h2 id="faq-h">Things people usually ask</h2></div>
    <div class="faq">${FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${markPrices(esc(a))}</p></details>`).join('')}</div>
  </div>
</section>

<section class="band">
  <div class="wrap">
    <div><h2>Your next customer is searching <em>right now.</em></h2><p>Make sure they find you. Tell me about your business today. The quote is free.</p></div>
    <a class="btn btn--lg btn--light" href="#contact">Get a free quote</a>
  </div>
</section>
${contactBlock()}`;

const privacy = `
<section class="sec">
  <div class="wrap prose">
    <p class="label">Privacy</p>
    <h1>Privacy policy</h1>
    <p class="muted">Last updated ${UPDATED.privacy}</p>
    <p>This site is run by ${esc(SITE.brand)}. This page explains, in plain language, what I collect and why.</p>
    <h2>What I collect</h2>
    <ul>
      <li>What you type into the enquiry form: name and phone, and optionally email, business name, city and message. The page of this site you came to the form from is saved with it.</li>
      <li>A one-way scrambled (hashed) version of your IP address, only to stop spam. The IP itself is never stored.</li>
      <li>Simple visit statistics, kept on this site’s own database: which page was opened, the website you came from, your country and city (from Cloudflare, not GPS), phone or computer, browser, time on page, and clicks on the call, WhatsApp, email and quote buttons.</li>
      <li>No cookies and no ad tracking. Visits are grouped with a one-way scrambled code made from your IP address and browser that changes every day, so you can’t be followed from one day to the next. If your browser sends “Do Not Track” or “Global Privacy Control”, nothing is counted. Visit statistics are deleted after about 13 months.</li>
    </ul>
    <h2>How it’s used</h2>
    <ul>
      <li>Only to reply to your enquiry and, if you become a client, to provide the service.</li>
      <li>I never sell, rent or share your details for marketing.</li>
    </ul>
    <h2>Where it’s stored</h2>
    <p>Enquiries are stored in a Cloudflare D1 database in the Asia-Pacific region and sent to me by email through Zoho ZeptoMail. Both encrypt data in transit and at rest. Enquiries that don’t become projects are deleted after 12 months.</p>
    <h2>Your rights</h2>
    <p>Under India’s Digital Personal Data Protection Act, 2023 you can ask to see, correct or delete your data. Email <a href="mailto:${SITE.email}" data-s-email>${SITE.email}</a> and I’ll do it within 30 days.</p>
  </div>
</section>`;

const terms = `
<section class="sec">
  <div class="wrap prose">
    <p class="label">Legal</p>
    <h1>Terms of Service</h1>
    <p class="muted">Last updated ${UPDATED.terms}</p>
    <p>These terms apply to the website design, development and management services provided by ${esc(SITE.brand)} (“I”, “me”) to you, the client. Sending an enquiry is free and does not commit you to anything. These terms become binding only when you accept a written quote.</p>
    <h2>1. Quotes and prices</h2>
    <ul>
      <li>Every project starts with a written quote that sets out the scope, the price, the payment schedule and the expected timeline.</li>
      <li>The quoted price is fixed for the agreed scope. Work outside that scope is quoted separately and only starts once you approve it.</li>
      <li>Prices are in Indian rupees. GST is added where applicable.</li>
    </ul>
    <h2>2. Payment</h2>
    <ul>
      <li>One-time builds: an advance confirms your booking, and the balance is due after you have reviewed and approved the design, before the website is launched and handed over.</li>
      <li>Managed plan: a one-time setup fee, then a monthly fee invoiced in advance. Invoices are due by the date shown on them.</li>
      <li>If an invoice stays unpaid for more than 15 days after its due date, I may pause work or the managed service until it is settled.</li>
    </ul>
    <h2>3. Timelines and your input</h2>
    <p>The schedule for each project is agreed in the quote. It depends on receiving your text, photos, logo and feedback on time. If a project is waiting on content from you for more than 30 days, I may reschedule it.</p>
    <h2>4. Changes and fixes</h2>
    <ul>
      <li>Each quote includes rounds of changes during the design stage.</li>
      <li>One-time builds include 15 days of free fixes after launch for anything that does not work as agreed.</li>
      <li>On the managed plan, updates to text, prices and photos are included as described on the pricing section of this website.</li>
    </ul>
    <h2>5. Managed plan and cancellation</h2>
    <p>The managed plan runs month to month with no minimum term. You can cancel at any time by email or WhatsApp; the service continues until the end of the month already paid for. Fees already paid are not refunded.</p>
    <h2>6. Ownership</h2>
    <ul>
      <li>Your domain name is registered in your name. Your content and the enquiries your website receives belong to you.</li>
      <li>Once the project is paid in full, you own the finished website and can ask for a full copy of its files at any time.</li>
      <li>I may show the finished website in my portfolio unless you ask me not to.</li>
    </ul>
    <h2>7. Your responsibilities</h2>
    <p>You confirm that you have the right to use the text, images, logos and other material you send me, and that your website will not be used for anything unlawful, misleading or harmful.</p>
    <h2>8. Third-party services and search results</h2>
    <p>Websites rely on third-party services such as domain registrars, hosting, email and Google tools, each with their own terms. Every website is built to follow search-engine guidelines, but no one can guarantee a particular position in Google or any other search engine, and I do not promise one.</p>
    <h2>9. Liability</h2>
    <p>I take reasonable care with all work. To the extent the law allows, my total liability for any claim relating to a project is limited to the fees you paid for that project, or for the managed plan, the fees paid in the previous three months. I am not liable for indirect losses such as lost profit or lost business.</p>
    <h2>10. Privacy</h2>
    <p>How your personal data is handled is explained in the <a href="/privacy/">Privacy Policy</a>.</p>
    <h2>11. Governing law</h2>
    <p>These terms are governed by the laws of India. Any dispute will first be discussed in good faith; if it cannot be resolved, the courts of Rajasthan will have jurisdiction.</p>
    <h2>12. Changes to these terms</h2>
    <p>I may update these terms from time to time. The version in force when you accept a quote applies to that project.</p>
    <h2>Contact</h2>
    <p>Questions about these terms: <a href="mailto:${SITE.email}" data-s-email>${SITE.email}</a>.</p>
  </div>
</section>`;

const SOFT_FAQ = [
  ['What kind of businesses is this for?', 'Any business where enquiries, bookings, stock or follow-ups are handled by hand today. If your team spends hours copying details between WhatsApp, notebooks and spreadsheets, there is usually something worth automating.'],
  ['Do I have to change how my team works?', 'As little as possible. I start by understanding how you work today, then build the system around it. Your team gets a short training session and a simple guide.'],
  ['Will it work on phones?', 'Yes. Everything works in the browser on a phone, tablet or computer, so your team can use it wherever they work and you can check reports from anywhere.'],
  ['Who owns the data?', 'You do. Your customer and business data stays in your account, and you can export it at any time.'],
  ['Can it send WhatsApp messages automatically?', 'Yes, through the official WhatsApp Business Platform. Messages such as booking confirmations and reminders are sent from your business number. WhatsApp charges a small fee per message, which I explain clearly in the quote.'],
  ['Can it connect to tools I already use?', 'Usually, yes. Website forms, Facebook and Google lead forms, Google Sheets, payment links and many other tools can be connected.'],
  ['How is it priced?', 'Each system is quoted after a free call, based on what it needs to do. You get a fixed, written quote, and can start small and add more later.'],
];
const software = `
<section class="sec soft-hero">
  <div class="wrap">
    <p class="label">Business software and automation</p>
    <h1>Custom software that runs the busy parts of your business</h1>
    <p class="lede">Lead tracking, bookings, WhatsApp reminders, stock and invoices, built around the way your business already works. For growing businesses and teams across India.</p>
    <div class="actions"><a class="btn btn--lg" href="/?need=system#contact">Discuss your requirement</a><a class="btn btn--lg btn--ghost" href="#modules">See what I build</a></div>
    <ul class="reassure"><li>Free requirement call</li><li>Fixed, written quote</li><li>Your data stays yours</li></ul>
  </div>
</section>

<section class="sec sec--alt" aria-labelledby="pain-h">
  <div class="wrap">
    <div class="head"><p class="label">Sound familiar?</p><h2 id="pain-h">Where growing businesses lose customers</h2></div>
    <div class="qa">
      <article><q>We forget to call people back.</q><p>Enquiries arrive by phone, WhatsApp, website and walk-in. Without one list, some are never followed up, and those customers buy elsewhere.</p></article>
      <article><q>Half the bookings don’t show up.</q><p>Without reminders, people forget appointments and visits. An automatic WhatsApp reminder the day before makes a real difference.</p></article>
      <article><q>I don’t know what my team is doing.</q><p>When everything is in personal phones and notebooks, the owner can’t see what is happening until it is too late.</p></article>
    </div>
  </div>
</section>

<section class="sec" id="modules" aria-labelledby="mod-h">
  <div class="wrap">
    <div class="head"><p class="label">What I build</p><h2 id="mod-h">Pick the pieces your business needs</h2><p>Start with what hurts most today. More can be added later without starting again.</p></div>
    <div class="feat">
      <article><span class="feat-ic">${icon('users')}</span><h3>Lead and customer tracking</h3><p>Every enquiry in one list with its source, status and next step. Nothing is lost when someone is on leave.</p></article>
      <article><span class="feat-ic">${icon('message')}</span><h3>WhatsApp automation</h3><p>Instant replies to new enquiries, booking confirmations and reminders, sent from your business number.</p></article>
      <article><span class="feat-ic">${icon('calendar')}</span><h3>Bookings and appointments</h3><p>Customers pick a slot online. Your team sees the day’s schedule, and reminders go out on their own.</p></article>
      <article><span class="feat-ic">${icon('boxes')}</span><h3>Stock and catalogue</h3><p>Keep stock in one place and show customers what is available, with photos and prices, on any phone.</p></article>
      <article><span class="feat-ic">${icon('receipt')}</span><h3>Quotes, invoices and payments</h3><p>GST invoices and quotes in a click, with UPI payment links and a record of who has paid.</p></article>
      <article><span class="feat-ic">${icon('chart')}</span><h3>Owner dashboard</h3><p>Enquiries, bookings, sales and team activity on one screen, with a daily summary on WhatsApp or email.</p></article>
      <article><span class="feat-ic">${icon('shield')}</span><h3>Staff logins and permissions</h3><p>Each person sees only what they need. Every change is recorded, so you always know who did what.</p></article>
      <article><span class="feat-ic">${icon('plug')}</span><h3>Connections to your tools</h3><p>Website forms, Facebook and Google lead forms, Google Sheets and payment gateways, connected so data flows on its own.</p></article>
      <article><span class="feat-ic">${icon('phone')}</span><h3>Works on every device</h3><p>Runs in the browser on phones, tablets and computers. Nothing to install, and nothing to maintain on your side.</p></article>
    </div>
  </div>
</section>

<section class="sec sec--ink" aria-labelledby="dealer-h">
  <div class="wrap soft-dealer">
    <div>
      <p class="label">How it works</p>
      <h2 id="dealer-h">What happens to one enquiry, with the system in place</h2>
      <p>A customer fills in the form on your website at 10 pm. They get a WhatsApp reply straight away with your price list and a link to book a time. The enquiry lands in your team’s list with a follow-up date. The customer gets a reminder the evening before, and you see the day’s numbers in your morning summary.</p>
    </div>
    <ol class="soft-flow">
      <li><b>Enquiry arrives</b><span>Website, Facebook, call or walk-in</span></li>
      <li><b>Instant WhatsApp reply</b><span>Price list and booking link</span></li>
      <li><b>Visit or call booked</b><span>Time confirmed, team member assigned</span></li>
      <li><b>Reminder sent</b><span>The evening before, automatically</span></li>
      <li><b>Follow-up tracked</b><span>Until the booking or a clear no</span></li>
    </ol>
  </div>
</section>

<section class="sec" aria-labelledby="how-h">
  <div class="wrap">
    <div class="head"><p class="label">How we work together</p><h2 id="how-h">Clear steps, and you see progress throughout</h2></div>
    <ol class="steps">
      <li><small>Step 1</small><h3>Understand</h3><p>A free call, or a visit where practical, to see how your business works today and where time is lost.</p></li>
      <li><small>Step 2</small><h3>Plan and quote</h3><p>A short written plan of what the system will do, with a fixed price.</p></li>
      <li><small>Step 3</small><h3>Build and review</h3><p>Built in stages. You try each part and tell me what to change.</p></li>
      <li><small>Step 4</small><h3>Train and support</h3><p>Your team is trained, and I stay available for fixes, changes and new features.</p></li>
    </ol>
  </div>
</section>

<section class="sec sec--alt" aria-labelledby="sfaq-h">
  <div class="wrap">
    <div class="head"><p class="label">Questions</p><h2 id="sfaq-h">Things business owners usually ask</h2></div>
    <div class="faq">${SOFT_FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
  </div>
</section>

<section class="band">
  <div class="wrap">
    <div><h2>Tell me how your business works. <em>I’ll show you what to automate.</em></h2><p>The first call is free and there is no obligation.</p></div>
    <a class="btn btn--lg btn--light" href="/?need=system#contact">Discuss your requirement</a>
  </div>
</section>`;

const notFound = `
<section class="nf" aria-labelledby="nf-h">
  <div class="wrap nf-grid">
    <div class="nf-copy">
      <p class="label">Error 404</p>
      <h1 id="nf-h">This page isn’t here any more.</h1>
      <p class="lede">The link may be old, or the address has a small typo. The rest of the site is working, so pick up from one of the pages below.</p>
      <div class="actions"><a class="btn btn--lg" href="/">Go to the home page</a><a class="btn btn--lg btn--ghost" href="/#contact">Get a free quote</a></div>
    </div>
    <div class="nf-card" aria-hidden="true">
      <div class="nf-code"><span>4</span><span class="nf-zero"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><circle cx="27" cy="27" r="17"/><path d="m40 40 14 14"/></svg></span><span>4</span></div>
      <div class="nf-bar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="nf-url">sunilbishnoi.co.in<b data-nf-path>/this-page</b></span></div>
      <p class="nf-none">No page found at this address</p>
      <div class="nf-ghost"><i></i><i></i><i></i></div>
    </div>
  </div>
  <div class="wrap">
    <h2 class="nf-h">Where most people are heading</h2>
    <ul class="nf-links">
      <li><a href="/">${icon('home')}<span><b>Home</b><small>Websites for any business</small></span></a></li>
      <li><a href="/#prices">${icon('receipt')}<span><b>Prices</b><small>Built once, or managed every month</small></span></a></li>
      <li><a href="/business-software/">${icon('chart')}<span><b>Business software</b><small>Enquiry tracking, bookings, WhatsApp automation</small></span></a></li>
      <li><a href="/#contact">${icon('message')}<span><b>Free quote</b><small>Tell me what you need, I’ll send a fixed price</small></span></a></li>
    </ul>
  </div>
</section>`;

// Admin shell: all content is rendered by admin.js after login.
const admin = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>Admin · Sunil Bishnoi</title>
<link rel="icon" href="data:,">
${fontPreload}
<link rel="stylesheet" href="${asset.adminCss}">
<script type="module" src="${asset.adminJs}"></script>
</head>
<body>
<div id="app" aria-live="polite"><p class="boot">Loading…</p></div>
</body>
</html>`;

// ---------- write ----------
async function write(rel, html) {
  const file = join(OUT, rel);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html);
}
await write('index.html', page({ path: '/', title: 'Website Design for Small Businesses in India — From ₹4,999 | Sunil Bishnoi', description: 'Web designer in Rajasthan building fast websites for any business in India. One-time build from ₹4,999 or fully managed from ₹999 a month, plus custom software and WhatsApp automation.', body: home, schema: [faqLd(FAQ)] }));
await write('privacy/index.html', page({ path: '/privacy/', title: 'Privacy policy | Sunil Bishnoi', description: 'What data this site collects, why, and how to have it deleted.', body: privacy }));
await write('terms/index.html', page({ path: '/terms/', title: 'Terms of Service | Sunil Bishnoi', description: 'The terms for website design, development and managed website services from Sunil Bishnoi.', body: terms }));
await write('business-software/index.html', page({ path: '/business-software/', title: 'Custom Business Software & Automation in India — CRM, Bookings, WhatsApp | Sunil Bishnoi', description: 'Custom software for Indian businesses: enquiry tracking (CRM), appointment and booking systems, WhatsApp reminders, stock and GST invoices. Built around how your business works.', body: software, schema: [faqLd(SOFT_FAQ), { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE.url}/` }, { '@type': 'ListItem', position: 2, name: 'Business software', item: `${SITE.url}/business-software/` }] }, { '@context': 'https://schema.org', '@type': 'Service', name: 'Custom business software and automation', serviceType: 'Business software development', provider: { '@id': `${SITE.url}/#business` }, areaServed: { '@type': 'Country', name: 'India' }, url: `${SITE.url}/business-software/` }] }));
await write('404.html', page({ path: '/404', title: 'Page not found | Sunil Bishnoi', description: 'Page not found.', body: notFound, noindex: true }));
await write('admin/index.html', admin);
await write('admin/sw.js', await readFile('src/js/admin-sw.js', 'utf8'));

const today = new Date().toISOString().slice(0, 10);
await writeFile(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE.url}/</loc><lastmod>${today}</lastmod></url>
  <url><loc>${SITE.url}/privacy/</loc><lastmod>${today}</lastmod></url>
  <url><loc>${SITE.url}/business-software/</loc><lastmod>${today}</lastmod></url>
  <url><loc>${SITE.url}/terms/</loc><lastmod>${today}</lastmod></url>
  <url><loc>${SITE.url}/llms.txt</loc><lastmod>${today}</lastmod></url>
</urlset>
`);
// AI answer engines may read the public pages (GEO); private areas stay closed to everyone.
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended'];
await writeFile(join(OUT, 'robots.txt'), `User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin/

${AI_BOTS.map((b) => `User-agent: ${b}\nAllow: /\nDisallow: /api/\nDisallow: /admin/`).join('\n\n')}

Sitemap: ${SITE.url}/sitemap.xml
`);

// llms.txt: a plain summary AI assistants read to answer questions about this business.
await writeFile(join(OUT, 'llms.txt'), `# ${SITE.brand} — Websites for small businesses in India

> ${TAGLINE}

${SITE.brand} is an independent web and software developer based in Rajasthan, India. He builds fast, simple websites for any small business across India (shops, clinics, cafés, service providers, coaching centres, companies) and can look after them every month.

## Plans and prices (INR)
- One-time build: from ₹4,999. Mobile-friendly website, WhatsApp and call buttons, Google Maps, enquiry form, domain and Google setup. The client owns it.
- Fully managed: from ₹999 per month. Built, hosted, updated and maintained. Month to month, cancel any time.
- Only other cost: the domain name, usually ₹500–1,200 a year.

## Custom business software
- Enquiry tracking (CRM), appointment and booking systems, WhatsApp reminders and auto-replies, stock and GST invoices, owner dashboards with daily summaries.
- Built around how the business already works; quoted as a fixed price after a free call.
- Details: ${SITE.url}/business-software/

## Pages
- Home, plans and prices: ${SITE.url}/
- Business software and automation: ${SITE.url}/business-software/
- Privacy policy: ${SITE.url}/privacy/
- Terms of service: ${SITE.url}/terms/

## How it works
1. Free quote: a short call, then a fixed written price.
2. A preview link to check on a phone before anything goes live.
3. Build, Google setup, speed and security checks.
4. Goes live, with 15 days of free fixes.

## Frequently asked questions
${FAQ.map(([q, a]) => `- **${q}** ${a}`).join('\n')}

## Contact
- Free quote form: ${SITE.url}/#contact
- Email: ${SITE.email}
- Languages: English, Hindi
- Serves all of India (remotely), based in Rajasthan
`);
console.log('Built:', Object.values(asset).join(', '));
