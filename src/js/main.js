// Public site: mobile menu, enquiry form with inline validation, success dialog. No dependencies.
import { PAGE_RE } from '../../lib/pages.js';

// Mobile menu
const menuBtn = document.querySelector('.menu-btn');
const nav = document.getElementById('nav');
if (menuBtn && nav) {
  const close = () => { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); };
  menuBtn.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
}

// Announcement bar: the × hides it for this visit (it comes back if the text changes).
const annBar = document.querySelector('[data-s-banner]:not([hidden])');
if (annBar) {
  const key = 'sb_banner_' + (annBar.textContent || '').trim().slice(0, 80);
  try { if (sessionStorage.getItem(key)) annBar.hidden = true; } catch { /* private mode */ }
  annBar.querySelector('[data-banner-close]')?.addEventListener('click', () => {
    annBar.hidden = true;
    try { sessionStorage.setItem(key, '1'); } catch { /* private mode */ }
  });
}

const form = document.getElementById('lead-form');

// "Ask about…" buttons preselect the plan
document.querySelectorAll('[data-plan]').forEach((a) =>
  a.addEventListener('click', () => { if (form) form.elements.plan.value = a.dataset.plan; })
);

// "Discuss your requirement" buttons, and links like /?need=system#contact, preselect what the visitor needs
const pickNeed = (v) => { if (form && v && form.elements.need.querySelector(`option[value="${CSS.escape(v)}"]`)) form.elements.need.value = v; };
document.querySelectorAll('[data-need]').forEach((a) => a.addEventListener('click', () => pickNeed(a.dataset.need)));
const query = new URLSearchParams(location.search);
pickNeed(query.get('need'));

// The form is only on the home page. Quote buttons on other pages carry over which page (and plan) the
// visitor chose, so the enquiry shows where it came from.
const isNotFound = !!document.querySelector('[data-nf-path]');
if (!form && !isNotFound && PAGE_RE.test(location.pathname)) {
  document.querySelectorAll('a[href^="/"][href$="#contact"]').forEach((a) => {
    const u = new URL(a.href);
    u.searchParams.set('from', location.pathname);
    if (a.dataset.plan) u.searchParams.set('plan', a.dataset.plan);
    a.setAttribute('href', u.pathname + u.search + u.hash);
  });
}
const cameFrom = PAGE_RE.test(query.get('from') || '') ? query.get('from') : location.pathname;
if (form && ['build', 'managed'].includes(query.get('plan'))) form.elements.plan.value = query.get('plan');

// Phone mock-up in the hero shows the visitor's current time, like a real phone
const clock = document.querySelector('.s-time');
if (clock) {
  const tick = () => {
    const d = new Date();
    clock.textContent = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
    setTimeout(tick, (60 - d.getSeconds()) * 1000 + 50);
  };
  tick();
}

if (form) {
  if (form.querySelector('.cf-turnstile')) {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    s.async = true;
    document.head.appendChild(s);
  }

  const dialog = document.getElementById('done');
  const banner = form.querySelector('.form-error');
  const button = form.querySelector('button[type="submit"]');

  const rules = {
    name: (v) => (v.trim().length < 2 ? 'Please enter your name.' : ''),
    phone: (v) => {
      const d = v.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
      return d.length < 10 || d.length > 13 ? 'Please enter a 10-digit mobile number.' : '';
    },
    need: (v) => (v ? '' : 'Please choose what you need.'),
    email: (v) => (v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? 'That email doesn’t look right.' : ''),
    agree: (v) => (v ? '' : 'Please accept the Terms of Service and Privacy Policy to continue.'),
  };
  const valueOf = (el) => (el.type === 'checkbox' ? (el.checked ? 'yes' : '') : el.value);

  // Every field is a single input or select.
  const target = (name) => form.querySelector(`[data-group="${name}"]`) || form.elements[name];
  const setError = (name, msg) => {
    const el = target(name);
    const slot = document.getElementById('e-' + name);
    if (el && el.setAttribute) el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (slot) slot.textContent = msg;
  };

  Object.keys(rules).forEach((name) => {
    const el = form.elements[name];
    if (el && el.tagName === 'INPUT') el.addEventListener('blur', () => { if (el.value) setError(name, rules[name](el.value)); });
  });
  form.elements.need.addEventListener('change', () => setError('need', ''));
  form.elements.agree.addEventListener('change', (e) => { if (e.target.checked) setError('agree', ''); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    banner.textContent = '';
    let first = null;
    for (const [name, check] of Object.entries(rules)) {
      const msg = check(valueOf(form.elements[name]));
      setError(name, msg);
      if (msg && !first) first = form.elements[name];
    }
    if (first) { first.focus(); return; }

    const data = Object.fromEntries(new FormData(form).entries());
    button.disabled = true;
    button.dataset.label = button.innerHTML;
    button.textContent = 'Sending…';
    try {
      const res = await fetch('/api/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, page: cameFrom }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.ok) {
        banner.textContent = out.error || 'Something went wrong. Please try again, or email me directly.';
        return;
      }
      const first = data.name.trim().split(/\s+/)[0];
      dialog.querySelector('[data-name]').textContent = first ? `, ${first}` : '';
      dialog.querySelector('[data-phone]').textContent = data.phone.trim();
      dialog.querySelector('[data-ref]').textContent = out.ref || '';
      const mail = dialog.querySelector('[data-mail]');
      mail.hidden = !data.email;
      dialog.querySelector('[data-email]').textContent = (data.email || '').trim();
      form.dispatchEvent(new Event('sb:sent'));
      form.reset();
      if (window.turnstile) window.turnstile.reset();
      dialog.showModal();
    } catch {
      banner.textContent = 'Couldn’t connect. Please check your internet and try again.';
    } finally {
      button.disabled = false;
      button.innerHTML = button.dataset.label; // our own static markup, restored as-is
    }
  });

  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
}

// Phones: show a sticky "Get a free quote" bar once the hero is scrolled past, hide it near the form.
const dock = document.getElementById('dock');
const hero = document.querySelector('.hero');
const contact = document.getElementById('contact');
if (dock && hero && 'IntersectionObserver' in window) {
  let pastHero = false;
  let nearForm = false;
  const update = () => {
    const show = pastHero && !nearForm;
    dock.classList.toggle('show', show);
    dock.setAttribute('aria-hidden', String(!show));
    dock.querySelector('a').tabIndex = show ? 0 : -1;
  };
  new IntersectionObserver(([e]) => { pastHero = !e.isIntersecting; update(); }).observe(hero);
  // Pages without the form hide the bar at the footer instead.
  const end = contact || document.querySelector('.band') || document.querySelector('.foot');
  if (end) new IntersectionObserver(([e]) => { nearForm = e.isIntersecting; update(); }, { rootMargin: '0px 0px -10% 0px' }).observe(end);
}

// ---------- 3D depth ----------
// Hero phone follows the pointer (and turns a little as the hero scrolls away). Cards lean toward the pointer.
// Only transform is changed, once per animation frame, so this stays cheap. Off for reduced motion.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const stage = document.querySelector('.stage');
  const track = document.querySelector('.stage-track');
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (stage && track) {
    // The phone story is a set of paused CSS animations (10 s timeline). Scrolling through the
    // pinned hero moves every one of them to the same point, so the story plays with the scroll.
    const screen = stage.querySelector('.screen');
    const DUR = 10000;
    let anims = [];
    const small = innerWidth < 960;
    const k = small ? 0.5 : 1;
    let px = 0, py = 0, p = 0, queued = false;
    let top = parseFloat(getComputedStyle(stage).top) || 0;
    // The story eases toward the scroll position instead of jumping with each wheel step.
    const draw = () => {
      queued = false;
      const r = track.getBoundingClientRect();
      const run = r.height - stage.offsetHeight;
      const target = run > 0 ? Math.min(1, Math.max(0, (top - r.top) / run)) : 1;
      p += (target - p) * 0.16;
      if (Math.abs(target - p) < 0.0008) p = target; else queue();
      if (!anims.length) anims = screen.getAnimations({ subtree: true });
      for (const a of anims) a.currentTime = p * DUR;
      // The phone turns slowly toward you as the story plays, and leans toward the pointer.
      stage.style.setProperty('--rx', `${(6 - py * 8).toFixed(2)}deg`);
      stage.style.setProperty('--ry', `${((-16 + p * 12) * k + px * 18 * k).toFixed(2)}deg`);
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
    // The search is typed in real time, at a person's pace, whatever the scroll speed.
    const q = screen.querySelector('.g-q');
    const caret = screen.querySelector('.caret');
    if (q) {
      const full = q.textContent;
      let i = 0;
      q.textContent = '';
      const next = () => {
        i += 1;
        q.textContent = full.slice(0, i);
        if (i >= full.length) { caret?.classList.add('idle'); return; }
        const ch = full[i - 1];
        setTimeout(next, 85 + Math.random() * 120 + (ch === ' ' ? 140 : 0));
      };
      setTimeout(next, 1100);
    }
    if (fine) {
      addEventListener('pointermove', (e) => { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; stage.classList.add('live'); queue(); }, { passive: true });
      document.documentElement.addEventListener('pointerleave', () => { px = py = 0; stage.classList.remove('live'); queue(); });
    }
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', () => { top = parseFloat(getComputedStyle(stage).top) || 0; queue(); }, { passive: true });
    queue();
  }
  if (!fine) return;
  document.querySelectorAll('.offer, .outcomes article, .steps li').forEach((card) => {
    card.classList.add('tilt');
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      card.classList.add('tilting');
      card.style.setProperty('--ty', `${(x * 6).toFixed(2)}deg`);
      card.style.setProperty('--tx', `${(-y * 6).toFixed(2)}deg`);
    });
    card.addEventListener('pointerleave', () => { card.classList.remove('tilting'); card.style.setProperty('--tx', '0deg'); card.style.setProperty('--ty', '0deg'); });
  });
})();

// ---------- 3D on scroll ----------
// Sections, cards and table rows tilt in from depth as they scroll into view, sit flat in the middle
// of the screen, and tilt away as they leave. Only elements on screen are measured; reads happen
// before writes in one animation frame, and only transform/opacity change, so scrolling stays smooth.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const bar = document.createElement('div');
  bar.className = 'progress-line';
  bar.setAttribute('aria-hidden', 'true');
  document.body.append(bar);
  const hero = document.querySelector('.hero');

  const mark = (sel, kind) => document.querySelectorAll(sel).forEach((el, i) => {
    el.classList.add('d3', kind === 'card' ? (i % 2 ? 'd3--card-r' : 'd3--card-l') : `d3--${kind}`);
  });
  mark('.sec .head, .sec h2:not(.head h2), .about-grid > div:first-child', 'head');
  mark('.qa article, .outcomes article, .feat article, .offers .offer, .steps li', 'card');
  mark('.rates tbody tr', 'row');
  mark('.promises li, .faq details, .contact-intro, .form, .slip, .rates thead', 'flat');

  const small = innerWidth < 760;
  const amount = small ? 0.6 : 1;
  const onScreen = new Set();
  const io = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? onScreen.add(e.target) : onScreen.delete(e.target))), { rootMargin: '15% 0px' });
  document.querySelectorAll('.d3').forEach((el) => io.observe(el));

  let queued = false;
  const frame = () => {
    queued = false;
    const vh = innerHeight;
    const max = document.documentElement.scrollHeight - vh;
    const reads = [];
    for (const el of onScreen) { const r = el.getBoundingClientRect(); reads.push([el, r.top + r.height / 2, r.height]); }
    bar.style.setProperty('--sp', max > 0 ? (scrollY / max).toFixed(4) : '0');
    if (hero) hero.style.setProperty('--hs', Math.min(1.5, scrollY / vh).toFixed(3));
    for (const [el, mid, h] of reads) {
      let p = (mid - vh / 2) / (vh / 2 + Math.min(h, vh) / 2);      // -1 … 1
      p = Math.max(-1, Math.min(1, p));
      const a = Math.abs(p);
      const e = Math.sign(p) * Math.max(0, a - 0.18) / 0.82;          // flat zone around the centre
      const q = e * e * Math.sign(e) * amount;                         // ease in
      el.style.setProperty('--p', q.toFixed(3));
      el.style.setProperty('--d', (Math.abs(q) * 220).toFixed(1));
      el.style.setProperty('--o', (1 - Math.max(0, Math.abs(q) - 0.45) * 1.6).toFixed(3));
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue, { passive: true });
  frame();
  setTimeout(queue, 120); // after the observer's first report
})();

// ---------- Visitor analytics (first-party, no cookies) ----------
// Sends: one page view, a heartbeat every 30 s while the tab is visible (so "live now" and time on page work),
// and clicks on contact buttons. Respects "Do Not Track" / Global Privacy Control.
(() => {
  if (isNotFound) return; // a mistyped address isn't a page
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl || navigator.webdriver) return;
  const rnd = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
  let sid = '';
  try { sid = sessionStorage.getItem('sb_sid') || ''; if (!/^[0-9a-f]{16}$/.test(sid)) { sid = rnd(); sessionStorage.setItem('sb_sid', sid); } } catch { sid = rnd(); }
  const pid = rnd();
  const path = location.pathname;
  const send = (body) => {
    const data = JSON.stringify({ pid, sid, path, ...body });
    if (!(navigator.sendBeacon && navigator.sendBeacon('/api/t', new Blob([data], { type: 'application/json' }))))
      fetch('/api/t', { method: 'POST', body: data, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
  };
  const src = new URLSearchParams(location.search).get('utm_source') || '';
  send({ t: 'pv', ref: document.referrer, src });

  let active = 0;
  let last = Date.now();
  const tick = () => { if (document.visibilityState === 'visible') active += (Date.now() - last) / 1000; last = Date.now(); };
  const beat = () => { tick(); if (active < 7200) send({ t: 'hb', s: Math.round(active) }); };
  const timer = setInterval(() => { if (document.visibilityState === 'visible') beat(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') beat(); else last = Date.now(); });
  setTimeout(() => clearInterval(timer), 30 * 60000);

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    const n = href.startsWith('https://wa.me') ? 'whatsapp' : href.startsWith('tel:') ? 'call' : href.startsWith('mailto:') ? 'email' : href.endsWith('#contact') ? 'quote_click' : '';
    if (n) send({ t: 'ev', n });
  });
  const f = document.getElementById('lead-form');
  if (f) {
    f.addEventListener('focusin', () => send({ t: 'ev', n: 'form_start' }), { once: true });
    f.addEventListener('sb:sent', () => send({ t: 'ev', n: 'form_submit' }));
  }
})();

// Laptop dashboard in the software section: pinned while you scroll, and the dashboard plays and scrolls inside it.
// The animation list is read once, the story eases toward the scroll position, and counters only
// touch the page when their number changes, so scrolling stays smooth on slower phones.
const lapTrack = document.querySelector('.lap-track');
if (lapTrack && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const lapStage = lapTrack.querySelector('.lap-stage');
  const page = lapTrack.querySelector('.ld-page');
  const view = lapTrack.querySelector('.ld-view');
  const counts = [...lapTrack.querySelectorAll('[data-count]')].map((el) => ({ el, to: Number(el.dataset.count), rupee: el.hasAttribute('data-rupee'), shown: -1 }));
  let anims = [];
  let p = -1, target = 0, queued = false, near = false;
  const read = () => {
    const r = lapTrack.getBoundingClientRect();
    target = Math.min(1, Math.max(0, (64 - r.top) / Math.max(1, r.height - lapStage.offsetHeight)));
  };
  const measure = () => { page.style.setProperty('--sd', `${Math.max(0, page.scrollHeight - view.clientHeight)}px`); anims = []; };
  const draw = () => {
    queued = false;
    read();
    p = p < 0 ? target : p + (target - p) * 0.14;
    if (Math.abs(target - p) < 0.0006) p = target; else queue();
    if (!anims.length) anims = lapTrack.getAnimations({ subtree: true }).filter((a) => String(a.animationName || '').startsWith('lp-'));
    const t = p * 10000;
    for (const a of anims) a.currentTime = t;
    const c = Math.min(1, Math.max(0, (p - 0.1) / 0.22));
    const e = 1 - (1 - c) ** 3;
    for (const n of counts) {
      const v = Math.round(n.to * e);
      if (v !== n.shown) { n.shown = v; n.el.textContent = (n.rupee ? '₹' : '') + v.toLocaleString('en-IN'); }
    }
  };
  function queue() { if (near && !queued) { queued = true; requestAnimationFrame(draw); } }
  new IntersectionObserver(([en]) => { near = en.isIntersecting; queue(); }, { rootMargin: '100% 0px' }).observe(lapTrack);
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', () => { measure(); queue(); });
  addEventListener('load', () => { measure(); queue(); });
  measure();
  near = true; draw(); near = false;
}

// 404 page: show the address that was asked for, so it is clear which link is broken.
const nfPath = document.querySelector('[data-nf-path]');
if (nfPath) { let path = location.pathname; try { path = decodeURIComponent(path); } catch { /* keep it encoded */ } nfPath.textContent = path.length > 48 ? `${path.slice(0, 45)}…` : path; }
