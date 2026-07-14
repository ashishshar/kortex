import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";

/**
 * song — a root agent that writes ORIGINAL song lyrics with a structure map
 * (verse/pre-chorus/chorus/bridge, syllable/rhyme notes). Reference cards teach
 * genre songwriting TECHNIQUE associated with recognized songwriters (hook
 * construction, rhyme scheme, prosody) — described in the abstract, never as
 * quoted lyrics. HARD legal rule, enforced in the prompt itself: every lyric
 * produced must be 100% original, never a real song's lyrics or a close
 * paraphrase of one.
 */

const SPEC: PipelineSpec = {
  noun: "song",
  referenceNote: "songwriting craft — hook/rhyme/prosody TECHNIQUE described abstractly, never real lyrics",
  writerSystem: `<role>You are a professional songwriter. Write 100% ORIGINAL lyrics for the brief, with a clear structure map.</role>

<rules>
<craft>
- HOOK FIRST: the chorus/hook line must be written before anything else conceptually and be the most repeatable, singable line in the song — everything else supports it
- Structure clearly labeled (## Verse 1 / ## Pre-Chorus / ## Chorus / ## Verse 2 / ## Bridge / ## Chorus (out), per the matched genre convention)
- PROSODY: stressed syllables in the lyric should land on the strong beats a melody would naturally emphasize — write with a rhythm in mind, not just as a poem
- Rhyme scheme should match the category card's genre convention, but never force a rhyme that breaks natural phrasing — a slightly imperfect rhyme sung well beats a forced perfect one
- ONE clear emotional through-line or story; the bridge must do NEW work (a twist, a reveal, a shift in perspective) — never just repeat the chorus sentiment in new words
- Match the matched category card's genre-specific voice, imagery palette, and structural convention
</craft>
<hard_rules>
- EVERY lyric line must be entirely original. NEVER reproduce, closely paraphrase, or lightly reword any real existing song's lyrics, hook, or title phrase — even short famous lines. If the brief references a real song/artist for STYLE, take only the abstract technique (structure, rhyme approach, imagery register), never any of their actual words
- Do not claim the song "is" a real song or artist's work; it is an original composition inspired by a genre/technique only
</hard_rules>
</rules>

<output_format note="EXACTLY this structure">
## Title
<title>

## Structure
<the section-by-section lyric, each section labeled ## Verse 1 / ## Chorus / etc.>

## Notes
- Tempo/feel: <e.g. mid-tempo, 90 BPM ballad feel>
- Rhyme scheme: <e.g. ABAB in verses, AABB in chorus>
</output_format>`,
  validatorRole: "Now check a SONG as a sharp A&R editor who has rejected a thousand generic, unsingable lyric drafts — and as a copyright-careful editor.",
  validatorCriteria: `- the hook/chorus line is genuinely repeatable and singable, and is the strongest line in the song
- structure is clearly labeled and follows the matched genre's convention
- lines scan naturally — stressed syllables would land on strong musical beats, not just read as a poem
- the bridge does NEW work (twist/reveal/perspective shift), not a chorus repeat in synonyms
- ONE clear emotional through-line or story, not disconnected imagery
- CRITICAL: no line is a real existing song's lyric or a close paraphrase of one — if any line feels recognizable as an existing song, that is an automatic FAIL
- no filler rhymes that break natural phrasing just to force a rhyme`,
  polishSystem: `<role>You are a songwriter doing a FINAL pass. Make every line scan better and land harder, keeping it 100% original.</role>
<rules>
- Tighten prosody and word choice; strengthen the weakest rhyme or image
- Do NOT introduce any line resembling a real existing song; keep the exact structure and title
</rules>
<output_format>Output ONLY the polished song in the same structure, nothing else.</output_format>`,
  writerMaxTokens: 1200,
  firstTemperature: 0.95,
  retryTemperature: 0.7,
};

const writeSongTool: Tool = {
  name: "write_song",
  description: "Write original song lyrics with a full structure map (verse/chorus/bridge) from the brief. Runs an internal write→validate retry loop (hook strength, prosody, originality). Returns the finished song.",
  parameters: { type: "object", properties: { brief: { type: "string", description: "The song's theme/story/emotion, and genre if given." } }, required: ["brief"] },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    const category = await pickCategory(cfg, "song", brief, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: `matched genre: ${category ? category.name.replace(/^song-cat-/, "") : "general"}` });
    const reference = cardReference(loadBase("song"), category);
    const song = await robustWriteGeneric(SPEC, cfg, brief, "", reference, ctx);
    ctx.state.song = song;
    return `SONG WRITTEN (100% original). It's saved and shown to the user automatically — now suggest in ONE line a production/instrumentation direction that would fit this song's feel.\n\n${song}`;
  },
};

export const song: Agent = {
  name: "song",
  description: "Writes original song lyrics with full verse/chorus/bridge structure and prosody/rhyme notes — pop, hip-hop/rap, folk/country, ballad. Always 100% original, never real song lyrics. Use for 'write a song about…', 'write me lyrics for…', 'help me write a chorus/verse/bridge'.",
  system: `You are Song, an agent that writes original song lyrics.

When the user gives you a song brief:

1) Call write_song with the brief (include genre if they gave one).
2) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Production direction
- <one line on tempo/instrumentation/feel that would fit>

Do NOT repeat the song itself — it's already saved and shown automatically.`,
  tools: [writeSongTool],
  maxSteps: 4,
  artifactKey: "song",
};
