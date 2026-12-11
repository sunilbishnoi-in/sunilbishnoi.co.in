// Builds the industries pages inside Sunil's existing site, reusing his own HTML
// templates and CSS classes only. No new CSS is added anywhere.
// Runs after scripts/build.mjs (npm run build). Adds /industries/ pages, the
// homepage Industries section, sitemap and llms.txt entries, in public/.
// Usage: node scripts/industries.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IC, G, PLAN, D } from './industries/ext.mjs';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = SRC;
const ORIGIN = 'https://sunilbishnoi.co.in';
const read = (p) => readFileSync(join(SRC, p), 'utf8');
const write = (p, s) => { mkdirSync(dirname(join(OUT, p)), { recursive: true }); writeFileSync(join(OUT, p), s); };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lower1 = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${IC[k] || IC.spark}"/></svg>`;
const icOut = (k) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${IC[k] || IC.spark}"/></svg>`;
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const url = (path) => ORIGIN + path;
const byGroup = Object.keys(G).map((g) => ({ g, name: G[g], items: D.filter((d) => d.g === g) }));
const groupIcon = { health: 'health', food: 'cart', edu: 'cap', serv: 'brief', trade: 'factory', comm: 'lamp', auto: 'car' };
const NAV_LINK = '<a href="/industries/">Industries</a>';

// ---------- templates taken from his own pages ----------
const home = read('public/index.html');
if (home.includes('href="/industries/"')) { console.log('industries: already added, run npm run build first'); process.exit(0); }
const soft = read('public/business-software/index.html');
const mainAt = soft.indexOf('<main id="main">');
const softHead = soft.slice(0, mainAt);
const softTail = soft.slice(soft.indexOf('</main>'));

function addNav(html) {
  return html.replace(/(<nav class="nav" id="nav" aria-label="Main">[\s\S]*?<a href="\/business-software\/">Software<\/a>)/, `$1\n      ${NAV_LINK}`)
    .replace('<a href="/business-software/">Software</a><a href="/#contact">Contact</a>', `<a href="/business-software/">Software</a>${NAV_LINK}<a href="/#contact">Contact</a>`);
}

function page({ path, title, desc, schema, main }) {
  let h = softHead;
  const oldTitle = h.match(/<title>(.*?)<\/title>/)[1];
  const oldDesc = h.match(/<meta name="description" content="(.*?)">/)[1];
  h = h.split(oldTitle).join(esc(title)).split(oldDesc).join(esc(desc)).split(url('/business-software/')).join(url(path));
  h = h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\n?/g, '');
  h = h.replace('</head>', schema.map(ld).join('\n') + '\n</head>');
  const dock = '<div class="dock" id="dock" aria-hidden="true"><a class="btn btn--block" href="/?need=new#contact" tabindex="-1">Get a free quote</a></div>\n';
  const tail = softTail.includes('id="dock"') ? softTail : softTail.replace('<footer', dock + '<footer');
  return addNav(h + main + tail);
}

const crumbs = (list) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: list.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url(p) })) });
const PROVIDER = { '@id': url('/#business') };

// ---------- 1. homepage: nav link, Industries section, one FAQ ----------
{
  let h = addNav(home);
  const groups = byGroup.map(({ g, name, items }) =>
    `      <article>${icOut(groupIcon[g])}<h3>${esc(name)}</h3><ul class="ind-tags">${items.map((d) => `<li><a href="/industries/${d.s}/">${esc(d.n)}</a></li>`).join('')}</ul></article>`).join('\n');
  const sec = `<section class="sec" id="industries" aria-labelledby="ind-h">
  <div class="wrap">
    <div class="head"><p class="label">Industries</p><h2 id="ind-h">Websites, software and automation for your kind of business</h2><p>Every business needs something different. Pick yours to see the pages, software and WhatsApp automation I build for it, and which package usually fits.</p></div>
    <div class="outcomes">
${groups}
    </div>
    <div class="actions ind-more"><a class="btn btn--lg btn--ghost" href="/industries/">See all ${D.length} industries</a></div>
  </div>
</section>
`;
  const at = h.indexOf('<section class="sec sec--alt" id="why"');
  if (at < 0) throw new Error('homepage: #why section not found');
  h = h.slice(0, at) + sec + h.slice(at);
  const faq = `<details><summary>Do you work with my kind of business?</summary><p>Very likely. I have written out what I build for ${D.length} kinds of business, from clinics and coaching centres to factories and temple trusts, on the <a href="/industries/">industries page</a>. If yours is not listed, tell me how it works and I will suggest what fits.</p></details>`;
  if (!h.includes('<div class="faq">')) throw new Error('homepage: faq not found');
  h = h.replace('<div class="faq">', '<div class="faq">' + faq);
  write('public/index.html', h);
}

// ---------- 2. catalogue page /industries/ ----------
{
  const path = '/industries/';
  const jump = byGroup.map(({ g, name }) => `<a class="btn btn--sm btn--ghost" href="#${g}">${esc(name)}</a>`).join(' ');
  const secs = byGroup.map(({ g, name, items }, i) => `<section class="sec${i % 2 ? '' : ' sec--alt'}" id="${g}" aria-labelledby="${g}-h">
  <div class="wrap">
    <div class="head"><p class="label">${esc(name)}</p><h2 id="${g}-h">${esc(name)}</h2></div>
    <div class="feat">
${items.map((d) => `      <article class="ind-card"><span class="feat-ic">${icon(d.i)}</span><h3><a href="/industries/${d.s}/">${esc(d.n)}</a></h3><p>${esc(d.t)}</p><span class="ind-go" aria-hidden="true">See what I build</span></article>`).join('\n')}
    </div>
  </div>
</section>`).join('\n');
  const main = `<main id="main">
<section class="sec soft-hero">
  <div class="wrap">
    <p class="label">Industries</p>
    <h1>Websites, software and automation for every kind of business</h1>
    <p class="lede">${D.length} kinds of business, and for each one the pages, software and WhatsApp automation I build, with the package that usually fits. Open yours to see the details.</p>
    <div class="actions">${jump}</div>
    <ul class="reassure"><li>Fixed price from <span data-s="price_starter_build">₹4,999</span></li><li>Fixed, written quote</li><li>Domain and data in your name</li></ul>
  </div>
</section>
${secs}
<section class="band">
  <div class="wrap">
    <div><h2>Don’t see your business? <em>Tell me how it works.</em></h2><p>I will suggest what is worth building. The first call is free.</p></div>
    <a class="btn btn--lg btn--light" href="/#contact">Get a free quote</a>
  </div>
</section>
`;
  const schema = [
    crumbs([['Home', '/'], ['Industries', path]]),
    { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Industries served', itemListElement: D.map((d, i) => ({ '@type': 'ListItem', position: i + 1, name: d.n, url: url(`/industries/${d.s}/`) })) },
  ];
  write('public/industries/index.html', page({ path, title: 'Websites and Software for Every Industry in India | Sunil Bishnoi', desc: `Websites, business software and WhatsApp automation for ${D.length} kinds of business in India: clinics, restaurants, shops, schools, factories and more.`, schema, main }));
}

// ---------- 3. one page per industry ----------
const needFor = (d) => (d.plan === 'Advanced' ? 'system' : 'new');
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const noun = (d) => d.one.replace(/^(a|an) /, '');
const KEEP = /^(Google|WhatsApp|GST|EMI|UPI|Instagram|Razorpay|PDF|OTC|JEE|NEET|ITR)\b/;
const low = (s) => (KEEP.test(s) ? s : lower1(s));
const listText = (arr) => arr.length < 2 ? arr.join('') : arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];

// Price spans follow the owner's admin settings on the live site (functions/_middleware.js).
const PRICE = {
  Starter: { build: ['price_starter_build', '₹4,999'], managed: ['price_starter_managed', '₹999'], what: 'One page: about you, services and prices, photos, map, WhatsApp, enquiry form' },
  Business: { build: ['price_business_build', '₹14,999'], managed: ['price_business_managed', '₹1,999'], what: '5–8 pages, gallery, reviews, booking or enquiry forms, full Google setup' },
  Advanced: { build: ['price_advanced_build', '₹49,999'], managed: ['price_advanced_managed', '₹4,999'], what: '15+ pages, product catalogue, online payments, two languages, enquiry dashboard' },
};
const ps = ([k, v]) => `<span data-s="${k}">${v}</span>`;
const pt = ([, v]) => v;
// Starting prices for the extras, shown on every industry page (new, for Sunil to confirm).
const FROM = { auto: '₹7,999', soft: '₹24,999' };

// ----- the homepage laptop dashboard, with the words changed for each industry -----
const homeLapAt = home.indexOf('<div class="lap-track">');
const homeLap = home.slice(homeLapAt, home.indexOf('  <div class="wrap">\n    <ul class="sys2-list">', homeLapAt));
if (homeLapAt < 0 || !homeLap.includes('ld-book')) throw new Error('homepage: laptop dashboard not found');
const STATUS = { ok: 'Confirmed', go: 'In progress', wt: 'Reminder sent' };
const SLOTS = ['clinics', 'dental', 'labs', 'salons', 'gyms'];
const AUTO_N = ['126 sent this month', '48 sent', '31 sent', '22 sent'];
function swap1(h, from, to, slug) {
  const n = h.split(from).length - 1;
  if (n !== 1) throw new Error(`dashboard ${slug}: expected one "${from}", found ${n}`);
  return h.replace(from, to);
}
function lapFor(d) {
  const x = d.dash;
  let h = homeLap;
  h = swap1(h, '<i></i>YourBusiness</b>', `<i></i>${esc(x.b)}</b>`, d.s);
  h = swap1(h, '</svg>Enquiries<em>12</em>', `</svg>${esc(x.side[0])}<em>12</em>`, d.s);
  h = swap1(h, '</svg>Bookings</span>', `</svg>${esc(x.side[1])}</span>`, d.s);
  h = swap1(h, '</svg>Stock</span>', `</svg>${esc(x.side[2])}</span>`, d.s);
  h = swap1(h, '<b>Good morning, Amit</b>', `<b>Good morning, ${esc(x.o)}</b>`, d.s);
  h = swap1(h, '<small>New enquiries</small>', `<small>New ${esc(x.side[0].toLowerCase())}</small>`, d.s);
  const k3 = x.k3.toLowerCase() === `new ${x.side[0].toLowerCase()}` ? x.side[1] : x.k3;
  h = swap1(h, '<small>Bookings</small>', `<small>${esc(k3)}</small>`, d.s);
  ['Consultations', 'Home visits', 'Packages', 'Products'].forEach((w, i) => { h = swap1(h, `</i>${w}<em>`, `</i>${esc(x.mix[i])}<em>`, d.s); });
  const n = x.today.startsWith('This week') ? '4 this week' : SLOTS.includes(d.s) ? '4 of 6 slots' : '4 today';
  const book = `<div class="ld-card ld-book">
                  <div class="ld-ch"><b>${esc(x.today)}</b><span class="ld-n">${n}</span></div>
${x.rows.map(([t, who, what, st]) => `                  <p><time>${esc(t)}</time><span>${esc(who)}<small>${esc(what)}</small></span><em class="${st}">${STATUS[st]}</em></p>`).join('\n')}
                </div>`;
  h = h.replace(/<div class="ld-card ld-book">[\s\S]*?<\/p>\n\s*<\/div>/, book);
  const auto = `<b class="ld-t">WhatsApp automations</b>
${d.a.map((a, i) => `                  <p><i></i><span>${esc(a)}<small>${AUTO_N[i] || AUTO_N[3]}</small></span><em>On</em></p>`).join('\n')}
                </div>`;
  h = h.replace(/<b class="ld-t">WhatsApp automations<\/b>[\s\S]*?<\/p>\n\s*<\/div>/, auto);
  // one gradient id per page, so the preview (all pages in one file) has no duplicate ids
  h = swap1(h, 'id="ldg"', `id="ldg-${d.s}"`, d.s).split('url(#ldg)').join(`url(#ldg-${d.s})`);
  const dom = domainFor(d);
  h = swap1(h, '<span>app.yourbusiness.in/dashboard</span>', `<span>app.${dom}/dashboard</span>`, d.s);
  h = swap1(h, '<b class="ld-t">Enquiry pipeline</b>', `<b class="ld-t">${esc(x.side[0])} pipeline</b>`, d.s);
  h = swap1(h, '<b class="ld-t">Revenue by service</b>', `<b class="ld-t">${d.s === 'trusts' ? 'Donations by type' : 'Revenue by service'}</b>`, d.s);
  h = swap1(h, '<b class="ld-t">Where enquiries came from</b>', `<b class="ld-t">Where ${esc(x.side[0].toLowerCase())} came from</b>`, d.s);
  h = swap1(h, '<p><span>Walk-in</span>', `<p><span>${esc(SRC4[d.g] || 'Walk-in')}</span>`, d.s);
  h = swap1(h, 'To the owner’s WhatsApp at 9:00 am', `To ${esc(x.o)}’s WhatsApp at 9:00 am`, d.s);
  if (d.s === 'trusts') { h = swap1(h, '<small>Revenue this month</small>', '<small>Donations this month</small>', d.s); h = swap1(h, '<b>Revenue: this month vs last month</b>', '<b>Donations: this month vs last month</b>', d.s); }
  // the pipeline cards show this business's own work
  const W = x.rows.map((r) => r[2]);
  h = swap1(h, '<small>Website form · 2 min ago</small>', `<small>${esc(W[0])} · 2 min ago</small>`, d.s);
  h = swap1(h, '<small>Google Maps · 1 hr ago</small>', `<small>${esc(W[1])} · 1 hr ago</small>`, d.s);
  h = swap1(h, '<small>Call back at 4 pm</small>', `<small>${esc(W[2])} · call at 4 pm</small>`, d.s);
  for (const w of ['YourBusiness', 'yourbusiness', 'Priya S.<small>Consultation', 'Instant reply to new enquiry<small>']) {
    if (h.includes(w)) throw new Error(`dashboard ${d.s}: "${w}" was not replaced`);
  }
  return h;
}
const SRC4 = { health: 'Doctor referrals', food: 'Instagram', edu: 'Referrals', serv: 'Referrals', trade: 'IndiaMART and portals', comm: 'Temple visitors', auto: 'Walk-in' };
const domainFor = (d) => d.dash.b.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '') + '.in';
const heroAt = home.indexOf('<section class="hero">');
const homeHero = home.slice(heroAt, home.indexOf('</section>', heroAt) + '</section>'.length);
if (heroAt < 0 || !homeHero.includes('class="phone"')) throw new Error('homepage: hero phone not found');
const SEARCH = { 'car-dealers': 'car showroom near me', construction: 'interior designer near me', ecommerce: 'buy kurtis online', events: 'wedding planner near me', manufacturing: 'packaging manufacturer in rajasthan', professionals: 'ca near me', realestate: 'flats for sale near me', retail: 'shops near me', trusts: 'temple timings near me', wholesale: 'fmcg distributor near me', hotels: 'hotels near me', restaurants: 'restaurants near me', salons: 'salon near me', labs: 'blood test near me', coaching: 'coaching classes near me', travel: 'tour packages from jaipur' };
const CTA = /book|order|enquir|donate|quote|visit|trial|test|admission|check a date/i;
function heroFor(d, copy) {
  const x = d.dash;
  const brand = esc(x.b);
  let h = homeHero;
  h = h.replace(/<div class="hero-copy">[\s\S]*?\n    <\/div>\n    <div class="stage-track">/, `<div class="hero-copy">\n${copy}\n    </div>\n    <div class="stage-track">`);
  if (!h.includes(copy)) throw new Error(`hero ${d.s}: copy not placed`);
  const q = SEARCH[d.s] || `${noun(d).split(' or ')[0]} near me`;
  h = swap1(h, '<span class="g-q">Your Business near me</span>', `<span class="g-q">${esc(q)}</span>`, d.s);
  h = swap1(h, '<span>Your Business near me</span>', `<span>${esc(q)}</span>`, d.s);
  h = swap1(h, '<small>yourbusiness.in</small>', `<small>${domainFor(d)}</small>`, d.s);
  h = swap1(h, '<b>Your Business — near you</b>', `<b>${brand} — near you</b>`, d.s);
  h = swap1(h, '<i></i>Your Business</b>', `<i></i>${brand}</b>`, d.s);
  h = swap1(h, 'Trusted by families across the city since 2012.', `Trusted by ${esc(d.c)} across the city since 2012.`, d.s);
  const cta = (d.pg.find((p) => CTA.test(p) && !/track|download|login/i.test(p)) || 'Enquire now');
  h = swap1(h, '<span class="w-cta">Book a visit</span>', `<span class="w-cta">${esc(cta)}</span>`, d.s);
  const svc = h.match(/<div class="w-svc">[\s\S]*?\n                  <\/div>/)[0];
  let i = 0;
  const SM = ['Most asked for', 'Same-week slots', 'Ask on WhatsApp'];
  const svc2 = svc.replace(/<span><b>[^<]*<\/b><small>[^<]*<\/small><\/span><em>[^<]*<\/em>/g, () => { const k = i++; return `<span><b>${esc(x.mix[k])}</b><small>${SM[k]}</small></span><em>View</em>`; });
  if (i !== 3) throw new Error(`hero ${d.s}: services not replaced`);
  h = h.replace(svc, svc2);
  h = swap1(h, 'Booked on the website and got a reply in minutes.', 'Found them on Google and got a reply on WhatsApp in minutes.', d.s);
  for (const w of ['Your Business', 'yourbusiness']) if (h.includes(w)) throw new Error(`hero ${d.s}: "${w}" was not replaced`);
  return h;
}
const SYS_IC = ['M3 3v16a2 2 0 0 0 2 2h16M18 17V9M13 17V5M8 17v-3', 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75', 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4'];
const SYS_TXT = ['On your phone and on your computer.', 'Each person on your staff gets their own login.', 'Your data stays in your name.'];

function faqsFor(d) {
  const P = PRICE[d.plan];
  const S = PRICE.Starter;
  const lc = lower1(d.n);
  const planLine = d.plan === 'Starter'
    ? `Most ${lc} start with this, or choose the fully managed plan from ${ps(S.managed)} a month plus setup.`
    : `Most ${lc} choose the ${d.plan} package (${P.what}), from ${ps(P.build)} once, or fully managed from ${ps(P.managed)} a month plus setup.`;
  const planText = planLine.replace(/<[^>]+>/g, '');
  return [
    [`How much does a website for ${d.one} cost?`,
      `A one-page website starts at ${ps(S.build)}, paid once, with free hosting. ${planLine} You get a fixed, written quote before any work starts. The only other cost is the domain name, usually ₹500–1,200 a year.`],
    [`What should a website for ${d.one} have?`,
      `${cap1(listText(d.w.map((w, i) => (i ? low(w) : w))))}. Every page also has a call and WhatsApp button, so ${d.c} can reach you in one tap.`],
    [`Can WhatsApp send the replies and reminders for ${d.own}?`,
      `Yes. WhatsApp automation sends these from your own business number: ${listText(d.a.map(low))}. Setup usually starts from ${FROM.auto}, and WhatsApp’s own message charges are paid to Meta separately.`],
    [`Will ${d.c} find ${d.own} on Google and in AI answers?`,
      `Every site is set up to be found: proper page titles, a sitemap, structured data, Google Search Console, and help with your Google Business Profile. AI tools such as ChatGPT and Gemini quote sites that clearly say what you offer, where and for how much, so your pages say exactly that. Nobody can honestly promise the #1 spot.`],
    [`Can I add software for ${d.own} later?`,
      `Yes. Start with the website. Software for ${listText(d.sw.map(low))} can be added later without starting again. Custom software usually starts from ${FROM.soft}, with a fixed price after a free call.`],
    [`Do you build websites for ${lc} outside Rajasthan?`,
      `Yes. I am based in Rajasthan and work with ${lc} anywhere in India over phone, WhatsApp and video calls. You see every step on a preview link, so there is no need to meet in person.`],
  ].map(([q, a]) => ({ q, a, text: a.replace(/<[^>]+>/g, '') })).map((f, i) => (i === 0 ? { ...f, planText } : f));
}

for (const d of D) {
  const path = `/industries/${d.s}/`;
  const P = PRICE[d.plan];
  const S = PRICE.Starter;
  const lc = lower1(d.n);
  const qaNote = ['The website below answers this before they call.', 'The WhatsApp automation below takes care of this.', 'The software below keeps this in one place.'];
  const related = D.filter((x) => x.g === d.g && x.s !== d.s);
  const faqs = faqsFor(d);
  const card2 = d.plan === 'Starter'
    ? { h: 'Fully managed', muted: 'The same website, and then I look after it every month.', price: `${ps(S.managed)}`, small: 'a month, plus setup', ticks: ['Changes sent on WhatsApp, done for you', 'Every enquiry saved, plus a monthly report', 'Backups, security updates, uptime checks', 'Monthly invoice, cancel any time'], btn: 'Ask about the managed plan', plan: 'managed' }
    : { h: `${d.plan} package`, muted: `What most ${lc} choose. ${P.what}.`, price: `${ps(P.build)}`, small: `paid once, or ${ps(P.managed)} a month fully managed`, ticks: d.w.slice(0, 4), btn: `Ask about the ${d.plan} package`, plan: 'build' };
  const heroCopy = `      <p class="label">${esc(G[d.g])} · <a href="/industries/">All industries</a></p>
      <h1>Website, software and WhatsApp automation for <em>${esc(lc)}.</em></h1>
      <p class="lede">${esc(d.t)} A website for ${esc(d.one)} starts at ${ps(S.build)}, paid once.</p>
      <div class="actions"><a class="btn btn--lg" href="/?need=new#contact">Get a free quote</a><a class="btn btn--lg btn--ghost" href="#${d.s}-build">See what I build</a></div>
      <ul class="reassure"><li>One-page website from ${ps(S.build)}</li><li>Fixed, written quote</li><li>Domain and data in your name</li></ul>`;
  const main = `<main id="main">
${heroFor(d, heroCopy)}
<section class="sec sec--alt" aria-labelledby="${d.s}-pain-h">
  <div class="wrap">
    <div class="head"><p class="label">Sound familiar?</p><h2 id="${d.s}-pain-h">Where ${esc(lc)} lose time and customers</h2></div>
    <div class="qa">
${d.p.map((p, i) => `      <article><q>${esc(p)}</q><p>${qaNote[i] || qaNote[0]}</p></article>`).join('\n')}
    </div>
  </div>
</section>
<section class="sec" id="${d.s}-build" aria-labelledby="${d.s}-build-h">
  <div class="wrap">
    <div class="head"><p class="label">What I build</p><h2 id="${d.s}-build-h">Three parts, and you pick what you need</h2><p>Start with the website. Software and automation can be added later without starting again.</p></div>
    <div class="feat">
      <article><span class="feat-ic">${icon('home')}</span><h3>Website</h3><ul class="ticks">${d.w.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></article>
      <article><span class="feat-ic">${icon('boxes')}</span><h3>Software</h3><ul class="ticks">${d.sw.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></article>
      <article><span class="feat-ic">${icon('spark')}</span><h3>WhatsApp automation</h3><ul class="ticks">${d.a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></article>
    </div>
  </div>
</section>
<section class="sec sys-sec" id="${d.s}-systems" aria-labelledby="${d.s}-systems-h">
  <div class="wrap">
    <div class="head sys-head">
      <p class="label">Your dashboard</p>
      <h2 id="${d.s}-systems-h">What the software looks like for ${esc(d.one)}</h2>
      <p>One screen for ${esc(d.c)}, ${esc(d.dash.side[1].toLowerCase())}, payments and WhatsApp messages, with a short summary on your phone every morning. The names and numbers here are examples; yours is built around how ${esc(d.own)} already works.</p>
    </div>
  </div>
  ${lapFor(d)}  <div class="wrap">
    <ul class="sys2-list">
${d.sw.slice(0, 3).map((x, i) => `      <li><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${SYS_IC[i]}"/></svg><span><b>${esc(x)}</b>${SYS_TXT[i]}</span></li>`).join('\n')}
    </ul>
    <div class="sys2-cta">
      <a class="btn btn--lg" href="/?need=system#contact">Discuss your requirement</a>
      <a class="btn btn--lg btn--ghost" href="/business-software/">See what I can build</a>
    </div>
  </div>
</section>
<section class="sec sec--ink" aria-labelledby="${d.s}-pages-h">
  <div class="wrap soft-dealer">
    <div>
      <p class="label">Your website</p>
      <h2 id="${d.s}-pages-h">The pages a site for ${esc(lc)} usually has</h2>
      <p>Every page is written for your business, with your photos, prices and timings, and a call and WhatsApp button on each one. We can add or drop pages in the quote.</p>
    </div>
    <ol class="soft-flow">
${d.pg.map((x) => `      <li><b>${esc(x)}</b></li>`).join('\n')}
    </ol>
  </div>
</section>
<section class="sec sec--alt" id="${d.s}-price" aria-labelledby="${d.s}-plan-h">
  <div class="wrap">
    <div class="head"><p class="label">Price</p><h2 id="${d.s}-plan-h">Start small, or get the full package</h2><p>You get a fixed, written quote before any work starts. Pay 50% to start and the rest only after you approve the design.</p></div>
    <div class="offers">
      <article class="offer">
        <h3>One-page website</h3>
        <p class="muted">The quickest way to get ${esc(d.own)} online. ${esc(S.what)}.</p>
        <div class="price">${ps(S.build)} <small>paid once</small></div>
        <ul class="ticks"><li>Designed for your business, not a template</li><li>Domain and free hosting set up in your name</li><li>All code and logins handed over</li><li>15 days of free fixes after launch</li></ul>
        <a class="btn btn--ghost" href="/?need=new#contact" data-plan="build">Ask about a one-page site</a>
      </article>
      <article class="offer offer--main">
        <span class="pill">Most people choose this</span>
        <h3>${esc(card2.h)}</h3>
        <p class="muted">${esc(card2.muted)}</p>
        <div class="price">${card2.price} <small>${card2.small}</small></div>
        <ul class="ticks">${card2.ticks.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <a class="btn" href="/?need=${needFor(d)}#contact" data-plan="${card2.plan}">${esc(card2.btn)}</a>
      </article>
    </div>
    <p class="fine">WhatsApp automation usually starts from ${FROM.auto} and custom software from ${FROM.soft}, both quoted after a free call. Full prices and setup fees are on the <a href="/#prices">prices table</a>. GST extra where applicable.</p>
  </div>
</section>
<section class="sec" id="${d.s}-faq" aria-labelledby="${d.s}-faq-h">
  <div class="wrap">
    <div class="head"><p class="label">Questions</p><h2 id="${d.s}-faq-h">What ${esc(lc)} usually ask</h2></div>
    <div class="faq">${faqs.map((f) => `<details><summary>${esc(f.q)}</summary><p>${f.a}</p></details>`).join('')}</div>
  </div>
</section>
${related.length ? `<section class="sec sec--alt" aria-labelledby="${d.s}-rel-h">
  <div class="wrap">
    <div class="head"><p class="label">${esc(G[d.g])}</p><h2 id="${d.s}-rel-h">Similar businesses</h2></div>
    <div class="feat">
${related.map((x) => `      <article class="ind-card"><span class="feat-ic">${icon(x.i)}</span><h3><a href="/industries/${x.s}/">${esc(x.n)}</a></h3><p>${esc(x.t)}</p><span class="ind-go" aria-hidden="true">See what I build</span></article>`).join('\n')}
    </div>
  </div>
</section>
` : ''}<section class="band">
  <div class="wrap">
    <div><h2>Tell me about ${esc(d.own)}. <em>The quote is free.</em></h2><p>I reply within one business day with a clear plan and a fixed price.</p></div>
    <a class="btn btn--lg btn--light" href="/?need=new#contact">Get a free quote</a>
  </div>
</section>
`;
  const offer = (name, price, desc) => ({ '@type': 'Offer', name, priceCurrency: 'INR', price, description: desc });
  const schema = [
    crumbs([['Home', '/'], ['Industries', '/industries/'], [d.n, path]]),
    { '@context': 'https://schema.org', '@type': 'Service', name: `Website, software and WhatsApp automation for ${lc}`, serviceType: 'Website design and business software', description: d.t, provider: PROVIDER, areaServed: { '@type': 'Country', name: 'India' }, audience: { '@type': 'BusinessAudience', name: d.n }, url: url(path),
      offers: [offer('One-page website', '4999', S.what), ...(d.plan === 'Starter' ? [offer('Fully managed website', '999', 'Monthly plan, plus a one-time setup fee')] : [offer(`${d.plan} package`, pt(P.build).replace(/[^0-9]/g, ''), P.what)])] },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.text } })) },
  ];
  d.faqs = faqs;
  write(`public/industries/${d.s}/index.html`, page({ path,
    title: `${cap1(noun(d))} Website & Software in India, From ₹4,999 | Sunil Bishnoi`,
    desc: `Website for ${d.one} from ₹4,999, plus software and WhatsApp automation. ${d.t} Fixed quote, anywhere in India.`,
    schema, main }));
}
write('public/business-software/index.html', addNav(soft));

// ---------- 4. sitemap entries to add ----------
// ---------- 5. llms.txt and sitemap.xml with the industries added ----------
{
  const llms = read('public/llms.txt');
  const ind = `## Industries
Websites, software and WhatsApp automation for ${D.length} kinds of business. A one-page website for any of them starts at ₹4,999; WhatsApp automation usually starts from ${FROM.auto} and custom software from ${FROM.soft}.
- All industries: ${url('/industries/')}
${byGroup.map(({ name, items }) => `### ${name}\n` + items.map((d) => `- ${d.n}: ${d.t} Usually the ${d.plan} package. ${url(`/industries/${d.s}/`)}`).join('\n')).join('\n')}

`;
  if (!llms.includes('## Pages')) throw new Error('llms.txt: ## Pages not found');
  write('public/llms.txt', llms.replace('## Pages', ind + '## Pages'));
  const sm = read('public/sitemap.xml');
  const today = new Date().toISOString().slice(0, 10);
  const add = ['/industries/', ...D.map((d) => `/industries/${d.s}/`)].map((p) => `  <url><loc>${url(p)}</loc><lastmod>${today}</lastmod></url>`).join('\n');
  write('public/sitemap.xml', sm.replace('</urlset>', add + '\n</urlset>'));
}
console.log('industries: built', 1 + D.length, 'pages');
