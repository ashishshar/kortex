# Creative refs (Kortex)

Separate library of **category DNA + prompts** used to remix deliverables.
Not hardcoded CSS, not locked HTML skins, not copy-paste templates.

## Domains

```text
library/creative-refs/
  webpage/<category-id>/   ← landing layout DNA
  deck/<category-id>/      ← pitch / sales deck DNA
  image/<category-id>/     ← image prompt DNA
  video/<category-id>/     ← video prompt DNA
```

Each pack:

```text
manifest.json
dna.md         # craft / layout / composition mechanics to REMIX
prompts.md     # optional — prompt patterns (image + video)
example.html   # optional — STRUCTURAL HTML layout ref (webpage); remix, never ship verbatim
```

## Runtime

1. Match brief → pick **2–3** packs (never all 30).
2. Inject DNA / prompts / HTML layout refs into planner/writer.
3. Model invents a **new** page/deck/prompt — remixes structure from HTML refs + live theme tokens.

Screenshot vision boards stay in `library/visual-refs/`.
Creative-refs is the expandable library (DNA + real HTML layout refs for landings).
