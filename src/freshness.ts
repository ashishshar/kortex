/**
 * The model's training data has a knowledge cutoff and doesn't know today's real
 * date — left alone, it silently judges "is this time-sensitive?" from wording
 * alone (does the task say "latest"/"2026"/"breaking"?) with no anchor for what
 * "current" even means, so it defaults to its own (possibly stale) internal
 * knowledge for anything it doesn't recognize as obviously dated. This note
 * gives every research-capable agent the actual date plus an explicit
 * instruction to prefer research over stale memory whenever facts could have
 * changed — not just when the wording screams "time-sensitive."
 */
export function freshnessNote(): string {
  const today = new Date().toISOString().slice(0, 10);
  return `TODAY'S REAL DATE IS ${today}. Your own training knowledge has a cutoff and can be OUT OF DATE — you don't know what's changed since then. Don't assume something is still true just because you "know" it. Call research_topic FIRST whenever the topic touches anything that could have changed since training: named products/companies/people, prices, statistics, current events, trends, "latest"/"newest"/"this year", or any claim of fact you're not 100% certain is still accurate today. Only skip research for purely personal, opinion, or timeless-story content with no factual claims to verify. When in doubt, research — don't guess from stale memory.`;
}
