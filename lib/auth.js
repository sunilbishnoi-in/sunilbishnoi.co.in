// Admin authentication: PBKDF2 password hashes, server-side sessions, lockout.
import { sha256Hex, toHex, randomHex, HttpError } from './http.js';

export const COOKIE = '__Host-sb_admin';
// A session ends after 15 minutes without activity, and after 12 hours in any case.
export const SESSION_IDLE_MIN = 15;
const SESSION_MAX_HOURS = 12;
const PBKDF2_ITER = 100000; // max allowed by Workers
const MAX_FAILS_PER_USER = 5; // then 15-minute lock
const MAX_FAILS_PER_IP = 10; // per 15 minutes

export async function hashPassword(password, saltHex, iterations = PBKDF2_ITER) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = Uint8Array.from(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return toHex(new Uint8Array(bits));
}

// Constant-time compare of two equal-length hex strings
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function checkPasswordStrength(pw) {
  if (typeof pw !== 'string' || pw.length < 12) return 'Use at least 12 characters.';
  if (pw.length > 200) return 'That password is too long.';
  if (!/[a-z]/i.test(pw) || !/\d/.test(pw)) return 'Use letters and at least one number.';
  return '';
}

// Two database round trips in all: (1) lockout check + user lookup together, (2) all the writes together.
// Housekeeping runs after the response (waitUntil), so it never slows the login down.
export async function login(env, ipH, email, password, userAgent, waitUntil = (p) => p) {
  const [fails, users] = await env.DB.batch([
    env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip_hash = ?1 AND ok = 0 AND created_at > datetime('now','-15 minutes')").bind(ipH),
    env.DB.prepare("SELECT id, pw_hash, pw_salt, pw_iter, failed_logins, locked_until > datetime('now') AS locked FROM admin_users WHERE email = ?1").bind(email),
  ]);
  if ((fails.results[0]?.n || 0) >= MAX_FAILS_PER_IP) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
  const user = users.results[0];

  // Always do the expensive hash so response time doesn't reveal whether the email exists
  const candidate = await hashPassword(password, user?.pw_salt || '0'.repeat(32), user?.pw_iter || PBKDF2_ITER);
  const ok = !!user && !user.locked && safeEqual(candidate, user.pw_hash);
  const attempt = env.DB.prepare('INSERT INTO login_attempts (ip_hash, ok) VALUES (?1, ?2)').bind(ipH, ok ? 1 : 0);

  if (!ok) {
    const writes = [attempt];
    if (user && !user.locked) {
      writes.push(env.DB.prepare(
        "UPDATE admin_users SET failed_logins = ?1, locked_until = CASE WHEN ?1 >= ?2 THEN datetime('now','+15 minutes') ELSE locked_until END WHERE id = ?3"
      ).bind(user.failed_logins + 1, MAX_FAILS_PER_USER, user.id));
    }
    await env.DB.batch(writes);
    throw new HttpError(401, user?.locked ? 'Account temporarily locked. Try again in 15 minutes.' : 'Wrong email or password.');
  }

  const token = randomHex(32);
  await env.DB.batch([
    attempt,
    env.DB.prepare("UPDATE admin_users SET failed_logins = 0, locked_until = NULL, last_login_at = datetime('now') WHERE id = ?1").bind(user.id),
    env.DB.prepare(
      `INSERT INTO admin_sessions (token_hash, user_id, expires_at, ip_hash, user_agent)
       VALUES (?1, ?2, datetime('now', ?3), ?4, ?5)`
    ).bind(await sha256Hex(token), user.id, `+${SESSION_IDLE_MIN} minutes`, ipH, (userAgent || '').slice(0, 300)),
  ]);
  waitUntil(env.DB.batch([
    env.DB.prepare("DELETE FROM admin_sessions WHERE expires_at < datetime('now')"),
    env.DB.prepare("DELETE FROM login_attempts WHERE created_at < datetime('now','-30 days')"),
  ]).catch(() => {}));
  return { token, userId: user.id, email };
}

// No Max-Age: the cookie is dropped when the browser closes. The server enforces the 15-minute idle limit.
export const sessionCookie = (token) => `${COOKIE}=${token}; Path=/; Secure; HttpOnly; SameSite=Strict`;
export const clearCookie = () => `${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`;

function readCookie(request) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return v.join('=');
  }
  return '';
}

// Returns { user, tokenHash, expiresIn } or null.
// The session must be unexpired, younger than 12 hours, and used from the same browser it was created in.
export async function currentUser(request, env) {
  const token = readCookie(request);
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT u.id, u.email, s.user_agent, s.last_seen_at < datetime('now','-1 minute') AS stale
     FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id
     WHERE s.token_hash = ?1 AND s.expires_at > datetime('now') AND s.created_at > datetime('now', ?2)`
  ).bind(tokenHash, `-${SESSION_MAX_HOURS} hours`).first();
  if (!row) return null;
  // A stolen cookie used from a different browser is refused, and the session is ended.
  if ((row.user_agent || '') !== (request.headers.get('User-Agent') || '').slice(0, 300)) {
    await env.DB.prepare('DELETE FROM admin_sessions WHERE token_hash = ?1').bind(tokenHash).run();
    return null;
  }
  // Activity pushes the 15-minute limit forward. One write per minute at most keeps clicks fast.
  if (row.stale) {
    await env.DB.prepare("UPDATE admin_sessions SET last_seen_at = datetime('now'), expires_at = datetime('now', ?2) WHERE token_hash = ?1")
      .bind(tokenHash, `+${SESSION_IDLE_MIN} minutes`).run();
  }
  return { user: { id: row.id, email: row.email }, tokenHash };
}

export async function changePassword(env, userId, current, next) {
  const u = await env.DB.prepare('SELECT pw_hash, pw_salt, pw_iter FROM admin_users WHERE id = ?1').bind(userId).first();
  if (!u || !safeEqual(await hashPassword(current, u.pw_salt, u.pw_iter), u.pw_hash)) throw new HttpError(400, 'Current password is wrong.');
  const weak = checkPasswordStrength(next);
  if (weak) throw new HttpError(400, weak);
  const salt = randomHex(16);
  await env.DB.prepare('UPDATE admin_users SET pw_hash = ?1, pw_salt = ?2, pw_iter = ?3 WHERE id = ?4')
    .bind(await hashPassword(next, salt), salt, PBKDF2_ITER, userId).run();
}

// ---------- Forgot password: 7-digit code by email ----------
// The code lives in Workers KV for 5 minutes. Only a salted SHA-256 of it is stored, it works once,
// and 5 wrong tries burn it. Requests are limited per IP and per account (in D1, which is consistent).
export const OTP_MINUTES = 5;
const OTP_TRIES = 5;
const otpKey = async (email) => `reset:${await sha256Hex(email)}`;
const otpHash = (env, uid, code) => sha256Hex(`${env.IP_SALT}:otp:${uid}:${code}`);

// Uniform 7-digit code (rejection sampling, so no digit is more likely than another).
export function sevenDigitCode() {
  const limit = Math.floor(2 ** 32 / 1e7) * 1e7;
  for (;;) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0];
    if (n < limit) return String(n % 1e7).padStart(7, '0');
  }
}

// Always resolves the same way whether or not the email exists (no account enumeration).
export async function requestPasswordReset(env, { ipH, email, send }) {
  if (!env.OTP_KV) throw new HttpError(503, 'Password reset is not set up (OTP_KV).');
  const ipCount = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM password_resets WHERE ip_hash = ?1 AND created_at > datetime('now','-1 hour')"
  ).bind(ipH).first('n');
  if (ipCount >= 5) throw new HttpError(429, 'Too many code requests. Try again in an hour.');

  const user = await env.DB.prepare('SELECT id FROM admin_users WHERE email = ?1').bind(email).first();
  if (!user) return;
  const userCount = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM password_resets WHERE user_id = ?1 AND created_at > datetime('now','-1 hour')"
  ).bind(user.id).first('n');
  if (userCount >= 3) return;
  // One code per minute at most: a second click inside a minute keeps the first code.
  const key = await otpKey(email);
  const old = await env.OTP_KV.get(key, 'json');
  if (old && Date.now() - old.created < 60_000) return;

  const code = sevenDigitCode();
  const exp = Date.now() + OTP_MINUTES * 60_000;
  await env.OTP_KV.put(key, JSON.stringify({ h: await otpHash(env, user.id, code), uid: user.id, exp, created: Date.now(), tries: 0 }),
    { expiration: Math.ceil(exp / 1000) });
  // The D1 row only counts requests; it holds a random value, never the code.
  await env.DB.prepare(
    "INSERT INTO password_resets (token_hash, user_id, expires_at, ip_hash) VALUES (?1, ?2, datetime('now', ?3), ?4)"
  ).bind(randomHex(32), user.id, `+${OTP_MINUTES} minutes`, ipH).run();
  await env.DB.prepare("DELETE FROM password_resets WHERE created_at < datetime('now','-7 days')").run();
  await send({ to: email, code, minutes: OTP_MINUTES });
}

export async function resetPassword(env, { ipH, email, code, next }) {
  if (!env.OTP_KV) throw new HttpError(503, 'Password reset is not set up (OTP_KV).');
  if (!/^\d{7}$/.test(String(code || ''))) throw new HttpError(400, 'Enter the 7-digit code from the email.');
  const weak = checkPasswordStrength(next);
  if (weak) throw new HttpError(400, weak);
  const recentFails = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM login_attempts WHERE ip_hash = ?1 AND ok = 0 AND created_at > datetime('now','-15 minutes')"
  ).bind(ipH).first('n');
  if (recentFails >= MAX_FAILS_PER_IP) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');

  const key = await otpKey(email);
  const v = await env.OTP_KV.get(key, 'json');
  const expired = 'This code has expired or was already used. Ask for a new one.';
  if (!v || Date.now() > v.exp) throw new HttpError(400, expired);
  if (v.tries >= OTP_TRIES) { await env.OTP_KV.delete(key); throw new HttpError(400, expired); }
  if (!safeEqual(await otpHash(env, v.uid, code), v.h)) {
    const tries = v.tries + 1;
    await env.DB.prepare('INSERT INTO login_attempts (ip_hash, ok) VALUES (?1, 0)').bind(ipH).run();
    if (tries >= OTP_TRIES) { await env.OTP_KV.delete(key); throw new HttpError(400, 'Wrong code too many times. Ask for a new code.'); }
    await env.OTP_KV.put(key, JSON.stringify({ ...v, tries }), { expiration: Math.max(Math.ceil(v.exp / 1000), Math.ceil(Date.now() / 1000) + 61) });
    throw new HttpError(400, `Wrong code. ${OTP_TRIES - tries} ${OTP_TRIES - tries === 1 ? 'try' : 'tries'} left.`);
  }
  await env.OTP_KV.delete(key); // single use
  const salt = randomHex(16);
  await env.DB.batch([
    env.DB.prepare('UPDATE admin_users SET pw_hash = ?1, pw_salt = ?2, pw_iter = ?3, failed_logins = 0, locked_until = NULL WHERE id = ?4')
      .bind(await hashPassword(next, salt), salt, PBKDF2_ITER, v.uid),
    env.DB.prepare('DELETE FROM admin_sessions WHERE user_id = ?1').bind(v.uid),
  ]);
  return v.uid;
}
