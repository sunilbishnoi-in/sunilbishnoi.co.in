// Public site: mobile menu, enquiry form with inline validation, success dialog. No dependencies.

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

const form = document.getElementById('lead-form');

// "Ask about…" buttons preselect the plan
document.querySelectorAll('[data-plan]').forEach((a) =>
  a.addEventListener('click', () => { if (form) form.elements.plan.value = a.dataset.plan; })
);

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
  };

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

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    banner.textContent = '';
    let first = null;
    for (const [name, check] of Object.entries(rules)) {
      const msg = check(form.elements[name].value);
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
        body: JSON.stringify({ ...data, page: location.pathname }),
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
if (dock && hero && contact && 'IntersectionObserver' in window) {
  let pastHero = false;
  let nearForm = false;
  const update = () => {
    const show = pastHero && !nearForm;
    dock.classList.toggle('show', show);
    dock.setAttribute('aria-hidden', String(!show));
    dock.querySelector('a').tabIndex = show ? 0 : -1;
  };
  new IntersectionObserver(([e]) => { pastHero = !e.isIntersecting; update(); }).observe(hero);
  new IntersectionObserver(([e]) => { nearForm = e.isIntersecting; update(); }, { rootMargin: '0px 0px -10% 0px' }).observe(contact);
}

// ---------- 3D depth ----------
// Hero phone follows the pointer (and turns a little as the hero scrolls away). Cards lean toward the pointer.
// Only transform is changed, once per animation frame, so this stays cheap. Off for reduced motion.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const stage = document.querySelector('.stage');
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (stage) {
    const small = innerWidth < 960;
    const base = { rx: 8, ry: small ? -14 : -20 };
    const k = small ? 0.4 : 1; // gentler turn on phones so the screen stays readable
    let px = 0, py = 0, sc = 0, queued = false, visible = true;
    const draw = () => {
      queued = false;
      stage.style.setProperty('--rx', `${(base.rx - py * 10 + sc * 14 * k).toFixed(2)}deg`);
      stage.style.setProperty('--ry', `${(base.ry + px * 22 - sc * 10 * k).toFixed(2)}deg`);
    };
    const queue = () => { if (!queued && visible) { queued = true; requestAnimationFrame(draw); } };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
    if (fine) {
      addEventListener('pointermove', (e) => { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; stage.classList.add('live'); queue(); }, { passive: true });
      document.documentElement.addEventListener('pointerleave', () => { px = py = 0; stage.classList.remove('live'); queue(); });
    }
    addEventListener('scroll', () => { sc = Math.min(1, scrollY / (innerHeight * 0.9)); queue(); }, { passive: true });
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

// ---------- Visitor analytics (first-party, no cookies) ----------
// Sends: one page view, a heartbeat every 30 s while the tab is visible (so "live now" and time on page work),
// and clicks on contact buttons. Respects "Do Not Track" / Global Privacy Control.
(() => {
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
