# Visual references (Kortex)

These packs make **deck** and **webpage** agents ground on *seen layouts*, not text keypoints alone.

## Layout

```text
library/visual-refs/
  deck/<pack-id>/
    manifest.json
    dna.md
    *.png|jpg|webp
  webpage/<pack-id>/
    …
```

Override locally (wins first):

- `~/.kortex/library/visual-refs/…`
- `~/.wryt/library/visual-refs/…`

## `manifest.json`

```json
{
  "id": "pitch-seed",
  "description": "…",
  "match": ["pitch", "investor", "seed"],
  "categoryHints": ["deck-cat-pitch", "pitch"],
  "images": ["01-….png"],
  "dnaFile": "dna.md",
  "maxImages": 4
}
```

## Adding REAL screenshots of decks / landing pages

1. Create a new pack folder (or version a new pack like `pitch-seed-v2` — do not overwrite an existing pack’s PNGs in place if agents may be mid-run; prefer a new id).
2. Drop your screenshots (PNG/JPEG/WebP). Keep each under ~2.5MB.
3. Write `dna.md` describing what to steal (spacing, hierarchy) and what NOT to copy (logos, trademarks).
4. Fill `manifest.json` with match keywords + categoryHints.
5. Rebuild is not required for library assets; next `kortex` run loads them.

## Screenshot packs vs wireframes

### Decks
- **`deck/funded-screenshots/`** — real public pitch-slide photos (preferred for pitch)
- **`deck/pitch-seed/`** — composition wireframes (fallback)

### Landing pages
- **`webpage/best-landing-screenshots/`** — real best-in-class landing screenshots (preferred). Vision extracts a **live CSS theme** per brief — not fixed named themes like “minimal-mono”.
- Older `minimal-mono` / `dark-tech` / `warm-editorial` packs are wireframe fallbacks only.

Remix composition + palette — never copy logos or trademarked product UI.

Regenerate wireframe boards only:

```bash
node scripts/generate-visual-ref-boards.mjs
```

## Runtime (deck)

1. `pickVisualGrounding()` scores packs (priority + keywords) → screenshot files
2. Vision **`extractDeckThemeFromImages`** builds a live `DeckTheme`
3. Writer sees screenshots + theme blurb
4. `exportDeck(..., theme)` paints PPTX/PDF with **that** theme

## Runtime (webpage)

1. `pickVisualGrounding("webpage")` → best-landing screenshots
2. Vision **`extractWebpageThemeFromImages`** builds live CSS tokens for THIS brief
3. Writer implements `:root` variables from that theme (self-contained HTML)
4. Saved under `~/Documents/kortex/pages/`
