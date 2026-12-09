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

  const setError = (name, msg) => {
    const el = form.elements[name];
    const slot = document.getElementById('e-' + name);
    if (el) el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (slot) slot.textContent = msg;
  };

  Object.keys(rules).forEach((name) => {
    const el = form.elements[name];
    if (el) el.addEventListener('blur', () => { if (el.value) setError(name, rules[name](el.value)); });
  });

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
    const label = button.textContent;
    button.disabled = true;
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
      form.reset();
      if (window.turnstile) window.turnstile.reset();
      dialog.showModal();
    } catch {
      banner.textContent = 'Couldn’t connect. Please check your internet and try again.';
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  });

  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
}
