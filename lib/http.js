// Shared helpers for Pages Functions.

const SEC_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  // _headers doesn't apply to Functions, so API responses carry their own.
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'X-Robots-Tag': 'noindex',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
};

export function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...SEC_HEADERS, ...extra },
  });
}

// Strip control characters and bidi overrides, trim, cap length.
export const clean = (v, max) =>
  String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩]/g, '').trim().slice(0, max);

export async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return toHex(new Uint8Array(buf));
}

export const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
export const randomHex = (n) => toHex(crypto.getRandomValues(new Uint8Array(n)));

export const ipHash = (request, env) => sha256Hex(`${env.IP_SALT}:${request.headers.get('CF-Connecting-IP') || 'unknown'}`);

// Browsers say where a request came from (Sec-Fetch-Site). Anything from another site is refused,
// even reads, so other websites can't make the browser talk to the API on the owner's behalf.
export const crossSite = (request) => { const s = request.headers.get('Sec-Fetch-Site'); return !!s && s !== 'same-origin' && s !== 'none'; };

// Requests that change data must come from this site (blocks CSRF from other origins).
export function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return false;
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}

// Parse a JSON object body with a hard size limit (Content-Length can lie).
export async function readJson(request, maxBytes = 16 * 1024) {
  if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) throw new HttpError(415, 'Unsupported request.');
  const raw = await request.text();
  if (raw.length > maxBytes) throw new HttpError(413, 'Request too large.');
  let body;
  try { body = JSON.parse(raw); } catch { throw new HttpError(400, 'Invalid request.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Invalid request.');
  return body;
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
