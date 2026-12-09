// Static site generator (no dependencies). Run: node scripts/build.mjs
// Writes HTML pages, sitemap.xml and robots.txt into ./public
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, INDUSTRIES, BUSINESS_TYPES } from '../src/site.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public');
const VERSION = Date.now().toString(36);
const YEAR = new Date().getFullYear();

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wa = (text) => (SITE.whatsapp ? `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(text)}` : '');
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const pad = (n) => String(n).padStart(2, '0');

const BUSINESS = {
  '@context': 'https://schema.org',
  '@type': 'ProfessionalService',
  '@id': `${SITE.url}/#business`,
  name: `${SITE.brand} — Web Development`,
  founder: { '@type': 'Person', name: SITE.brand },
  url: SITE.url,
  email: SITE.email,
  image: `${SITE.url}/assets/og.svg`,
  description: 'Websites for small businesses, clinics, restaurants, shops and companies in India. One-time build from ₹4,999 or fully managed from ₹999 a month.',
  areaServed: { '@type': 'Country', name: 'India' },
  address: { '@type': 'PostalAddress', addressRegion: 'Rajasthan', addressCountry: 'IN' },
  priceRange: '₹4,999 – ₹49,999',
  ...(SITE.whatsapp ? { telephone: `+${SITE.whatsapp}` } : {}),
};

const faqSchema = (list) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: list.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});

function layout({ path, title, description, body, schema = [], noindex = false }) {
  const canonical = SITE.url + path;
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}
<meta name="theme-color" content="#f5f0e6">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE.brand)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE.url}/assets/og.svg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/style.css?v=${VERSION}">
<script src="/assets/main.js?v=${VERSION}" defer></script>
${[BUSINESS, ...schema].map(jsonLd).join('\n')}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="wrap">
    <a class="mark" href="/">Sunil Bishnoi<span>.</span></a>
    <nav class="menu" aria-label="Main">
      <a href="/#offers">Services</a>
      <a href="/#who">Who it’s for</a>
      <a href="/#prices">Prices</a>
      <a href="/#process">Process</a>
      <a href="/#faq">FAQ</a>
    </nav>
    <a class="btn btn--sm" href="/#contact">Get a quote</a>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="foot">
  <div class="wrap">
    <div class="foot-grid">
      <div>
        <a class="mark" href="/">Sunil Bishnoi<span>.</span></a>
        <p class="muted">Independent web developer in ${esc(SITE.region)}. I build and look after websites for small businesses, clinics and companies across India.</p>
        <p><a href="mailto:${SITE.email}">${SITE.email}</a></p>
      </div>
      <div>
        <h4>Websites for</h4>
        <ul>${INDUSTRIES.map((i) => `<li><a href="/${i.slug}/">${esc(i.name)}</a></li>`).join('')}</ul>
      </div>
      <div>
        <h4>More</h4>
        <ul>
          <li><a href="/#prices">Prices</a></li>
          <li><a href="/#process">How it works</a></li>
          <li><a href="/#contact">Contact</a></li>
          <li><a href="/privacy/">Privacy policy</a></li>
        </ul>
      </div>
    </div>
    <div class="foot-end">
      <span>© ${YEAR} ${esc(SITE.brand)}</span>
      <span>This site loads no trackers and no cookies.</span>
    </div>
  </div>
</footer>
</body>
</html>`;
}

// ---------------- Shared blocks ----------------
function contact(defaultType = '') {
  const w = wa('Hi Sunil, I need a website for my business.');
  return `
<section class="sec" id="contact" aria-labelledby="contact-h">
  <div class="wrap contact">
    <div class="side">
      <p class="mono accent">Get a quote</p>
      <h2 id="contact-h">Tell me about your business</h2>
      <p>I’ll reply within a day with a rough plan and a fixed price. No sales calls, no pressure — if a website won’t help you, I’ll say so.</p>
      <ul class="facts">
        <li><span class="mono">Reply</span><span>Within 24 hours, Mon–Sat</span></li>
        <li><span class="mono">Email</span><a href="mailto:${SITE.email}">${SITE.email}</a></li>
        ${w ? `<li><span class="mono">WhatsApp</span><a href="${w}" target="_blank" rel="noopener">Message me</a></li>` : ''}
        <li><span class="mono">Privacy</span><span>Your number is only used to reply to you.</span></li>
      </ul>
    </div>
    <form class="form" id="lead-form" action="/api/lead" method="post" novalidate>
      <div class="pair">
        <div class="field"><label for="f-name">Your name</label><input id="f-name" name="name" autocomplete="name" required minlength="2" maxlength="80"><span class="err" id="e-name"></span></div>
        <div class="field"><label for="f-phone">Phone or WhatsApp</label><input id="f-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" placeholder="98765 43210"><span class="err" id="e-phone"></span></div>
      </div>
      <div class="pair">
        <div class="field"><label for="f-business">Business name <small>(optional)</small></label><input id="f-business" name="business" autocomplete="organization" maxlength="120"></div>
        <div class="field"><label for="f-city">City <small>(optional)</small></label><input id="f-city" name="city" autocomplete="address-level2" maxlength="60"></div>
      </div>
      <div class="pair">
        <div class="field"><label for="f-type">Type of business</label>
          <select id="f-type" name="type" required><option value="">Choose one</option>${BUSINESS_TYPES.map((t) => `<option${t === defaultType ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
          <span class="err" id="e-type"></span></div>
        <div class="field"><label for="f-plan">Which option?</label>
          <select id="f-plan" name="plan"><option value="not-sure">Not sure yet</option><option value="build">One-time build</option><option value="managed">Fully managed</option></select></div>
      </div>
      <div class="field"><label for="f-email">Email <small>(optional — for a copy of your request)</small></label><input id="f-email" name="email" type="email" autocomplete="email" maxlength="120"><span class="err" id="e-email"></span></div>
      <div class="field"><label for="f-msg">Anything I should know? <small>(optional)</small></label><textarea id="f-msg" name="message" maxlength="2000" placeholder="e.g. I want customers to see my menu and order on WhatsApp"></textarea></div>
      <div class="hp" aria-hidden="true"><label for="f-web">Leave empty</label><input id="f-web" name="website" tabindex="-1" autocomplete="off"></div>
      ${SITE.turnstileSiteKey ? `<div class="cf-turnstile" data-sitekey="${SITE.turnstileSiteKey}" data-theme="light"></div>` : ''}
      <div class="form-error" role="alert"></div>
      <div><button class="btn" type="submit">Send request</button></div>
      <p class="legal">By sending this you agree to the <a href="/privacy/">privacy policy</a>.</p>
    </form>
  </div>
</section>
<dialog class="done" id="done" aria-labelledby="done-h">
  <div class="in">
    <div class="tick" aria-hidden="true">✓</div>
    <h2 id="done-h">Thank you<span data-name></span>.</h2>
    <p>I’ve got your request and will contact you on <b data-phone></b> within 24 hours.</p>
    <div class="ref"><span>Reference</span><b data-ref></b></div>
    <form method="dialog"><button class="btn" type="submit">Close</button></form>
  </div>
</dialog>`;
}

const band = `
<section class="band">
  <div class="wrap">
    <h2>Most sites are live in <em>about a week</em>. You see the design before you pay the balance.</h2>
    <a class="btn" href="#contact">Get a quote</a>
  </div>
</section>`;

// ---------------- Home ----------------
const HOME_FAQ = [
  ['How long does it take?', 'A one-page site takes 2–3 days. A business site with 5–8 pages takes about a week. Company sites take 2–3 weeks. You get a preview link to check on your phone before anything goes live.'],
  ['What’s the difference between the two options?', 'With the one-time build, I make the site and hand everything over — domain, code and logins. You own it and run it. With the managed plan, I also host it, keep it updated and backed up, make your changes, record enquiries and send you a short monthly report.'],
  ['Are there other costs?', 'Only the domain name, usually ₹500–1,200 a year, paid directly to the registrar in your name. Hosting is on Cloudflare, which is free for most small sites. No hidden charges.'],
  ['Will my site show up on Google?', 'Every site is built to be found: correct titles, a sitemap, structured data, Google Search Console, and help setting up your Google Business Profile. I can’t promise the #1 spot — nobody honestly can — but I make sure nothing technical holds you back.'],
  ['Can I make changes myself later?', 'Yes. On the one-time build you own everything and I show you how to edit text and prices. On the managed plan you just send me the change.'],
  ['How do payments work?', '50% to start, 50% when you approve the design and before it goes live. UPI or bank transfer, with a proper invoice. The managed plan is billed monthly, or yearly with two months free.'],
];

const homeBody = `
<section class="hero">
  <div class="wrap hero-grid">
    <div>
      <p class="mono kicker">Web developer · ${esc(SITE.region)}</p>
      <h1>Websites for the chai stall, the clinic <em>and</em> the factory.</h1>
      <p class="lede">I build fast, simple websites that help small businesses get found and get enquiries. Take it as a one-time build, or let me run it for you every month.</p>
      <div class="actions">
        <a class="btn" href="#contact">Get a quote</a>
        <a class="btn btn--line" href="#prices">See prices</a>
      </div>
    </div>
    <aside class="slip" aria-label="Example: what the Starter website includes">
      <header><b>Starter website</b><span class="mono">Estimate</span></header>
      <ul>
        <li><span>One-page design, phone-first</span><span>incl.</span></li>
        <li><span>Menu / services with prices</span><span>incl.</span></li>
        <li><span>WhatsApp &amp; call buttons</span><span>incl.</span></li>
        <li><span>Google Maps &amp; opening hours</span><span>incl.</span></li>
        <li><span>Enquiry form to your email</span><span>incl.</span></li>
        <li><span>Hosting on Cloudflare</span><span>₹0/mo</span></li>
      </ul>
      <div class="total"><span class="mono">Total, one time</span><strong>₹4,999</strong></div>
      <footer>Domain extra (~₹600/yr). Ready in 2–3 days.</footer>
    </aside>
  </div>
</section>

<section class="sec" id="offers" aria-labelledby="offers-h">
  <div class="wrap">
    <div class="sec-head">
      <span class="mono">01 — Two ways to work</span>
      <h2 id="offers-h">Buy it once, or hand it over completely.</h2>
    </div>
    <div class="offers">
      <article class="offer">
        <span class="mono">Option A</span>
        <h3>One-time build</h3>
        <p class="muted">I build your site, put it online and hand over everything. You own it and you run it.</p>
        <div class="price">₹4,999 <small>onwards, paid once</small></div>
        <ul class="checks">
          <li>Design made for your business, not a template</li>
          <li>Domain and free Cloudflare hosting set up in your name</li>
          <li>Enquiry form, WhatsApp and call buttons</li>
          <li>Google Search Console and sitemap</li>
          <li>All code and logins handed over</li>
          <li>15 days of free fixes after launch</li>
        </ul>
        <a class="btn btn--line" href="#contact" data-plan="build">Ask about a one-time build</a>
      </article>
      <article class="offer">
        <span class="mono tag">Most clients choose this</span>
        <h3>Fully managed</h3>
        <p class="muted">Everything in Option A, and then I look after it every month so you don’t have to think about it.</p>
        <div class="price">₹999 <small>a month onwards, plus setup</small></div>
        <ul class="checks">
          <li>Menu, price and photo changes — just send them on WhatsApp</li>
          <li>Every enquiry saved, plus a monthly report</li>
          <li>Daily backups, security updates, uptime checks</li>
          <li>Google Business Profile kept up to date</li>
          <li>Monthly billing with GST invoice</li>
          <li>Direct WhatsApp support, same-day replies</li>
        </ul>
        <a class="btn" href="#contact" data-plan="managed">Ask about the managed plan</a>
      </article>
    </div>
  </div>
</section>

<section class="sec sec--tint" id="who" aria-labelledby="who-h">
  <div class="wrap">
    <div class="sec-head">
      <span class="mono">02 — Who it’s for</span>
      <h2 id="who-h">Built around how your customers actually look for you.</h2>
    </div>
    <div class="rows">
      ${INDUSTRIES.map((i, n) => `<a class="row" href="/${i.slug}/"><span class="n">${pad(n + 1)}</span><h3>${esc(i.name)}</h3><p>${esc(i.short)}</p><span class="arr" aria-hidden="true">→</span></a>`).join('')}
      <a class="row" href="#contact"><span class="n">${pad(INDUSTRIES.length + 1)}</span><h3>Something else</h3><p>Schools, hotels, CAs, lawyers, NGOs, real estate — tell me what you do.</p><span class="arr" aria-hidden="true">→</span></a>
    </div>
  </div>
</section>

<section class="sec" id="prices" aria-labelledby="prices-h">
  <div class="wrap">
    <div class="sec-head">
      <span class="mono">03 — Prices</span>
      <h2 id="prices-h">Fixed prices, written down.</h2>
      <p>You get a fixed quote before work starts. If the scope doesn’t change, the price doesn’t either.</p>
    </div>
    <div class="rate-wrap">
      <table class="rate">
        <thead><tr><th>Package</th><th>Good for</th><th>What’s included</th><th>One-time</th><th>Managed</th></tr></thead>
        <tbody>
          <tr><td>Starter</td><td class="muted">Food stalls, cafes, small shops</td><td class="muted">1 page, menu or services, WhatsApp, map</td><td class="amt">₹4,999</td><td class="amt">₹999<small>/mo</small></td></tr>
          <tr><td>Business</td><td class="muted">Clinics, salons, shops, coaching</td><td class="muted">5–8 pages, forms, gallery, reviews, SEO setup</td><td class="amt">₹14,999</td><td class="amt">₹1,999<small>/mo</small></td></tr>
          <tr><td>Company</td><td class="muted">Companies, manufacturers, multi-branch</td><td class="muted">15+ pages, catalogue, enquiry database, two languages</td><td class="amt">₹49,999<small>+</small></td><td class="amt">₹4,999<small>/mo</small></td></tr>
        </tbody>
      </table>
    </div>
    <p class="fine">Managed plans have a one-time setup fee: Starter ₹1,999, Business ₹4,999, Company quoted. Pay yearly and get two months free. Prices exclude GST where applicable.</p>
  </div>
</section>

<section class="sec sec--tint" id="process" aria-labelledby="process-h">
  <div class="wrap">
    <div class="sec-head">
      <span class="mono">04 — How it works</span>
      <h2 id="process-h">From first message to live site.</h2>
    </div>
    <div class="steps">
      <div class="step" data-day="1"><h3>We talk</h3><p>A 15-minute call about your business and customers. You get a fixed quote the same day.</p></div>
      <div class="step" data-day="2–3"><h3>You see a draft</h3><p>A preview link you can open on your phone. Tell me what to change.</p></div>
      <div class="step" data-day="4–6"><h3>I build it</h3><p>Pages, forms, domain, Google setup, speed and security checks.</p></div>
      <div class="step" data-day="7"><h3>It goes live</h3><p>I hand it over, or keep looking after it on the managed plan.</p></div>
    </div>
  </div>
</section>

<section class="sec" aria-labelledby="incl-h">
  <div class="wrap">
    <div class="sec-head">
      <span class="mono">05 — In every site</span>
      <h2 id="incl-h">The boring parts, done properly.</h2>
    </div>
    <ul class="cols">
      <li><b>Opens fast on a cheap phone</b><span>Under two seconds on 4G. No heavy page builders.</span></li>
      <li><b>HTTPS and security headers</b><span>Padlock in the browser, protection against common attacks.</span></li>
      <li><b>Spam-protected forms</b><span>Real enquiries reach your inbox; bots don’t.</span></li>
      <li><b>Found on Google</b><span>Titles, sitemap, structured data and Search Console.</span></li>
      <li><b>Readable by everyone</b><span>Proper contrast, large tap targets, works with screen readers.</span></li>
      <li><b>You own your data</b><span>Your domain, your enquiries. No lock-in.</span></li>
    </ul>
  </div>
</section>

<section class="sec sec--tint" aria-labelledby="about-h">
  <div class="wrap about">
    <span class="mono accent" id="about-h">06 — Who you’ll work with</span>
    <div>
      <p class="say">I’m Sunil, a full-stack developer. You deal with me directly — the person who writes the code also answers your WhatsApp.</p>
      <p class="muted">No agency layers and no account managers. I take on a limited number of projects each month so each one gets proper attention.</p>
    </div>
  </div>
</section>

<section class="sec" id="faq" aria-labelledby="faq-h">
  <div class="wrap">
    <div class="sec-head"><span class="mono">07 — Questions</span><h2 id="faq-h">Things people usually ask.</h2></div>
    <div class="faq">${HOME_FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
  </div>
</section>
${band}
${contact()}`;

// ---------------- Industry ----------------
function industryBody(i) {
  return `
<section class="hero">
  <div class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / ${esc(i.name)}</nav>
    <h1>${esc(i.h1)}</h1>
    <p class="lede">${esc(i.intro)}</p>
    <div class="actions"><a class="btn" href="#contact">Get a quote</a><a class="btn btn--line" href="/#prices">See prices</a></div>
  </div>
</section>
<section class="sec">
  <div class="wrap split">
    <div><h3>What usually goes wrong</h3><ul class="checks">${i.problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>
    <div><h3>What your site will have</h3><ul class="checks">${i.includes.map((f) => `<li>${esc(f)}</li>`).join('')}</ul></div>
  </div>
</section>
<section class="sec sec--tint">
  <div class="wrap">
    <div class="sec-head"><span class="mono">Options</span><h2>One-time or managed.</h2></div>
    <div class="offers">
      <div class="offer"><span class="mono">Option A</span><h3>One-time build</h3><p class="muted">You own it and run it. From ₹4,999, paid once.</p></div>
      <div class="offer"><span class="mono">Option B</span><h3>Fully managed</h3><p class="muted">Hosting, updates, enquiries and reports handled for you. From ₹999 a month.</p></div>
    </div>
  </div>
</section>
<section class="sec">
  <div class="wrap">
    <div class="sec-head"><span class="mono">Questions</span><h2>Common questions.</h2></div>
    <div class="faq">${i.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
  </div>
</section>
${contact(i.type)}`;
}

// ---------------- Privacy / 404 ----------------
const privacyBody = `
<section class="sec">
  <div class="wrap prose">
    <p class="mono accent">Privacy</p>
    <h1>Privacy policy</h1>
    <p class="muted">Last updated ${new Date().toISOString().slice(0, 10)}</p>
    <p>This site is run by ${esc(SITE.brand)}. This page explains what I collect and why, in plain language.</p>
    <h2>What I collect</h2>
    <ul>
      <li>What you type into the enquiry form: name, phone, and optionally email, business name, city and message.</li>
      <li>A one-way scrambled (hashed) version of your IP address, only to stop spam. I never store the IP itself.</li>
      <li>Anonymous page-view counts from Cloudflare Web Analytics. No cookies, no ad tracking.</li>
    </ul>
    <h2>How it’s used</h2>
    <ul>
      <li>Only to reply to your enquiry and, if you become a client, to provide the service.</li>
      <li>I never sell, rent or share your details for marketing.</li>
    </ul>
    <h2>Where it’s stored</h2>
    <p>Enquiries are stored in a Cloudflare D1 database and sent to me by email through Zoho ZeptoMail. Both encrypt data in transit and at rest. Enquiries that don’t become projects are deleted after 12 months.</p>
    <h2>Your rights</h2>
    <p>Under India’s Digital Personal Data Protection Act, 2023 you can ask to see, correct or delete your data. Email <a href="mailto:${SITE.email}">${SITE.email}</a> and I’ll do it within 30 days.</p>
  </div>
</section>`;

const notFoundBody = `
<section class="sec">
  <div class="wrap center">
    <p class="mono accent">404</p>
    <h1>This page doesn’t exist.</h1>
    <p class="muted">It may have moved. The home page is a good place to start.</p>
    <a class="btn" href="/">Go to the home page</a>
  </div>
</section>`;

// ---------------- Write ----------------
async function write(path, html) {
  const file = path.endsWith('.html') ? join(OUT, path) : join(OUT, path, 'index.html');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html);
}

const pages = [
  ['/', layout({
    path: '/',
    title: 'Websites for Small Businesses, Clinics & Restaurants in India | Sunil Bishnoi',
    description: 'Fast, simple websites for food stalls, clinics, shops, salons and companies. One-time build from ₹4,999, or fully managed from ₹999 a month.',
    body: homeBody,
    schema: [faqSchema(HOME_FAQ)],
  })],
  ...INDUSTRIES.map((i) => [`/${i.slug}/`, layout({
    path: `/${i.slug}/`,
    title: `${i.title} | ${SITE.brand}`,
    description: i.intro.length > 155 ? i.intro.slice(0, i.intro.lastIndexOf(' ', 152)) + '…' : i.intro,
    body: industryBody(i),
    schema: [
      faqSchema(i.faq),
      { '@context': 'https://schema.org', '@type': 'Service', serviceType: i.title, provider: { '@id': `${SITE.url}/#business` }, areaServed: 'India', offers: { '@type': 'Offer', priceCurrency: 'INR', price: '4999' } },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE.url}/` }, { '@type': 'ListItem', position: 2, name: i.name, item: `${SITE.url}/${i.slug}/` }] },
    ],
  })]),
  ['/privacy/', layout({ path: '/privacy/', title: `Privacy policy | ${SITE.brand}`, description: 'What data this site collects, why, and how to have it deleted.', body: privacyBody })],
];

for (const [p, html] of pages) await write(p, html);
await write('404.html', layout({ path: '/404', title: `Page not found | ${SITE.brand}`, description: 'Page not found.', body: notFoundBody, noindex: true }));

const today = new Date().toISOString().slice(0, 10);
await writeFile(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([p]) => `  <url><loc>${SITE.url}${p}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`);
await writeFile(join(OUT, 'robots.txt'), `User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${SITE.url}/sitemap.xml
`);

console.log(`Built ${pages.length + 1} pages → public/`);
