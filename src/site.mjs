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
  // Shown on invoices only when filled in. Empty = left out of the invoice.
  billing: {
    address: '',  // e.g. 'Shop 4, Main Road, Jodhpur, Rajasthan 342001'
    gstin: '',    // only if registered under GST
    upi: '',      // e.g. 'sunil@okhdfc'
    bank: '',     // e.g. 'HDFC Bank · A/c 1234567890 · IFSC HDFC0001234'
  },
  // Cloudflare Turnstile public site key. Empty = widget off.
  turnstileSiteKey: '',
};

// What the visitor needs (not what industry they're in). Must match NEEDS in functions/api/lead.js.
export const NEEDS = [
  ['new', 'A new website'],
  ['redo', 'Redo my current website'],
  ['shop', 'Online orders, bookings or payments'],
  ['care', 'Someone to look after my website'],
  ['system', 'Custom software or automation for my business'],
  ['unsure', 'Not sure yet'],
];
