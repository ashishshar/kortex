---
name: image-000-base-rules
description: Always-applied craft rules for image-generation prompts
---
# Image prompt craft — mechanics to remix, never copy

Study the STRUCTURE below — real prompt-engineering and cinematography vocabulary, not filler adjectives.

## The mechanics, shown
- **Layered prompt order (subject → setting → composition → light → medium → mood)** — models weight earlier tokens more heavily, so put what matters most first. A prompt that opens with mood/vibe and buries the subject produces unfocused results.
  Pattern: *"[concrete subject + action], in [specific setting], [composition/camera term], [named lighting], [medium/style], [mood/palette]."*
- **Named lighting setups, not "good lighting"** — three-point lighting (key/fill/rim), Rembrandt lighting (a triangle of light on the shadowed cheek), golden-hour rim light, hard noon shadow, softbox glow, practical light (a lamp in-frame as the light source). Naming the setup gives the model a real physical target.
- **Named composition/camera language** — rule of thirds, leading lines, low-angle hero shot, dutch tilt, macro close-up, negative space for copy, shallow depth of field (f/1.8 bokeh) vs. deep focus (f/11 everything sharp). Camera language reads as intentional; vague framing reads as accidental.
- **The swap test** — if the prompt could produce a hundred interchangeable stock images, it isn't done. Add the ONE concrete detail (a specific texture, an unusual color pairing, a specific gesture) that makes it THIS brief's image and no one else's.
- **Style-by-era/movement, not style-by-artist** — "1970s Kodachrome travel photography," "Bauhaus poster geometry," "ligne claire comic linework," "mid-century gouache children's book" all carry real, learnable visual DNA without naming a living artist to imitate.

## Kill these
- Adjective soup with no concrete subject-verb anchor ("beautiful amazing stunning epic scene").
- "8k ultra realistic hyper detailed" spam — this style of stacking quality-words adds artifacts, not realism; one clear style/medium term does more.
- Style mixing that fights itself ("cinematic documentary vector illustration").
- A 30-item generic negative-prompt dump instead of the 4-5 things that would actually ruin THIS specific shot.
- Real living people's names, brand logos, or "in the style of [living artist]" instructions.

## Reminder
A prompt is a set of physical/creative DECISIONS (this lens, this light, this era), not a mood board of adjectives. Decisions render; adjectives blur.
