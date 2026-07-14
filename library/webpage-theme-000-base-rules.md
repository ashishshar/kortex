---
name: webpage-theme-000-base-rules
description: Always-applied craft rules for LIVE visual themes (extracted from screenshots, not fixed named presets)
---
# Visual theme craft — remixed from screenshots, never copy marks

A landing page's page-TYPE (saas/local-business/donation/etc.) determines its content structure. Its visual look is a **live design system extracted from best-in-class landing screenshots for THIS brief** — not a fixed catalog named “minimal-mono / dark-tech / bold-gradient.”

## The mechanics, shown
- **Commit to ONE live token set fully, never blend** — the extracted `:root` CSS variables (bg, ink, accent, hero, type, radius, depth) are law for the page. Half-following them and half-defaulting to generic SaaS-blue reads as indecisive.
- **Tokens are concrete, not vibes** — specific hex values, a specific font stack, and a specific depth language (flat-shadow vs soft-gradient vs stark-mono vs bold-contrast).
- **Match look to brand register** — a children's daycare and a crypto exchange should never end up with the same accent/temperature even from the same screenshot pack; vision remaps tokens for the brief.
- **Dark themes need deliberate contrast** — named accent with readable body text; never low-contrast gray on black.
- **Depth language is singular** — shadows OR gradient mesh OR stark mono OR bold contrast — mixing depth languages reads as unplanned.

## Kill these
- Generic "Inter font, blue/purple accent, white background, rounded-lg cards" as the unexamined default.
- Ignoring the LIVE DESIGN THEME block / screenshot refs.
- Blending two depth languages on the same page.
- External fonts/CDN — system stacks only.

## Reminder
The theme is invented for THIS brief from screenshots — not defaulted to the fastest preset.
