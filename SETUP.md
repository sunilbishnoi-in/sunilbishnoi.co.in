# One-time setup (15–20 minute)

Already done: code, GitHub repo, D1 database `sb-leads` (table `leads`), Node.js 26 LTS.

## 1. GitHub se auto deploy
Pages project `sunilbishnoi` bana hua hai, par wo GitHub se juda nahi hai. Deploy `.github/workflows/deploy.yml` karta hai. Ek baar ye do secrets daalne hain:
1. dash.cloudflare.com → **My Profile → API Tokens → Create Token → Create Custom Token**
   - Permission: **Account → Cloudflare Pages → Edit** (sirf yahi ek)
   - Account Resources: sirf apna account
2. GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**
   - `CLOUDFLARE_API_TOKEN` = upar wala token
   - `CLOUDFLARE_ACCOUNT_ID` = Cloudflare account ID (Workers & Pages page par dikhta hai)

Ab `main` par har push ke baad site apne aap update hogi. Status: repo ka **Actions** tab. Wahan **Deploy → Run workflow** se bina push ke bhi deploy ho sakta hai. Apne computer se `npm run deploy` pehle ki tarah chalta hai.

## 2. D1 database bind karo
Pages project → **Settings → Bindings → Add → D1 database**
- Variable name: `DB`
- Database: `sb-leads`
Phir dobara deploy karo (step 1).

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

## Admin panel — https://sunilbishnoi.co.in/admin/
Yahan sab track hota hai:
- **Dashboard** — naye enquiries, monthly recurring income (MRR), unpaid / overdue invoices
- **Enquiries** — search, status (new → contacted → quoted → won / lost), notes, WhatsApp/Call button, CSV export, "Convert to client"
- **Clients** — plan (one-time / managed), stage (onboarding → live), domain, setup fee, monthly fee, billing day
- **Invoices** — "Create this month's invoices" (har managed client ka ek, duplicate nahi banta; Settings mein GSTIN ho to 18% GST upar se judta hai), manual invoice, "Mark paid" (UPI/bank/cash). Sirf sabse naya invoice delete hota hai, wo bhi email ya paid hone se pehle; baaki ke liye "Cancel invoice", taaki number lagataar rahein
- **Activity** — har change ka log (kisne, kab, kya)
- **Settings** — password change, logout

Pehla login: `ADMIN-LOGIN.txt` (sirf aapke computer pe, GitHub pe nahi jaata). Login ke baad Settings mein password badlo, phir file delete karo.
Password bhool gaye? `npm run admin:create -- <aapka-email>` — naya password `ADMIN-LOGIN.txt` mein aa jayega.

## Security (already in place)
- Admin: PBKDF2 password hash (100k rounds), session cookie `__Host-` + HttpOnly + Secure + SameSite=Strict, 12 ghante mein expire
- 5 galat password → account 15 min lock; ek IP se 10 galat try → 15 min block
- Har data-change request same-site Origin check (CSRF se bachav), sirf JSON
- Strict CSP: koi inline script/style nahi, sirf apne domain ki JS (esbuild bundle, hashed naam)
- STRICT D1 tables, har column pe length/value check, sirf parameterised queries
- IPs sirf salted SHA-256 hash ke roop mein; 5 enquiries / IP / 10 min
- CSV export formula-injection se safe
- Purani enquiries 12 mahine baad auto-delete (clients wali nahi)
- Cloudflare account pe **2FA** zaroor on karo

## Local chalana
```powershell
npm install
npm run dev
```
