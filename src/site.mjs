// ---------------------------------------------------------------
// All site settings in one place.
// ---------------------------------------------------------------
export const SITE = {
  url: 'https://sunilbishnoi.co.in',
  brand: 'Sunil Bishnoi',
  email: 'contact@sunilbishnoi.co.in',
  // WhatsApp number with country code, digits only (e.g. '919876543210'). Empty = WhatsApp links hidden.
  whatsapp: '',
  region: 'Rajasthan, India',
  // Cloudflare Turnstile public site key. Empty = widget off.
  turnstileSiteKey: '',
};

// What the visitor needs (not what industry they're in). Must match NEEDS in functions/api/lead.js.
export const NEEDS = [
  ['new', 'A new website'],
  ['redo', 'Redo my current website'],
  ['shop', 'Online orders, bookings or payments'],
  ['care', 'Someone to look after my website'],
  ['unsure', 'Not sure yet'],
];
