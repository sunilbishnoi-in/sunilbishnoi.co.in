// Static site generator (no dependencies). Run: node scripts/build.mjs
// Writes HTML pages, sitemap.xml and robots.txt into ./public
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, INDUSTRIES } from '../src/site.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public');
const VERSION = Date.now().toString(36); // cache-busting for css/js

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const waLink = (text) => SITE.whatsapp ? `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(text)}` : '';
const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

const ORG = {
  '@context': 'https://schema.org',
  '@type': 'ProfessionalService',
  '@id': `${SITE.url}/#business`,
  name: `${SITE.brand} — Web Design & Development`,
  url: SITE.url,
  email: SITE.email,
  image: `${SITE.url}/assets/og.svg`,
  description: 'Website design, development, hosting and management for small businesses, clinics, restaurants, shops and companies across India.',
  areaServed: { '@type': 'Country', name: 'India' },
  address: { '@type': 'PostalAddress', addressRegion: 'Rajasthan', addressCountry: 'IN' },
  priceRange: '₹₹',
  ...(SITE.whatsapp ? { telephone: `+${SITE.whatsapp}` } : {}),
};

function layout({ path, title, description, body, schema = [] }) {
  const canonical = SITE.url + path;
  const wa = waLink('Namaste! Mujhe website banwani hai.');
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta name="theme-color" content="#4f46e5">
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
${[ORG, ...schema].map(jsonLd).join('\n')}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="header">
  <div class="container">
    <a class="logo" href="/" aria-label="${esc(SITE.brand)} home"><span class="logo-mark" aria-hidden="true">SB</span>${esc(SITE.brand)}</a>
    <nav class="nav" aria-label="Main">
      <a href="/#services">Services</a>
      <a href="/#industries">Industries</a>
      <a href="/#pricing">Pricing</a>
      <a href="/#process">Process</a>
      <a href="/#faq">FAQ</a>
    </nav>
    <a class="btn btn--primary btn--sm" href="/#contact">Free consultation</a>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="footer">
  <div class="container">
    <div class="footer-grid">
      <div>
        <a class="logo" href="/"><span class="logo-mark" aria-hidden="true">SB</span>${esc(SITE.brand)}</a>
        <p class="mt">Fast, secure websites for street food stalls, clinics, shops and companies — built, hosted and managed in India.</p>
        <p><a href="mailto:${SITE.email}">${SITE.email}</a></p>
      </div>
      <div>
        <h4>Industries</h4>
        <ul>${INDUSTRIES.map((i) => `<li><a href="/${i.slug}/">${esc(i.name)}</a></li>`).join('')}</ul>
      </div>
      <div>
        <h4>Company</h4>
        <ul>
          <li><a href="/#pricing">Pricing</a></li>
          <li><a href="/#process">How we work</a></li>
          <li><a href="/#contact">Contact</a></li>
          <li><a href="/privacy/">Privacy policy</a></li>
        </ul>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© ${new Date().getFullYear()} ${esc(SITE.brand)}. All rights reserved.</span>
      <span>Hosted on Cloudflare · Made in India 🇮🇳</span>
    </div>
  </div>
</footer>
${wa ? `<a class="wa-float show" href="${wa}" target="_blank" rel="noopener" aria-label="Chat on WhatsApp">💬</a>` : ''}
</body>
</html>`;
}

// ---------- Shared blocks ----------
function contactSection(defaultType = '') {
  const wa = waLink('Namaste! Mujhe website banwani hai.');
  const opts = ['Street food / Cafe / Restaurant', 'Clinic / Doctor / Hospital', 'Shop / Retail', 'Salon / Gym / Coaching', 'Company / Manufacturer', 'Other'];
  return `
<section class="section section--soft" id="contact" aria-labelledby="contact-h">
  <div class="container contact-grid">
    <div>
      <span class="eyebrow">Free consultation</span>
      <h2 id="contact-h">Apne business ke baare mein batayein</h2>
      <p class="small big">24 ghante ke andar hum call / WhatsApp karenge — free website plan aur exact price ke saath. Koi obligation nahi.</p>
      <ul class="contact-list">
        <li><span aria-hidden="true">⚡</span><div><b>Reply within 24 hours</b>Mon–Sat, 9am–8pm</div></li>
        <li><span aria-hidden="true">📧</span><div><b>Email</b><a href="mailto:${SITE.email}">${SITE.email}</a></div></li>
        ${wa ? `<li><span aria-hidden="true">💬</span><div><b>WhatsApp</b><a href="${wa}" target="_blank" rel="noopener">Chat now</a></div></li>` : ''}
        <li><span aria-hidden="true">🔒</span><div><b>Your data is safe</b>Hum aapka number kabhi share / sell nahi karte.</div></li>
      </ul>
    </div>
    <form class="form" id="lead-form" action="/api/lead" method="post" novalidate>
      <div class="form-row">
        <label>Your name<input name="name" autocomplete="name" required maxlength="80" placeholder="Ramesh Kumar"></label>
        <label>Phone / WhatsApp<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" placeholder="98765 43210"></label>
      </div>
      <div class="form-row">
        <label>Business name<input name="business" autocomplete="organization" maxlength="120" placeholder="Shree Dental Clinic"></label>
        <label>City<input name="city" autocomplete="address-level2" maxlength="60" placeholder="Jodhpur"></label>
      </div>
      <div class="form-row">
        <label>Business type
          <select name="type" required>
            <option value="">Select…</option>
            ${opts.map((o) => `<option${o === defaultType ? ' selected' : ''}>${o}</option>`).join('')}
          </select>
        </label>
        <label>Plan
          <select name="plan">
            <option value="not-sure">Not sure yet</option>
            <option value="build">Build &amp; Handover (one-time)</option>
            <option value="managed">Fully Managed (monthly)</option>
          </select>
        </label>
      </div>
      <label>Email <span class="opt">(optional)</span><input name="email" type="email" autocomplete="email" maxlength="120" placeholder="you@example.com"></label>
      <label>Kya chahiye? <span class="opt">(optional)</span><textarea name="message" maxlength="2000" placeholder="Menu, appointment form, online payment…"></textarea></label>
      <div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
      ${SITE.turnstileSiteKey ? `<div class="cf-turnstile" data-sitekey="${SITE.turnstileSiteKey}" data-theme="light"></div>` : ''}
      <button class="btn btn--primary" type="submit">Get my free website plan →</button>
      <div class="form-status" role="status" aria-live="polite"></div>
      <p class="small">Submit karke aap hamari <a href="/privacy/">privacy policy</a> se agree karte hain.</p>
    </form>
  </div>
</section>`;
}

const ctaStrip = `
<section class="section pt0">
  <div class="container">
    <div class="cta-strip">
      <div><h2>Aaj hi apni website shuru karein</h2><p>Free consultation · 3–7 din mein live · Pehle design dekho, phir pay karo</p></div>
      <a class="btn btn--ghost" href="#contact">Book free call</a>
    </div>
  </div>
</section>`;

// ---------- Home ----------
const HOME_FAQ = [
  ['Website banane mein kitna time lagta hai?', 'Single-page website 2–3 din, business website 5–7 din, company website 2–3 hafte. Pehle design preview milta hai, approve karne ke baad live.'],
  ['Build & Handover aur Fully Managed mein kya fark hai?', 'Build & Handover mein hum website bana ke aapko de dete hain — ek baar payment, aage aap khud chalate ho. Fully Managed mein hosting, updates, backups, security, database aur monthly reports sab hum sambhalte hain — aap sirf business pe focus karo.'],
  ['Domain aur hosting ka kharcha alag hai?', 'Domain (.in / .com) lagbhag ₹500–1,200/saal hota hai. Hosting hum Cloudflare pe karte hain jo zyadatar websites ke liye free hai — koi hidden monthly hosting fee nahi.'],
  ['Kya website Google pe dikhegi?', 'Haan. Har website mein SEO basics, Google Search Console, sitemap, schema markup aur Google Business Profile guidance shaamil hai. Local searches ("clinic near me") ke liye optimize karte hain.'],
  ['Kya main baad mein khud changes kar sakta hoon?', 'Haan. Build & Handover mein aapko full ownership aur code milta hai. Managed plan mein WhatsApp pe change bhejo — hum kar denge.'],
  ['Payment kaise hoga?', '50% advance, 50% website live hone se pehle. UPI / bank transfer. Managed plan monthly ya yearly (2 mahine free).'],
];

const homeBody = `
<section class="hero">
  <div class="container hero-grid">
    <div>
      <span class="eyebrow">Web design for Bharat's businesses</span>
      <h1>Thele se leke company tak — <span class="hl">aapke business ki website</span>, 7 din mein</h1>
      <p class="lead">Street food, clinic, dukaan, salon ya factory — hum fast, secure aur Google-friendly website banate hain jo customers laaye. Banwa ke le jao, ya poora kaam humein de do.</p>
      <div class="hero-cta">
        <a class="btn btn--primary" href="#contact">Free website plan paayein →</a>
        <a class="btn btn--ghost" href="#pricing">Pricing dekhein</a>
      </div>
      <ul class="trust">
        <li>₹4,999 se shuru</li>
        <li>Pehle design, phir payment</li>
        <li>Mobile + Google ready</li>
      </ul>
    </div>
    <div class="mock" aria-hidden="true">
      <div class="mock-bar"><i></i><i></i><i></i><span>yourbusiness.in</span></div>
      <div class="mock-body">
        <div class="mock-hero"><b>Sharma Chaat Bhandar</b><small>Open today · 5pm – 11pm · ⭐ 4.8 (312)</small></div>
        <div class="mock-row">
          <div class="mock-card"><b>Pani Puri</b>₹40</div>
          <div class="mock-card"><b>Aloo Tikki</b>₹60</div>
          <div class="mock-card"><b>Dahi Bhalla</b>₹70</div>
        </div>
        <div class="mock-stats">
          <div><strong>+38%</strong>WhatsApp orders</div>
          <div><strong>1.1s</strong>Load time</div>
          <div><strong>#1</strong>on Google Maps</div>
        </div>
      </div>
    </div>
  </div>
</section>

<section class="section" id="services" aria-labelledby="svc-h">
  <div class="container">
    <div class="section-head">
      <span class="eyebrow">Do tarah ki service</span>
      <h2 id="svc-h">Aap chuno — sirf website, ya poori tension humari</h2>
      <p>Har business alag hai. Isliye do simple options.</p>
    </div>
    <div class="plans">
      <article class="plan">
        <h3>🧰 Build &amp; Handover</h3>
        <p class="who">Website bana ke aapko de dete hain. One-time payment — aage aap khud manage karo.</p>
        <div class="price">₹4,999 <small>se shuru · one-time</small></div>
        <ul class="ticks">
          <li>Custom design, mobile-first</li>
          <li>Domain + free Cloudflare hosting setup</li>
          <li>Contact / enquiry form + WhatsApp button</li>
          <li>Basic SEO + Google Search Console</li>
          <li>Full code &amp; ownership aapka</li>
          <li>15 din free support</li>
        </ul>
        <a class="btn btn--ghost" href="#contact" data-plan="build">Build &amp; Handover chahiye</a>
      </article>
      <article class="plan plan--featured">
        <span class="badge">Sabse popular</span>
        <h3>🚀 Fully Managed</h3>
        <p class="who">Website + hosting + updates + database + monthly billing &amp; reports — sab hum sambhalte hain.</p>
        <div class="price">₹999 <small>/ month se · + setup</small></div>
        <ul class="ticks">
          <li>Sab kuch Build plan wala, plus:</li>
          <li>Unlimited small updates (menu, prices, photos)</li>
          <li>Leads / appointments database + monthly report</li>
          <li>Daily backups, security monitoring, SSL</li>
          <li>Google Business Profile management</li>
          <li>Priority WhatsApp support</li>
        </ul>
        <a class="btn btn--primary" href="#contact" data-plan="managed">Managed plan chahiye</a>
      </article>
    </div>
  </div>
</section>

<section class="section section--soft" id="industries" aria-labelledby="ind-h">
  <div class="container">
    <div class="section-head">
      <span class="eyebrow">Kis business ke liye</span>
      <h2 id="ind-h">Har size, har industry</h2>
      <p>Har industry ke liye tested layout — jo usi type ke customers ko convert karta hai.</p>
    </div>
    <div class="grid grid-3">
      ${INDUSTRIES.map((i) => `<a class="card" href="/${i.slug}/"><div class="icon" aria-hidden="true">${i.icon}</div><h3>${esc(i.name)}</h3><p>${esc(i.short)}</p><span class="more">Details →</span></a>`).join('')}
      <a class="card" href="#contact"><div class="icon" aria-hidden="true">✨</div><h3>Kuch aur?</h3><p>NGO, school, hotel, real estate, CA, lawyer — batayein, plan bana denge.</p><span class="more">Ask us →</span></a>
    </div>
  </div>
</section>

<section class="section" id="pricing" aria-labelledby="price-h">
  <div class="container">
    <div class="section-head">
      <span class="eyebrow">Transparent pricing</span>
      <h2 id="price-h">Clear price, koi hidden charge nahi</h2>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Package</th><th>Kiske liye</th><th>Kya milega</th><th>Build &amp; Handover</th><th>Fully Managed</th></tr></thead>
        <tbody>
          <tr><td><strong>Starter</strong></td><td>Thela, cafe, chhoti dukaan</td><td>1 page, menu / services, WhatsApp, Maps</td><td><strong>₹4,999</strong></td><td><strong>₹999/mo</strong></td></tr>
          <tr><td><strong>Business</strong></td><td>Clinic, salon, shop, coaching</td><td>5–8 pages, forms, gallery, SEO, reviews</td><td><strong>₹14,999</strong></td><td><strong>₹1,999/mo</strong></td></tr>
          <tr><td><strong>Pro</strong></td><td>Multi-branch, company, manufacturer</td><td>15+ pages, catalogue, CRM database, multi-language</td><td><strong>₹49,999+</strong></td><td><strong>₹4,999/mo</strong></td></tr>
        </tbody>
      </table>
    </div>
    <p class="note">Managed plans mein one-time setup fee alag (Starter ₹1,999 · Business ₹4,999 · Pro on quote). Yearly payment pe 2 mahine free. Domain ka kharcha actual pe.</p>
  </div>
</section>

<section class="section section--soft" id="process" aria-labelledby="proc-h">
  <div class="container">
    <div class="section-head">
      <span class="eyebrow">Kaise kaam karte hain</span>
      <h2 id="proc-h">4 steps, 7 din, zero tension</h2>
    </div>
    <div class="steps">
      <div class="step"><h3>Free call</h3><p>15 min mein aapka business, customers aur goal samajhte hain.</p></div>
      <div class="step"><h3>Design preview</h3><p>2–3 din mein live preview link — mobile pe dekho, changes batao.</p></div>
      <div class="step"><h3>Build &amp; launch</h3><p>Domain, hosting, forms, SEO, Google setup — sab hum karte hain.</p></div>
      <div class="step"><h3>Grow</h3><p>Handover ya Managed — leads aate rahein, website fast aur safe rahe.</p></div>
    </div>
  </div>
</section>

<section class="section" aria-label="Why us">
  <div class="container">
    <div class="band">
      <div><strong>&lt;1.5s</strong><span>Load time on 4G</span></div>
      <div><strong>95+</strong><span>Google PageSpeed score</span></div>
      <div><strong>99.9%</strong><span>Uptime on Cloudflare</span></div>
      <div><strong>₹0</strong><span>Monthly hosting for most sites</span></div>
    </div>
  </div>
</section>

<section class="section section--soft" id="faq" aria-labelledby="faq-h">
  <div class="container">
    <div class="section-head"><span class="eyebrow">FAQ</span><h2 id="faq-h">Aksar puche jaane wale sawal</h2></div>
    <div class="faq">
      ${HOME_FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
    </div>
  </div>
</section>

${ctaStrip.replace('pt0', 'pb0')}
${contactSection()}
`;

const faqSchema = (list) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: list.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});

// ---------- Industry page ----------
function industryBody(i) {
  const typeMap = { 'clinic-website': 'Clinic / Doctor / Hospital', 'restaurant-website': 'Street food / Cafe / Restaurant', 'shop-website': 'Shop / Retail', 'salon-gym-coaching-website': 'Salon / Gym / Coaching', 'company-website': 'Company / Manufacturer' };
  return `
<section class="hero">
  <div class="container">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › ${esc(i.name)}</nav>
    <span class="eyebrow">${i.icon} ${esc(i.name)}</span>
    <h1>${esc(i.h1)}</h1>
    <p class="lead wide">${esc(i.intro)}</p>
    <div class="hero-cta">
      <a class="btn btn--primary" href="#contact">Free plan paayein →</a>
      <a class="btn btn--ghost" href="/#pricing">Pricing</a>
    </div>
  </div>
</section>
<section class="section">
  <div class="container grid grid-2">
    <div class="card"><h2 class="h2-sm">Problem jo hum solve karte hain</h2><ul class="ticks">${i.pains.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>
    <div class="card"><h2 class="h2-sm">Aapki website mein kya hoga</h2><ul class="ticks">${i.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul></div>
  </div>
</section>
<section class="section section--soft">
  <div class="container">
    <div class="section-head"><h2>Do options</h2></div>
    <div class="grid grid-2">
      <div class="card"><h3>🧰 Build &amp; Handover</h3><p>Ek baar payment, website aapki. ₹4,999 se shuru.</p></div>
      <div class="card"><h3>🚀 Fully Managed</h3><p>Hosting, updates, database, reports — sab humara. ₹999/month se.</p></div>
    </div>
  </div>
</section>
<section class="section">
  <div class="container">
    <div class="section-head"><h2>FAQ</h2></div>
    <div class="faq">${i.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
  </div>
</section>
${contactSection(typeMap[i.slug])}`;
}

// ---------- Privacy ----------
const privacyBody = `
<section class="section">
  <div class="container prose">
    <h1>Privacy Policy</h1>
    <p class="small">Last updated: ${new Date().toISOString().slice(0, 10)}</p>
    <p>${esc(SITE.brand)} ("we") respects your privacy. This page explains what we collect on ${SITE.url.replace('https://', '')} and why.</p>
    <h2>What we collect</h2>
    <ul>
      <li>Details you submit in our contact form: name, phone, email, business name, city and message.</li>
      <li>Basic technical data (IP address, browser) to prevent spam and abuse.</li>
      <li>Anonymous, cookie-free visit statistics via Cloudflare Web Analytics.</li>
    </ul>
    <h2>How we use it</h2>
    <ul>
      <li>Only to reply to your enquiry and provide our services.</li>
      <li>We never sell or rent your data. We do not use advertising cookies.</li>
    </ul>
    <h2>Where it is stored</h2>
    <p>Data is stored on Cloudflare (database) and Zoho Mail (email). Both use encryption in transit and at rest.</p>
    <h2>Your rights</h2>
    <p>Under India's Digital Personal Data Protection Act, 2023 you can ask us to access, correct or delete your data. Email <a href="mailto:${SITE.email}">${SITE.email}</a> and we will act within 30 days.</p>
  </div>
</section>`;

const notFoundBody = `
<section class="section">
  <div class="container center">
    <h1>404 — Page nahi mila</h1>
    <p>Ye page shayad move ho gaya hai.</p>
    <a class="btn btn--primary" href="/">Home pe jaayein</a>
  </div>
</section>`;

// ---------- Write ----------
async function page(path, html) {
  const file = path.endsWith('.html') ? join(OUT, path) : join(OUT, path, 'index.html');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html);
}

const pages = [];
pages.push(['/', layout({
  path: '/',
  title: 'Website Design for Small Business, Clinics & Restaurants in India | Sunil Bishnoi',
  description: 'Fast, secure, Google-ready websites for street food stalls, clinics, shops, salons and companies. Build & Handover from ₹4,999 or Fully Managed from ₹999/month.',
  body: homeBody,
  schema: [faqSchema(HOME_FAQ)],
})]);

for (const i of INDUSTRIES) {
  pages.push([`/${i.slug}/`, layout({
    path: `/${i.slug}/`,
    title: `${i.title} | ${SITE.brand}`,
    description: `${i.intro.slice(0, 150)}…`,
    body: industryBody(i),
    schema: [
      faqSchema(i.faq),
      { '@context': 'https://schema.org', '@type': 'Service', serviceType: i.title, provider: { '@id': `${SITE.url}/#business` }, areaServed: 'India', offers: { '@type': 'Offer', priceCurrency: 'INR', price: '4999' } },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: SITE.url + '/' }, { '@type': 'ListItem', position: 2, name: i.name, item: `${SITE.url}/${i.slug}/` }] },
    ],
  })]);
}
pages.push(['/privacy/', layout({ path: '/privacy/', title: `Privacy Policy | ${SITE.brand}`, description: 'How we collect, use and protect your data.', body: privacyBody })]);

for (const [p, html] of pages) await page(p, html);
await page('404.html', layout({ path: '/404', title: `Page not found | ${SITE.brand}`, description: 'Page not found.', body: notFoundBody }).replace('<head>', '<head>\n<meta name="robots" content="noindex">'));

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
