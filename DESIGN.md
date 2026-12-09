# Design — warm, calm, readable

The site should feel like it was made by one careful person, not by a template or an AI.
Colours and type follow the calm, warm look Claude uses: off-white paper, near-black ink, one clay accent, a serif for headings.

## Who it's for (research)
Small-business owners who don't have a website usually give one of three reasons:
1. **"I don't need one, Instagram / Google Maps is enough"** — answered by *Why a website*: you own it, it shows up when people search, it works while you sleep.
2. **"It's too expensive"** — answered by a fixed price from ₹4,999 shown on the first screen, and a price table with no hidden costs.
3. **"I don't have time / I'm not technical"** — answered by the managed option: send changes on WhatsApp, I handle hosting, domain, updates.

Indian SMB owners also care a lot about looking trustworthy, so the copy talks about looking professional and being easy to find.
Sources: Clutch small-business website survey, GoDaddy small-business study, LinkedIn Work Change SMB report (India).

The site is for **any** business — no industry categories.

## What we avoid (the "AI website" look)
- Purple/indigo gradients, glow, glassmorphism, blurred blobs
- Emoji or generic icon sets in front of every heading
- Made-up stats, fake testimonials, fake client logos
- Words: elevate, seamless, unlock, empower, cutting-edge, next-level, transform, journey
- "We" when it's one person

## Voice
First person, plain English, short sentences, specific numbers.

## Palette
| Token | Hex | Use |
|---|---|---|
| bg | `#faf9f5` | page background |
| bg-2 | `#f0eee6` | alternate bands, table heads |
| ink | `#141413` | text |
| ink-2 | `#3d3d3a` | secondary text |
| ink-3 | `#6b6a64` | hints, captions |
| line / line-2 | `#e3e0d4` / `#cfcbbd` | borders |
| clay | `#d97757` | decoration only (logo, accents on large shapes) |
| clay-deep | `#b4532f` | buttons, links, highlighted words — passes AA on bg |
| clay-soft | `#f5e3da` | focus ring, soft highlights |
| ok | `#3f6b4a` | success |

## Type (self-hosted, no Google Fonts request)
- Headings: **Source Serif 4** (variable) — `/assets/fonts/serif.woff2`, italic for one highlighted word
- Body and UI: **Instrument Sans** (variable) — `/assets/fonts/sans.woff2`
- `font-display: swap`, latin subset only (~135 KB total)

## Layout
- Mobile first. Below 860px the nav collapses into a menu button; below 760px the price table becomes stacked cards.
- Buttons are full-width on phones, minimum 44px tall.
- Rounded corners 8–16px, soft borders instead of heavy shadows.

## Logo / favicon
Plain SVG, no text inside: a clay rounded square with a rising half-sun over a line. Same shape inline in the header and as `/assets/favicon.svg`.

## Form success
Native `<dialog>`: a tick, "Thank you, {name}", their phone number, a reference number (SB-YYMM-0001), one Close button.

## Admin panel
Same palette and fonts. Sidebar on desktop, scrolling tab bar on phones. Plain tables, coloured status badges.
