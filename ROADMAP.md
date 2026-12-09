# sunilbishnoi.co.in — Pura Roadmap (A to Z)

> Goal: chhote business (street food, dukaan, clinic, salon, coaching) se leke badi company tak — sabko website bechna.
> Site khud itni fast, secure aur SEO-strong ho ki Google/AI search se customers khud aayein.

---

## 1. Business model (2 services)

| | **Plan A — Build & Handover** | **Plan B — Fully Managed** |
|---|---|---|
| Kya milta hai | Website banake client ko de dete hain (code + domain + hosting setup) | Website + hosting + updates + backups + database + monthly billing sab hum sambhalte hain |
| Payment | One-time | Setup fee + monthly |
| Kiske liye | Jo khud manage kar sakte hain / budget tight | Clinic, restaurant, shop — jinke paas time nahi |
| Starting price (badal sakte ho) | ₹4,999 (1-page) / ₹14,999 (business) / ₹49,999+ (company) | ₹999/month se |

**Recurring income (Plan B) hi asli business hai** — 100 managed clients × ₹999 = ₹1 lakh/month fixed.

## 2. Target audience → kaun, kya chahiye, kahan milega

| Segment | Unka dard | Website mein kya | Kahan milenge |
|---|---|---|---|
| Street food / dhaba / cafe | Google Maps pe nahi dikhte, menu share nahi hota | Menu page, WhatsApp order, Maps, timing | Local Instagram, Zomato pe jo hain |
| Clinic / doctor / dentist | Appointment phone pe, trust kam | Doctor profile, timings, appointment form, reviews | Justdial, Practo listings, Google Maps |
| Dukaan / retail | Online catalogue nahi | Product catalogue, WhatsApp enquiry | IndiaMART, local markets |
| Salon / gym / coaching | Leads kam | Packages, gallery, booking | Instagram |
| Company / factory | Professional image, B2B leads | Multi-page site, catalogue, enquiry CRM | LinkedIn, IndiaMART |

## 3. Tech stack (sab free / sasta, sab Cloudflare pe)

| Kaam | Tool | Kyun |
|---|---|---|
| Code | GitHub repo `sunilbishnoi.co.in` | Har change ka history, auto-deploy |
| Hosting | **Cloudflare Pages** (GitHub se connected) | Free, unlimited bandwidth, India mein fast (Mumbai/Delhi edge) |
| Backend API | **Cloudflare Pages Functions** (`/functions`) | Server ki zarurat nahi |
| Database | **Cloudflare D1** (`sb-leads`) | Leads, clients, billing records |
| Spam protection | **Cloudflare Turnstile** | Free CAPTCHA (bina puzzle ke) |
| Email | **ZeptoMail (Zoho transactional email)** | Lead alert + customer confirmation email |
| Analytics | **Cloudflare Web Analytics** | Free, cookie-free, fast |
| SEO | Google Search Console + Bing Webmaster | Indexing, keywords |

Website plain HTML/CSS/JS hai (koi heavy framework nahi) → Lighthouse 95-100, 3G pe bhi 1-2 sec mein khulti hai.

## 4. Traffic plan (sabse zaroori)

1. **Local SEO pages** — har industry ka page (`/clinic-website/`, `/restaurant-website/`…). Aage city × industry pages (`/clinic-website-jodhpur/`) — `scripts/build.mjs` mein data add karo, page apne aap banega.
2. **Google Business Profile** — "Website designer near me" ke liye. Aaj hi banao.
3. **Schema markup** (LocalBusiness, Service, FAQ) — already site mein hai → Google rich results + AI answers (ChatGPT/Gemini) mein naam aata hai.
4. **Blog / guides** (month 2+): "Clinic ke liye website kyun zaruri", "Google Maps pe dukaan kaise laayein" — Hindi + English dono.
5. **Portfolio demos** — har segment ka ek free demo site (street food, clinic) → Instagram reels mein "before/after".
6. **Outreach** — Google Maps pe jinki website nahi hai unki list → WhatsApp pe demo link bhejo (spam nahi, personal).
7. **Referral** — har client ko 1 month free agar wo naya client laaye.
8. **Directories** — Justdial, IndiaMART, Sulekha, Clutch pe listing (backlinks).

## 5. Security checklist (already done ✅ / todo ⬜)

- ✅ HTTPS + HSTS, strict Content-Security-Policy, X-Frame-Options, Referrer-Policy (`public/_headers`)
- ✅ Form input validation + length limits + honeypot + IP rate limit (5 / 10 min)
- ✅ Turnstile verification (secret set hote hi on)
- ✅ Secrets sirf Cloudflare env vars mein, code mein kabhi nahi
- ⬜ Cloudflare dashboard: SSL "Full (strict)", "Always Use HTTPS", Bot Fight Mode ON
- ⬜ Zoho: SPF, DKIM, DMARC DNS records (mail spam mein na jaaye)

## 6. Phases

| Phase | Kab | Kaam |
|---|---|---|
| **0 — Launch** | Week 1 | Site live, D1, Zoho mail, Turnstile, Search Console, Google Business Profile |
| **1 — Proof** | Week 2-4 | 3 demo sites (street food, clinic, shop), portfolio section, 5 pehle clients (discount pe) |
| **2 — Traffic** | Month 2-3 | 20+ city×industry pages, 8 blogs, Instagram reels, directory listings |
| **3 — Systemize** | Month 3-4 | Client dashboard (login), D1 mein clients + invoices, monthly billing reminders (Zoho mail cron) |
| **4 — Scale** | Month 5+ | Templates per industry (1 din mein delivery), freelancer team, Razorpay payments |

## 7. Aage ke prompts (copy-paste karo)

1. "Portfolio section mein clinic aur street food ka demo site banao `/demo/clinic/` aur `/demo/food/`"
2. "Jodhpur, Jaipur, Bikaner ke liye city × industry SEO pages banao"
3. "Admin page banao jahan D1 ke saare leads dikhein (password protected, Cloudflare Access se)"
4. "Clients aur invoices ke liye D1 tables + monthly bill reminder email (Cron Trigger) banao"
5. "Blog section banao aur pehle 3 Hindi articles likho"
6. "Razorpay payment link integrate karo managed plan ke liye"

## 8. Setup jo aapko ek baar karna hai

Dekho `SETUP.md`.
