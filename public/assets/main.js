// Enquiry form: inline validation, submit to /api/lead, success dialog. No dependencies.
(() => {
  const form = document.getElementById('lead-form');

  // "Ask about…" buttons preselect the plan
  document.querySelectorAll('[data-plan]').forEach((a) =>
    a.addEventListener('click', () => {
      const sel = form && form.elements.plan;
      if (sel) sel.value = a.dataset.plan;
    })
  );

  if (!form) return;

  if (form.querySelector('.cf-turnstile')) {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    s.async = true;
    document.head.appendChild(s);
  }

  const dialog = document.getElementById('done');
  const banner = form.querySelector('.form-error');
  const button = form.querySelector('button[type="submit"]');

  const setError = (name, msg) => {
    const input = form.elements[name];
    const slot = document.getElementById('e-' + name);
    if (input) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (input && msg) input.setAttribute('aria-describedby', 'e-' + name);
    if (slot) slot.textContent = msg || '';
  };

  const rules = {
    name: (v) => (v.trim().length < 2 ? 'Please enter your name.' : ''),
    phone: (v) => {
      const d = v.replace(/\D/g, '');
      return d.length < 10 || d.length > 13 ? 'Please enter a 10-digit mobile number.' : '';
    },
    type: (v) => (v ? '' : 'Please choose your type of business.'),
    email: (v) => (v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? 'That email doesn’t look right.' : ''),
  };

  // Re-check a field once the person leaves it
  Object.keys(rules).forEach((name) => {
    const el = form.elements[name];
    el && el.addEventListener('blur', () => el.value && setError(name, rules[name](el.value)));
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
    if (first) return first.focus();

    const data = Object.fromEntries(new FormData(form).entries());
    button.disabled = true;
    const label = button.textContent;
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
      const firstName = data.name.trim().split(/\s+/)[0];
      dialog.querySelector('[data-name]').textContent = firstName ? ', ' + firstName : '';
      dialog.querySelector('[data-phone]').textContent = data.phone.trim();
      dialog.querySelector('[data-ref]').textContent = out.ref || '—';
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

  // Click outside the dialog closes it
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
})();
