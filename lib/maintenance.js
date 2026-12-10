// The "back soon" page visitors see while maintenance mode is on (Admin → Settings → Website).
// Self-contained: one external stylesheet (/maintenance.css), no scripts, so it passes the site's strict CSP.
// Every owner-written value is escaped before it reaches the HTML.
import { esc } from './emails.js';

export function maintenancePage(s) {
  const wa = s.whatsapp ? `https://wa.me/${encodeURIComponent(s.whatsapp)}?text=${encodeURIComponent('Hi Sunil, I need a website for my business.')}` : '';
  const brand = esc(s.business_name || 'Sunil Bishnoi');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Back soon · ${brand}</title>
<link rel="preload" href="/assets/fonts/serif.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/maintenance.css">
</head>
<body>
<main class="m">
  <p class="m-brand">${brand}</p>
  <div class="m-art" aria-hidden="true">
    <span class="m-ring"></span><span class="m-ring m-ring--2"></span>
    <svg viewBox="0 0 64 64"><path d="M38.5 13.5a12 12 0 0 0-15.3 15.3L10 42a4.2 4.2 0 0 0 6 6l13.2-13.2a12 12 0 0 0 15.3-15.3l-7 7-5.5-1.5-1.5-5.5z"/></svg>
  </div>
  <h1>${esc(s.maintenance_title || 'We’re making a few improvements')}</h1>
  <p class="m-msg">${esc(s.maintenance_message || '')}</p>
  ${s.maintenance_until ? `<p class="m-until"><span class="m-dot" aria-hidden="true"></span>${esc(s.maintenance_until)}</p>` : ''}
  <div class="m-cta">
    ${wa ? `<a class="m-btn m-btn--wa" href="${esc(wa)}" rel="noopener">Message on WhatsApp</a>` : ''}
    ${s.contact_email ? `<a class="m-btn" href="mailto:${esc(s.contact_email)}">Email ${esc(s.contact_email)}</a>` : ''}
  </div>
  <p class="m-foot">Thanks for your patience. Please check back a little later.</p>
</main>
</body>
</html>`;
}
