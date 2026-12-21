// GG fork (CLAUDE56SELECTION1221): the Claude line a NEW pick and a recommendation land on.
// One place for both, so the short aliases (agent-config.ts) and the model advisor
// (model-suggest.ts) cannot drift apart. Pure module, zero imports.
//
// NOT a migration: MODEL_ALIASES keeps resolving a saved 'opus' / 'sonnet' to its old model, and
// a saved full id is never rewritten. See docs/model-catalog-compatibility.md.

/** Plain id, the one the pickers offer; Opus 5.x and Sonnet 5.x run a 1M window without [1m]. */
export const GG_CURRENT_OPUS_MODEL = 'claude-opus-5-6'
/** Claude Code 2.1.354 reports contextWindow 1000000 for the plain id (measured 2026-12-21). */
export const GG_CURRENT_SONNET_MODEL = 'claude-sonnet-5-6'

/** Version-pinned short names: new keys, so no saved configuration changes its meaning. */
export const GG_PINNED_56_ALIASES: Readonly<Record<string, string>> = {
  'opus-5-6': 'claude-opus-5-6',
  opus56: 'claude-opus-5-6',
  'sonnet-5-6': 'claude-sonnet-5-6',
  sonnet56: 'claude-sonnet-5-6',
}
