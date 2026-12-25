// Invoice maths, shared by the server (which stores the result) and the admin screen (live preview),
// so the two can never disagree. All money is in paise (integers); nothing here uses floats for totals.

export const GST_RATES = [0, 5, 12, 18, 28]; // every rate an existing invoice may carry
export const NEW_GST_RATES = [5, 18]; // offered on new invoices (12% and 28% ended on 22 September 2025)
export const DEFAULT_SAC = '998314'; // IT design & development services (websites)

// GST state codes (first two digits of a GSTIN).
export const STATES = [
  ['01', 'Jammu and Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'], ['05', 'Uttarakhand'],
  ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'], ['10', 'Bihar'], ['11', 'Sikkim'],
  ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'], ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'],
  ['18', 'Assam'], ['19', 'West Bengal'], ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'],
  ['24', 'Gujarat'], ['26', 'Dadra and Nagar Haveli and Daman and Diu'], ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'],
  ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'], ['35', 'Andaman and Nicobar Islands'],
  ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'],
];
export const STATE_NAMES = STATES.map(([, n]) => n);
export const stateOfGstin = (g) => STATES.find(([c]) => c === String(g || '').slice(0, 2))?.[1] || '';
export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const MAX_ITEMS = 20;
const toPaise = (v) => {
  const n = Number(String(v ?? '').replace(/[,₹\s]/g, ''));
  return Number.isFinite(n) && n >= 0 && n <= 1e6 ? Math.round(n * 100) : NaN;
};

// Cleans the line items typed in the invoice form. Throws an Error with a message the owner can act on.
// Accepts rates in rupees (`rate`) or paise (`r`), and quantity `qty`/`q`.
export function parseItems(raw) {
  if (!Array.isArray(raw)) throw new Error('Add at least one line.');
  const lines = [];
  for (const it of raw.slice(0, MAX_ITEMS + 1)) {
    const d = String(it?.d ?? it?.description ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 200);
    const q = Math.round(Number(it?.q ?? it?.qty ?? 1) * 100) / 100;
    const r = it?.r != null ? Number(it.r) : toPaise(it?.rate);
    if (!d && !r) continue; // empty row left in the form
    if (d.length < 2) throw new Error('Each line needs a description.');
    if (!Number.isFinite(q) || q <= 0 || q > 10000) throw new Error(`Quantity for “${d}” must be between 0.01 and 10,000.`);
    if (!Number.isInteger(r) || r < 0 || r > 1e8) throw new Error(`Rate for “${d}” isn’t a valid amount.`);
    lines.push({ d, q, r });
  }
  if (!lines.length) throw new Error('Add at least one line with a description and rate.');
  if (lines.length > MAX_ITEMS) throw new Error(`An invoice can have up to ${MAX_ITEMS} lines.`);
  return lines;
}

// How GST applies between the owner and a client: { taxMode, supply }. No GSTIN = no GST.
// A client with no state saved is treated as being in the owner's own state, as on the invoice form.
export function gstFor(sellerGstin, client) {
  if (!sellerGstin) return { taxMode: 'none', supply: client.state || null };
  const seller = stateOfGstin(sellerGstin);
  const supply = client.state || stateOfGstin(client.gstin) || seller;
  return { taxMode: seller && supply !== seller ? 'inter' : 'intra', supply: supply || null };
}

// Totals for an invoice. taxMode: 'none' | 'intra' (CGST + SGST) | 'inter' (IGST).
export function computeInvoice({ lines, discount = 0, taxMode = 'none', rate = 0 }) {
  const rows = lines.map((l) => ({ ...l, amt: Math.round(l.q * l.r) }));
  const subtotal = rows.reduce((a, l) => a + l.amt, 0);
  const disc = Math.min(Math.max(0, Math.round(discount) || 0), subtotal);
  const taxable = subtotal - disc;
  const gst = taxMode === 'none' ? 0 : GST_RATES.includes(rate) ? rate : 0;
  const tax = Math.round((taxable * gst) / 100);
  const cgst = taxMode === 'intra' ? Math.floor(tax / 2) : 0;
  const sgst = taxMode === 'intra' ? tax - cgst : 0;
  const igst = taxMode === 'inter' ? tax : 0;
  return { rows, subtotal, discount: disc, taxable, rate: gst, tax, cgst, sgst, igst, total: taxable + tax };
}
