# Design direction — "Signboard & Ledger"

The site should feel like it was made by one careful person in India, not by a template or an AI.
Reference points: hand-painted shop signboards, a printed rate card, a ledger book. Print, not app.

## What we avoid (the "AI website" look)
- Purple/indigo gradients, glow, glassmorphism, blurred blobs
- Emoji or generic icon sets in front of every heading
- Centered hero + two buttons + fake browser screenshot
- Rows of identical rounded cards with an icon, a title and two lines
- Made-up stats ("+38% orders", "#1 on Google"), fake testimonials, fake client logos
- Words: elevate, seamless, unlock, empower, cutting-edge, next-level, transform, journey
- "We" when it's one person

## Voice
First person, plain English, short sentences, specific numbers. "I build it in about a week" — not "Our expert team delivers world-class solutions".

## Palette (3 colours + ink)
| Token | Hex | Use |
|---|---|---|
| paper | `#F5F0E6` | page background (warm, like paper) |
| paper-2 | `#ECE5D6` | alternate bands, table heads |
| ink | `#1C1B18` | text, rules, primary buttons |
| ink-2 | `#4A473F` | secondary text |
| sindoor | `#C2391B` | the one accent: links, highlights, key numbers |
| leaf | `#2F5D3A` | success states only |

Contrast: ink on paper 15:1, ink-2 on paper 8:1, sindoor on paper 5.1:1 (AA for text).

## Type (no web fonts — zero download, instant render)
- Display: `"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif` — big, tight, sometimes italic for one word
- Body: system sans (`system-ui, "Segoe UI", Roboto…`)
- Labels, prices, step numbers: `ui-monospace, "Cascadia Mono", Consolas, monospace`, uppercase, letter-spaced

## Layout
- Left-aligned, asymmetric. Hairline 1px ink rules between sections, not shadows.
- Sections are numbered like a ledger: `01 — Services`.
- Lists as rows separated by rules (like a rate card), not card grids.
- Corners: 2px. Buttons are solid ink rectangles; hover flips to sindoor.
- Hero right side: a printed "estimate slip" showing exactly what ₹4,999 buys.

## Motion
Almost none. Underline slides on links, button colour change, popup fades in 150ms. Respects reduced motion.

## Form success
Native `<dialog>`: one heading, one sentence with their name and phone, a reference number, one Close button.
