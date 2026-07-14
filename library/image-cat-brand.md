---
name: image-cat-brand
description: Brand & marketing graphics — social posts, thumbnails, banners, logo concepts
match: logo, brand, thumbnail, banner, social media, poster, cover, youtube, instagram post
---
# Brand graphic & logo-concept prompts — mechanics to remix, never copy

## The mechanics, shown
- **Design for the destination, explicitly** — name the platform and its real constraints in the prompt: "YouTube thumbnail: one focal object, high contrast, must read at 120px," "Instagram Story 9:16, top third reserved clear for text overlay." Generic "social media graphic" ignores that every platform has different real display constraints.
- **One focal element, always** — thumbnails and posters live or die on a single glanceable focal point. Naming a SECOND focal element in the same prompt guarantees visual competition and a busier, weaker result.
- **Design the TEXT SLOT, not the text itself** — models render exact copy text poorly; instead prompt for the placement and negative space ("bold headline space, upper-left third, high contrast against background") and add real text afterward in software. This one substitution fixes most "AI thumbnail" failures.
- **Logo concepts as a CONCEPT SHEET, flat and vector-only** — explicitly say "flat vector logomark, single color on white, geometric, no gradients, no photorealism, no 3D" or the model defaults to rendering a glossy 3D badge instead of a usable mark. Ask for 3 distinct concepts, not one refined logo.
- **Palette locked to brand colors by NAME** — naming exact brand hues/color names (not "modern colors") keeps every generated asset consistent across a campaign.
- **Landing-page hero sections as a NAMED component prompt** — treat a hero section as its own distinct prompt type (as gated AI-prompt marketplaces for landing pages already do): specify the layout archetype explicitly ("centered headline over full-bleed gradient background," "split-screen: copy left, product render right," "asymmetric hero with floating UI card mockups"), the background TREATMENT by name (3D glassy gradient blobs, mesh gradient, abstract particle field, solid with subtle grain), and the same text-slot discipline as thumbnails — reserve space for the headline/subhead/CTA rather than asking the model to render that copy.

## Kill these
- Trying to get the model to render exact readable copy text — design the slot, add text in post.
- More than one focal point in a thumbnail or poster.
- "Modern, clean, minimal" as the entire style direction — that's an absence of decisions, not a decision.
- Requesting a photorealistic 3D logo when a flat vector mark was needed for actual brand use.

## Reminder
Brand graphics are built for a SPECIFIC platform's constraints and a SPECIFIC downstream use (text will be added, a mark will be vectorized) — design for that reality, not for a pretty standalone image.
