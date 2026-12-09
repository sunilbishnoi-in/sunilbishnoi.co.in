// Build: bundle + minify JS/CSS with esbuild (content-hashed names), copy fonts, generate HTML.
// Run: npm run build   → output in ./public
import { build } from 'esbuild';
import { mkdir, writeFile, copyFile, rm, readdir } from 'node:fs/promises';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, NEEDS } from '../src/site.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public');
const ASSETS = join(OUT, 'assets');
const YEAR = new Date().getFullYear();

// ---------- assets ----------
await mkdir(join(ASSETS, 'fonts'), { recursive: true });
for (const f of await readdir(ASSETS)) if (/^(site|admin|main)-[A-Z0-9]+\.(js|css)$/i.test(f)) await rm(join(ASSETS, f));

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
const wa = (t) => (SITE.whatsapp ? `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(t)}` : '');
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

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
  slogan: 'Fast, simple websites for any business in India.',
  areaServed: [{ '@type': 'Country', name: 'India' }, { '@type': 'State', name: 'Rajasthan' }],
  knowsAbout: ['Website design', 'Website development', 'Small business websites', 'Local SEO', 'Google Business Profile', 'Website maintenance', 'Online booking and payments'],
  availableLanguage: ['English', 'Hindi'],
  openingHoursSpecification: { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '10:00', closes: '19:00' },
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: 'Website plans',
    itemListElement: [
      { '@type': 'Offer', name: 'One-time website build', description: 'A fast, mobile-friendly website you own: design, build, domain and Google setup.', price: '4999', priceCurrency: 'INR', itemOffered: { '@type': 'Service', name: 'Website design and development' } },
      { '@type': 'Offer', name: 'Fully managed website', description: 'Website built, hosted, updated and looked after every month.', priceCurrency: 'INR', priceSpecification: { '@type': 'UnitPriceSpecification', price: '999', priceCurrency: 'INR', unitText: 'MONTH' }, itemOffered: { '@type': 'Service', name: 'Website management and maintenance' } },
    ],
  },
});
const WEBSITE = { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${SITE.url}/#website`, url: SITE.url, name: SITE.brand, inLanguage: 'en-IN', publisher: { '@id': `${SITE.url}/#business` } };
const PERSON = { '@context': 'https://schema.org', '@type': 'Person', '@id': `${SITE.url}/#sunil`, name: SITE.brand, jobTitle: 'Web developer', worksFor: { '@id': `${SITE.url}/#business` }, homeLocation: { '@type': 'Place', name: 'Rajasthan, India' }, url: SITE.url };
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
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="wrap">
    <a class="brand" href="/">Sunil Bishnoi</a>
    <nav class="nav" id="nav" aria-label="Main">
      <a href="/#why">Why a website</a>
      <a href="/#options">Options</a>
      <a href="/#prices">Prices</a>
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
      <p>Independent web developer, ${esc(SITE.region)}. <a href="mailto:${SITE.email}">${SITE.email}</a></p>
    </div>
    <nav aria-label="Footer"><a href="/#prices">Prices</a><a href="/#contact">Contact</a><a href="/privacy/">Privacy</a><span>© ${YEAR}</span></nav>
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
      <p class="muted">Takes about a minute. I’ll reply within a day with a plan and a fixed price — and if a website won’t help you, I’ll tell you that too.</p>
      <ul class="facts">
        <li><span>Reply</span><span>Within 24 hours, Monday to Saturday</span></li>
        <li><span>Email</span><a href="mailto:${SITE.email}">${SITE.email}</a></li>
        ${w ? `<li><span>WhatsApp</span><a href="${w}" target="_blank" rel="noopener">Message me</a></li>` : ''}
        <li><span>Cost</span><span>The quote is free. No obligation.</span></li>
        <li><span>Privacy</span><span>Your number is only used to reply to you.</span></li>
      </ul>
    </div>
    <form class="form" id="lead-form" action="/api/lead" method="post" novalidate>
      <div class="form-top"><div><b>Get your free quote</b><small>About 1 minute · No obligation</small></div><span class="form-badge">Reply in 24h</span></div>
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
          <select id="f-plan" name="plan"><option value="not-sure" selected>Not sure yet — suggest one</option><option value="build">One-time build (from ₹4,999)</option><option value="managed">Fully managed (from ₹999/month)</option></select></div>
      </div>
      <div class="field"><label for="f-msg">Anything else? <small>— optional</small></label><textarea id="f-msg" name="message" maxlength="2000" placeholder="What does your business do? Do you have a website already?"></textarea></div>
      <div class="hp" aria-hidden="true"><label for="f-web">Leave empty</label><input id="f-web" name="website" tabindex="-1" autocomplete="off"></div>
      ${SITE.turnstileSiteKey ? `<div class="cf-turnstile" data-sitekey="${SITE.turnstileSiteKey}"></div>` : ''}
      <div class="form-error" role="alert"></div>
      <button class="btn btn--lg btn--block" type="submit">Send my request</button>
      <p class="legal">Free and without obligation. By sending this you agree to the <a href="/privacy/">privacy policy</a>.</p>
    </form>
  </div>
</section>
<dialog class="done" id="done" aria-labelledby="done-h">
  <div class="in">
    <div class="tick" aria-hidden="true"></div>
    <h2 id="done-h">Thank you<span data-name></span></h2>
    <p>I’ve got your request and will contact you on <b data-phone></b> within 24 hours.</p>
    <p class="done-mail" data-mail hidden>A confirmation is on its way to <b data-email></b>.</p>
    <div class="ref">Reference <b data-ref></b></div>
    <form method="dialog"><button class="btn btn--block" type="submit">Done</button></form>
  </div>
</dialog>
<div class="dock" id="dock" aria-hidden="true"><a class="btn btn--block" href="#contact" tabindex="-1">Get a free quote</a></div>`;
}

const FAQ = [
  ['How long does it take?', 'A one-page site takes 2–3 days. A site with 5–8 pages takes about a week. Larger sites take 2–3 weeks. You get a preview link to check on your phone before anything goes live.'],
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
  ['How do payments work?', '50% to start and 50% once you approve the design, before it goes live. UPI or bank transfer, with a proper invoice. The managed plan is billed monthly, or yearly with two months free.'],
];

const home = `
<section class="hero">
  <div class="wrap hero-grid">
    <div>
      <p class="label">Websites for any business</p>
      <h1>Your business deserves a website that <em>brings in customers.</em></h1>
      <p class="lede">A fast, professional website that shows up on Google and turns visitors into calls and WhatsApp messages. I build it for you — and if you like, I look after it every month so you never have to think about it.</p>
      <div class="actions">
        <a class="btn btn--lg" href="#contact">Get a free quote</a>
        <a class="btn btn--lg btn--ghost" href="#prices">See prices</a>
      </div>
      <ul class="reassure"><li>Fixed price from ₹4,999</li><li>See the design before paying in full</li><li>Live in about a week</li></ul>
    </div>
    <div class="stage" aria-hidden="true">
      <div class="scene">
        <div class="phone">
          <div class="screen">
            <div class="s-top"><i></i><i></i><i></i></div>
            <div class="s-hero"><b>Your business</b><span>Open today · 10 am – 8 pm</span></div>
            <div class="s-btns"><span>Call</span><span class="s-wa">WhatsApp</span></div>
            <div class="s-card"><i></i><i></i><i></i></div>
            <div class="s-card s-card--b"><i></i><i></i></div>
            <div class="s-map"><span></span></div>
          </div>
        </div>
        <div class="float f-search"><small>yourbusiness.in</small><b>Your Business — near you</b><span><i>★★★★★</i> 4.9 · Open now</span></div>
        <div class="float f-lead"><span class="dot"></span><div><b>New enquiry</b><small>Priya wants a quote · just now</small></div></div>
        <div class="float f-price"><small>One-time build</small><b>₹4,999</b><small>Live in about a week</small></div>
      </div>
    </div>
  </div>
</section>

<section class="sec sec--alt" id="why" aria-labelledby="why-h">
  <div class="wrap">
    <div class="head"><p class="label">Why a website</p><h2 id="why-h">The three reasons people put it off — and why they don’t hold up</h2></div>
    <div class="qa">
      <article><q>I already have Instagram and WhatsApp.</q><p>Keep them. But people searching Google for what you do won’t find an Instagram post. A website is the one place you own, that shows up in search, and that looks the same to everyone.</p></article>
      <article><q>Websites are too expensive.</q><p>A good one-page site costs ₹4,999 once, and hosting is free. That’s less than most businesses spend on a month of printed flyers.</p></article>
      <article><q>I don’t have time to manage it.</q><p>You don’t have to. On the managed plan you send changes on WhatsApp and I make them — usually the same day.</p></article>
    </div>
  </div>
</section>

<section class="sec" aria-labelledby="does-h">
  <div class="wrap">
    <div class="head"><p class="label">What it does for you</p><h2 id="does-h">A website works for your business even when you don’t</h2><p>Nearly half of people in India who buy in a shop look it up online first (BCG, 2026). If they can’t find you, they find someone else. Here’s what a good website changes.</p></div>
    <div class="outcomes">
      <article><h3>People find you on Google</h3><p>When someone nearby searches for what you offer, your business shows up with your own page — not just a listing.</p></article>
      <article><h3>You look established</h3><p>A clean, fast site with your work, prices and reviews makes people trust you before they’ve met you.</p></article>
      <article><h3>Enquiries come in 24/7</h3><p>Call, WhatsApp and enquiry buttons on every page. Every message lands in your inbox, even at midnight.</p></article>
      <article><h3>Fewer repeat questions</h3><p>Timings, location, prices and services are all written down, so you spend less time answering the same calls.</p></article>
      <article><h3>Named in AI answers</h3><p>More people now ask Google’s AI, ChatGPT or Gemini “who does this near me?”. Clear pages with your services and prices give them something accurate to quote.</p></article>
      <article><h3>Your Google Maps listing works harder</h3><p>Your Business Profile links to a real website with photos, prices and a form — so people who find you on Maps can act straight away.</p></article>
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
        <div class="price">₹4,999 <small>onwards, paid once</small></div>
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
        <div class="price">₹999 <small>a month onwards, plus setup</small></div>
        <ul class="ticks">
          <li>Changes to text, prices and photos — just send them on WhatsApp</li>
          <li>Every enquiry saved, plus a short monthly report</li>
          <li>Daily backups, security updates, uptime checks</li>
          <li>Google Business Profile kept up to date</li>
          <li>Monthly invoice, cancel any time</li>
          <li>Direct support from me, same-day replies</li>
        </ul>
        <a class="btn" href="#contact" data-plan="managed">Ask about the managed plan</a>
      </article>
    </div>
  </div>
</section>

<section class="sec" aria-labelledby="feat-h">
  <div class="wrap">
    <div class="head"><p class="label">In every website</p><h2 id="feat-h">The things that actually matter</h2></div>
    <div class="feat">
      <div><h3>Fast on any phone</h3><p>Opens in under two seconds on 4G, even on a budget phone.</p></div>
      <div><h3>Easy to contact you</h3><p>Call, WhatsApp and an enquiry form on every page.</p></div>
      <div><h3>Found on Google</h3><p>Page titles, sitemap, structured data and Search Console set up.</p></div>
      <div><h3>Secure</h3><p>HTTPS, security headers and spam-protected forms as standard.</p></div>
      <div><h3>Easy to read</h3><p>Clear text, good contrast and big buttons. Works for everyone.</p></div>
      <div><h3>Yours</h3><p>Your domain, your content, your enquiries. No lock-in, ever.</p></div>
    </div>
  </div>
</section>

<section class="sec sec--alt" id="prices" aria-labelledby="prices-h">
  <div class="wrap">
    <div class="head"><p class="label">Prices</p><h2 id="prices-h">Fixed prices, written down</h2><p>You get a fixed quote before any work starts. If the scope doesn’t change, the price doesn’t either.</p></div>
    <table class="rates">
      <thead><tr><th>Package</th><th>What you get</th><th>One-time build</th><th>Fully managed</th></tr></thead>
      <tbody>
        <tr><td class="pkg">Starter</td><td data-k="What you get" class="muted">One page: about you, services and prices, photos, map, WhatsApp, enquiry form</td><td data-k="One-time build" class="amt">₹4,999</td><td data-k="Fully managed" class="amt">₹999<small> / month</small></td></tr>
        <tr><td class="pkg">Business</td><td data-k="What you get" class="muted">5–8 pages, gallery, reviews, booking or enquiry forms, full Google setup</td><td data-k="One-time build" class="amt">₹14,999</td><td data-k="Fully managed" class="amt">₹1,999<small> / month</small></td></tr>
        <tr><td class="pkg">Advanced</td><td data-k="What you get" class="muted">15+ pages, product catalogue, online payments, two languages, enquiry dashboard</td><td data-k="One-time build" class="amt">₹49,999<small>+</small></td><td data-k="Fully managed" class="amt">₹4,999<small> / month</small></td></tr>
      </tbody>
    </table>
    <p class="fine">For comparison: quotes for a basic business website in India commonly start around ₹15,000. Managed plans have a one-time setup fee: Starter ₹1,999, Business ₹4,999, Advanced quoted. Pay yearly and get two months free. GST extra where applicable.</p>
  </div>
</section>

<section class="sec" id="process" aria-labelledby="process-h">
  <div class="wrap">
    <div class="head"><p class="label">How it works</p><h2 id="process-h">From first message to live website in about a week</h2></div>
    <ol class="steps">
      <li><small>Day 1</small><h3>We talk</h3><p>15 minutes about your business and your customers. You get a fixed quote the same day.</p></li>
      <li><small>Day 2–3</small><h3>You see a draft</h3><p>A preview link you can open on your phone. Tell me what to change.</p></li>
      <li><small>Day 4–6</small><h3>I build it</h3><p>Pages, forms, domain, Google setup, speed and security checks.</p></li>
      <li><small>Day 7</small><h3>It goes live</h3><p>I hand it over — or keep looking after it on the managed plan.</p></li>
    </ol>
  </div>
</section>

<section class="sec sec--alt" aria-labelledby="about-h">
  <div class="wrap about-grid">
    <div class="about">
      <p class="label" id="about-h">Who you’ll work with</p>
      <blockquote>I’m Sunil, a full-stack developer from Rajasthan. You deal with me directly — the person who builds your website is the same person who answers your messages.</blockquote>
      <p class="muted">No agency layers, no account managers, no outsourcing. I take on a limited number of projects each month so each one gets proper attention.</p>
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
    <div class="faq">${FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
  </div>
</section>

<section class="band">
  <div class="wrap">
    <div><h2>Most websites are live in <em>about a week.</em></h2><p>Tell me about your business today — the quote is free.</p></div>
    <a class="btn btn--lg btn--light" href="#contact">Get a free quote</a>
  </div>
</section>
${contactBlock()}`;

const privacy = `
<section class="sec">
  <div class="wrap prose">
    <p class="label">Privacy</p>
    <h1>Privacy policy</h1>
    <p class="muted">Last updated ${new Date().toISOString().slice(0, 10)}</p>
    <p>This site is run by ${esc(SITE.brand)}. This page explains, in plain language, what I collect and why.</p>
    <h2>What I collect</h2>
    <ul>
      <li>What you type into the enquiry form: name and phone, and optionally email, business name, city and message.</li>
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
    <p>Under India’s Digital Personal Data Protection Act, 2023 you can ask to see, correct or delete your data. Email <a href="mailto:${SITE.email}">${SITE.email}</a> and I’ll do it within 30 days.</p>
  </div>
</section>`;

const notFound = `
<section class="sec">
  <div class="wrap center">
    <p class="label">404</p>
    <h1>This page doesn’t exist</h1>
    <p class="muted">It may have moved. The home page is a good place to start.</p>
    <a class="btn" href="/">Go to the home page</a>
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
await write('index.html', page({ path: '/', title: 'Websites for Small Businesses in India — Built or Fully Managed | Sunil Bishnoi', description: 'Fast, simple websites for any business in India. One-time build from ₹4,999, or fully managed from ₹999 a month. Fixed prices, live in about a week.', body: home, schema: [faqLd(FAQ)] }));
await write('privacy/index.html', page({ path: '/privacy/', title: 'Privacy policy | Sunil Bishnoi', description: 'What data this site collects, why, and how to have it deleted.', body: privacy }));
await write('404.html', page({ path: '/404', title: 'Page not found | Sunil Bishnoi', description: 'Page not found.', body: notFound, noindex: true }));
await write('admin/index.html', admin);

const today = new Date().toISOString().slice(0, 10);
await writeFile(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE.url}/</loc><lastmod>${today}</lastmod></url>
  <url><loc>${SITE.url}/privacy/</loc><lastmod>${today}</lastmod></url>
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

> ${SITE.brand} is an independent web developer based in Rajasthan, India. He builds fast, simple websites for any small business across India (shops, clinics, cafés, service providers, coaching centres, companies) and can look after them every month.

## Plans and prices (INR)
- One-time build: from ₹4,999. Mobile-friendly website, WhatsApp and call buttons, Google Maps, enquiry form, domain and Google setup. The client owns it.
- Fully managed: from ₹999 per month. Built, hosted, updated and maintained. Month to month, cancel any time.
- Only other cost: the domain name, usually ₹500–1,200 a year. Most websites go live in about a week.

## How it works
1. Free quote: a short call, then a fixed written price the same day.
2. A preview link in 2–3 days to check on a phone.
3. Build, Google setup, speed and security checks.
4. Live in about a week, with 15 days of free fixes.

## Frequently asked questions
${FAQ.map(([q, a]) => `- **${q}** ${a}`).join('\n')}

## Contact
- Free quote form: ${SITE.url}/#contact
- Email: ${SITE.email}
- Languages: English, Hindi
- Serves all of India (remotely), based in Rajasthan
`);
console.log('Built:', Object.values(asset).join(', '));
