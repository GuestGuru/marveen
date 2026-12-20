/**
 * GG fork (HOOKDEDUPE1220): collapse EXACT-duplicate hook groups in a settings
 * `hooks` block.
 *
 * MEASURED 2026-12-20: on all six sub-agents the PreToolUse event held 23
 * identical outgoing-copy-gate groups (same matcher, same command, same
 * timeout). They came from older upgrade passes that rewrote distinct entries
 * into identical ones (see the v1.56 note in fleet-channel-hooks.ts).
 * ensureAgentHooks only dedupes template commands against existing ones when
 * ADDING, so duplicates already on disk were never collapsed, and every
 * matching tool call ran the same gate 23 times.
 *
 * Scope is deliberately narrow: a group is removed only when an EARLIER group
 * in the same event is deep-equal to it (matcher, every other group field, and
 * the full hooks array: type, command, timeout, onFailure, ...). Inside one
 * group, a hook object deep-equal to an earlier one in the same group is
 * dropped. Anything that differs in any field -- matcher, timeout, extra key --
 * is kept. Order is preserved, the first occurrence wins. Key order inside an
 * object does not matter for the comparison.
 */

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    return `{${Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(value) ?? 'undefined'
}

/**
 * Mutates `hooks` in place. Returns true when anything was removed.
 * Non-array events and non-object groups are left untouched.
 */
export function dedupeExactHookGroups(hooks: Record<string, unknown> | null | undefined): boolean {
  if (!hooks || typeof hooks !== 'object') return false
  let changed = false
  for (const [event, list] of Object.entries(hooks)) {
    if (!Array.isArray(list)) continue
    // Pass 1: drop deep-equal duplicate hook objects inside each group.
    for (const group of list) {
      if (!group || typeof group !== 'object' || Array.isArray(group)) continue
      const g = group as Record<string, unknown>
      if (!Array.isArray(g.hooks)) continue
      const seen = new Set<string>()
      const kept = (g.hooks as unknown[]).filter((h) => {
        const key = canonical(h)
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      if (kept.length !== g.hooks.length) {
        g.hooks = kept
        changed = true
      }
    }
    // Pass 2: drop groups deep-equal to an earlier group in the same event.
    const seenGroups = new Set<string>()
    const keptGroups = list.filter((group) => {
      const key = canonical(group)
      if (seenGroups.has(key)) return false
      seenGroups.add(key)
      return true
    })
    if (keptGroups.length !== list.length) {
      hooks[event] = keptGroups
      changed = true
    }
  }
  return changed
}
