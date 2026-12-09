// Small, dependency-free script: plan preselect, Turnstile loader, lead form submit.
(() => {
  const form = document.getElementById('lead-form');

  // "Build" / "Managed" buttons preselect the plan in the form
  document.querySelectorAll('[data-plan]').forEach((a) => {
    a.addEventListener('click', () => {
      const sel = form && form.querySelector('select[name="plan"]');
      if (sel) sel.value = a.dataset.plan;
    });
  });

  if (!form) return;

  // Load Turnstile only when a widget exists (keeps pages light)
  if (form.querySelector('.cf-turnstile')) {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    s.async = true; s.defer = true;
    document.head.appendChild(s);
  }

  const status = form.querySelector('.form-status');
  const btn = form.querySelector('button[type="submit"]');
  const show = (msg, ok) => { status.textContent = msg; status.className = 'form-status ' + (ok ? 'ok' : 'err'); };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());

    if (!data.name || data.name.trim().length < 2) return show('Kripya apna naam likhein.', false);
    const digits = (data.phone || '').replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) return show('Kripya sahi 10-digit phone number likhein.', false);
    if (!data.type) return show('Kripya business type chunein.', false);

    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = 'Bhej rahe hain…';
    try {
      const res = await fetch('/api/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, page: location.pathname }),
      });
      const out = await res.json().catch(() => ({}));
      if (res.ok && out.ok) {
        form.reset();
        show('✅ Dhanyavaad! Hum 24 ghante ke andar aapse contact karenge.', true);
        if (window.turnstile) window.turnstile.reset();
      } else {
        show(out.error || 'Kuch galat ho gaya. Kripya dobara try karein ya email karein.', false);
      }
    } catch {
      show('Network error. Internet check karke dobara try karein.', false);
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  });
})();
