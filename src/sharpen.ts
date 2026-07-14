/**
 * The shared "anti-generic" standard for short-form validators (linkedin,
 * instagram, twitter, tagline, dating). These agents have no outline stage, so
 * the WRITE⇄VALIDATE loop is the only place quality is enforced — which means the
 * validator must be HARSH, or a generic first draft sails through on attempt 1.
 *
 * Prepending this makes the validator assume the draft is generic AI writing
 * until it proves otherwise, and DEFAULT TO RETRY. That forces the loop to
 * actually iterate and sharpen instead of rubber-stamping. It demands specificity
 * that's ACHIEVABLE from the brief (never invented facts) — so it pushes toward
 * sharper, not toward fabrication.
 */
export const ANTI_GENERIC = `<anti_generic_standard>
<role>You are a sharp, skeptical editor. Your job is to catch GENERIC, forgettable, AI-default writing — while PASSING writing that is genuinely specific and fresh. Be demanding, but fair: judge the hook, the core idea, and the overall specificity — do NOT nitpick every ordinary connective sentence.</role>

<fail_conditions note="fail the draft if ANY of these are true">
- the HOOK / opening line is generic — the kind that could open a hundred other posts on this topic
- the CENTRAL idea is a platitude anyone could have written, with no specific angle, detail, or stance
- it leans on vague filler and empty adjectives ("significant", "powerful", "amazing", "add value", "the truth is", "in a world where") instead of concrete specifics
- it reads as competent-but-interchangeable overall — nothing that only THIS writer, on THIS topic, could have said
- it's written for "everyone" — no sense of a SPECIFIC reader. Good copy aims at one reader's wants, fears, or objection; if you can't tell who it's for, fail it
</fail_conditions>

<pass_condition>Pass the draft if its hook is specific, its core point carries a real angle/detail/stance, and it's concrete overall — even if a connective sentence or two is ordinary.</pass_condition>

<sharpening_direction>Push toward specificity that's ACHIEVABLE from the brief/topic/angle — real detail, a concrete image, a sharp turn, a genuine stance. NEVER reward or request invented facts, fake stats, or made-up names to seem specific; if a real detail is missing, a sharper angle or phrasing is the fix, not a fabricated one. When you fail it, quote the exact generic line and say how to sharpen it.</sharpening_direction>
</anti_generic_standard>`;
