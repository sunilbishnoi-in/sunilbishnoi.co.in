// Create or reset the admin login.
//   node scripts/create-admin.mjs <email> [--local]
// Generates a strong random password, stores only its PBKDF2 hash in D1 (remote by default),
// and writes the email + password to ADMIN-LOGIN.txt (git-ignored). Change it after first login.
import { webcrypto as crypto } from 'node:crypto';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const email = (process.argv[2] || '').trim().toLowerCase();
const local = process.argv.includes('--local');
if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) { console.error('Usage: node scripts/create-admin.mjs <email> [--local]'); process.exit(1); }

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const rnd = crypto.getRandomValues(new Uint8Array(20));
const password = [...rnd].map((b) => alphabet[b % alphabet.length]).join('').replace(/(.{5})(?!$)/g, '$1-') + '7';
const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
const hash = hex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256)));

const sql = `INSERT INTO admin_users (email, pw_hash, pw_salt, pw_iter) VALUES ('${email.replace(/'/g, "''")}', '${hash}', '${hex(salt)}', 100000)
ON CONFLICT(email) DO UPDATE SET pw_hash = excluded.pw_hash, pw_salt = excluded.pw_salt, pw_iter = excluded.pw_iter, failed_logins = 0, locked_until = NULL;
DELETE FROM admin_sessions WHERE user_id = (SELECT id FROM admin_users WHERE email = '${email.replace(/'/g, "''")}');`;

// Pass the SQL through a private temp file (command-line args get mangled on Windows)
const dir = mkdtempSync(join(tmpdir(), 'sb-admin-'));
const file = join(dir, 'admin.sql');
writeFileSync(file, sql, { mode: 0o600 });
try {
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  execFileSync(npx, ['wrangler', 'd1', 'execute', 'sb-leads', local ? '--local' : '--remote', '--file', `"${file}"`], { stdio: ['ignore', 'ignore', 'inherit'], shell: true });
} finally {
  rmSync(dir, { recursive: true, force: true });
}

writeFileSync('ADMIN-LOGIN.txt', `Admin panel: https://sunilbishnoi.co.in/admin/  (local: http://127.0.0.1:8799/admin/)
Email:    ${email}
Password: ${password}

Log in, open Settings and change this password. Then delete this file.
`);
console.log(`Admin ${email} saved (${local ? 'local' : 'remote'} DB). Password written to ADMIN-LOGIN.txt`);
