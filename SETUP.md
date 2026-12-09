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

## 4. Zoho Mail alerts (har lead pe email)
1. https://api-console.zoho.in → **Self Client** → Client ID + Secret copy karo
2. Self Client → **Generate Code**, scope: `ZohoMail.messages.CREATE,ZohoMail.accounts.READ`, duration 10 min
3. Us code se refresh token lo (PowerShell):
   ```powershell
   Invoke-RestMethod -Method Post "https://accounts.zoho.in/oauth/v2/token?grant_type=authorization_code&client_id=CLIENT_ID&client_secret=CLIENT_SECRET&code=CODE"
   ```
4. Account ID: `Invoke-RestMethod https://mail.zoho.in/api/accounts -Headers @{Authorization="Zoho-oauthtoken ACCESS_TOKEN"}` → `accountId`
5. Pages → **Settings → Variables and Secrets** (type **Secret**):
   `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`, `ZOHO_ACCOUNT_ID`, `ZOHO_FROM` (hello@sunilbishnoi.co.in), `LEAD_NOTIFY_TO` (jahan alert chahiye), `IP_SALT` (koi bhi random text)
6. Zoho Mail admin → domain ke **SPF, DKIM, DMARC** records Cloudflare DNS mein add karo.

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
Cloudflare → D1 → `sb-leads` → Console: `SELECT * FROM leads ORDER BY id DESC;`

## Local chalana
```powershell
npm install
npm run dev
```
