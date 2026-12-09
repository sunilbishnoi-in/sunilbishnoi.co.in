# One-time setup (15–20 minute)

Already done: code, GitHub repo, D1 database `sb-leads` (table `leads`), Node.js 26 LTS.

## 1. Cloudflare Pages ko GitHub se jodo
1. dash.cloudflare.com → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**
2. Repo `sunilbishnoi.co.in` chuno
3. Build settings:
   - Framework preset: **None**
   - Build command: `npm run build`
   - Build output directory: `public`
   - Environment variable: `NODE_VERSION` = `26`
4. **Save and Deploy**. Ab har `git push` pe site apne aap update hogi.

## 2. D1 database bind karo
Pages project → **Settings → Bindings → Add → D1 database**
- Variable name: `DB`
- Database: `sb-leads`
Phir **Deployments → Retry deployment**.

## 3. Domain jodo
Pages project → **Custom domains** → `sunilbishnoi.co.in` aur `www.sunilbishnoi.co.in` add karo (domain Cloudflare pe hai, DNS apne aap ban jayega).
Phir **SSL/TLS → Full (strict)**, **Always Use HTTPS = On**, **Security → Bots → Bot Fight Mode = On**.

## 4. Emails with ZeptoMail (lead alert to you + confirmation to the customer)
1. https://zeptomail.zoho.in → sign in with your Zoho account → **Add Mail Agent** (name: `website`)
2. **Domains → Add domain** `sunilbishnoi.co.in` → copy the **DKIM** and **CNAME (bounce)** records into Cloudflare DNS (proxy OFF / grey cloud) → **Verify**
3. Mail Agent → **SMTP/API → API** → copy the **Send Mail token**
4. Pages project → **Settings → Variables and Secrets**:
   | Name | Type | Value |
   |---|---|---|
   | `IP_SALT` | Secret | any long random text (required — form refuses to work without it) |
   | `ZEPTOMAIL_TOKEN` | Secret | the Send Mail token |
   | `MAIL_FROM` | Text | `hello@sunilbishnoi.co.in` |
   | `MAIL_FROM_NAME` | Text | `Sunil Bishnoi` |
   | `LEAD_NOTIFY_TO` | Text | the inbox where you want new enquiries |
5. Add an SPF record if you don't have one: TXT `@` → `v=spf1 include:zeptomail.in include:zoho.in ~all`, and DMARC: TXT `_dmarc` → `v=DMARC1; p=quarantine; rua=mailto:hello@sunilbishnoi.co.in`
6. Redeploy. Each lead row in D1 has `mail_status` (`both-sent`, `alert-sent`, `skipped`, `failed`) so you can see if an email didn't go out.

Email designs: open `docs/email-preview/owner.html` and `customer.html` in a browser.

## 5. Turnstile (spam protection)
Cloudflare → **Turnstile → Add widget** → domain `sunilbishnoi.co.in`.
- Site key → `src/site.mjs` mein `turnstileSiteKey` mein daalo, push karo
- Secret key → Pages secret `TURNSTILE_SECRET`

## 6. Apni details
`src/site.mjs` mein `whatsapp` number (e.g. `919876543210`) aur `email` set karo → push.

## 7. Traffic tools
- Cloudflare → **Web Analytics** → site add (Pages ke liye one-click)
- Google Search Console → domain add (DNS TXT Cloudflare mein) → `https://sunilbishnoi.co.in/sitemap.xml` submit
- Bing Webmaster Tools → Search Console se import
- Google Business Profile banao ("Website designer")

## Leads kaise dekhein
Cloudflare → D1 → `sb-leads` → Console:
```sql
SELECT ref, created_at, name, phone, type, plan, city, mail_status FROM leads ORDER BY id DESC LIMIT 50;
UPDATE leads SET status = 'contacted' WHERE ref = 'SB-2612-0001';
```

## Database security (already in place)
- STRICT table with length and value checks on every column
- Only parameterised queries (no SQL injection possible)
- IPs stored only as salted SHA-256 hashes
- 5 enquiries per IP per 10 min, repeat enquiries from the same phone merged for 30 min
- Old enquiries auto-deleted after 12 months (except `won`)
- Turn on **2FA** on your Cloudflare account — whoever logs in there can read the leads

## Local chalana
```powershell
npm install
npm run dev
```
