# Funded-deck visual DNA (screenshots — remix look, never copy marks)

These boards are **publicly discussed pitch slides** (Airbnb 2008, Buffer seed, LinkedIn Series B analyses) plus modern investor-template previews. Steal **palette temperature, type weight, whitespace, and layout grammar** — never logos, product UI pixels, or trademarked copy.

## What to extract into OUR design
1. **Cover / title** — dark or near-black field OR stark white with giant wordmark+line; one accent bar; huge breathing room.
2. **Problem** — sparse: headline as a claim + 2–3 short friction lines; lots of empty canvas.
3. **Competition** — true 2×2 / landscape table energy, not a bullet dump.
4. **Model / market** — clear columns or stacked bands; numbers as the hero when present.
5. **Modern previews** — contemporary investor density: bold sans, high contrast, one accent only.

## Exporter theme (critical)
The deck pipeline **reads these screenshots with vision** and builds a `DeckTheme` (ink / paper / accent / fonts / cover style). The PPTX/PDF painter uses that theme — **not a hardcoded navy/orange skin**.

If the brief sounds editorial / brutal / SaaS-clean, bias the theme toward the matching screenshot cluster (Airbnb = sparse classic; Buffer = clean SaaS blue; modern brutalist = stark contrast).

## Slide-type mapping
| Intent | Type |
|---|---|
| Cover / close | `title` |
| Narrative beat | `content` (≤4 short bullets) |
| Two comparisons | `two-column` |
| 2×2 competition | `matrix` |
| 3 big numbers | `metrics` |
| Process | `steps` |
| Product / media slot | `split` |
| Single hero KPI | `stat` |

## Hard rules
- Remix composition + theme tokens only.
- Never invent traction/raise numbers — use `[ADD: …]`.
- Never paste screenshot text into slides.
- One idea per slide; prefer visual types over walls of bullets.
