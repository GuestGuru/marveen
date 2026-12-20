// GG fork (HOOKDEDUPE1220). Measured 2026-12-20: all six sub-agents carried 23
// identical outgoing-copy-gate groups in PreToolUse, and ensureAgentHooks never
// collapsed them because its dedupe only runs when ADDING template commands.
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { dedupeExactHookGroups } from '../gg/hook-dedupe.js'
import { ensureAgentHooks, agentSettingsPath } from '../web/agent-scaffold.js'
import { PROJECT_ROOT } from '../config.js'

const MATCHER = '^(?:Bash|.*send_email.*|mcp__plugin_telegram_telegram__reply)$'
const GATE = "bash -c '[ -f /abs/scripts/hooks/outgoing-copy-gate.py ] && exec python3 -I -S /abs/scripts/hooks/outgoing-copy-gate.py; exit 0'"
const gateGroup = (over: Record<string, unknown> = {}, hook: Record<string, unknown> = {}) => ({
  matcher: MATCHER,
  hooks: [{ type: 'command', command: GATE, timeout: 15, ...hook }],
  ...over,
})

describe('dedupeExactHookGroups', () => {
  it('collapses 23 identical groups to 1 and keeps the others in order', () => {
    const other1 = { matcher: 'mcp__plugin_telegram_telegram__reply|mcp__plugin_telegram_telegram__edit_message', hooks: [{ type: 'command', command: 'gov', timeout: 5 }] }
    const other2 = { matcher: 'mcp__plugin_slack-channel_slack__reply', hooks: [{ type: 'command', command: 'gov', timeout: 5 }] }
    const hooks: Record<string, unknown> = {
      PreToolUse: [other1, ...Array.from({ length: 23 }, () => gateGroup()), other2],
    }
    expect(dedupeExactHookGroups(hooks)).toBe(true)
    expect(hooks.PreToolUse).toEqual([other1, gateGroup(), other2])
  })

  it('keeps a group whose matcher differs', () => {
    const hooks: Record<string, unknown> = { PreToolUse: [gateGroup(), gateGroup({ matcher: 'Bash' })] }
    expect(dedupeExactHookGroups(hooks)).toBe(false)
    expect(hooks.PreToolUse).toHaveLength(2)
  })

  it('keeps a group whose timeout differs', () => {
    const hooks: Record<string, unknown> = { PreToolUse: [gateGroup(), gateGroup({}, { timeout: 30 })] }
    expect(dedupeExactHookGroups(hooks)).toBe(false)
    expect(hooks.PreToolUse).toHaveLength(2)
  })

  it('keeps a group that differs only in an extra hook field (onFailure)', () => {
    const hooks: Record<string, unknown> = { PreToolUse: [gateGroup(), gateGroup({}, { onFailure: 'block' })] }
    expect(dedupeExactHookGroups(hooks)).toBe(false)
  })

  it('treats a matcher-less group as distinct from a matcher group', () => {
    const noMatcher = { hooks: [{ type: 'command', command: GATE, timeout: 15 }] }
    const hooks: Record<string, unknown> = { PreToolUse: [noMatcher, gateGroup()] }
    expect(dedupeExactHookGroups(hooks)).toBe(false)
  })

  it('ignores key order when comparing', () => {
    const reordered = { hooks: [{ timeout: 15, command: GATE, type: 'command' }], matcher: MATCHER }
    const hooks: Record<string, unknown> = { PreToolUse: [gateGroup(), reordered] }
    expect(dedupeExactHookGroups(hooks)).toBe(true)
    expect(hooks.PreToolUse).toEqual([gateGroup()])
  })

  it('drops identical hook objects inside one group, keeps differing ones', () => {
    const h = { type: 'command', command: GATE, timeout: 15 }
    const hooks: Record<string, unknown> = {
      Stop: [{ matcher: '*', hooks: [h, { ...h }, { ...h, timeout: 10 }, { ...h }] }],
    }
    expect(dedupeExactHookGroups(hooks)).toBe(true)
    expect(hooks.Stop).toEqual([{ matcher: '*', hooks: [h, { ...h, timeout: 10 }] }])
  })

  it('dedupes per event, not across events', () => {
    const hooks: Record<string, unknown> = { PreToolUse: [gateGroup()], PostToolUse: [gateGroup()] }
    expect(dedupeExactHookGroups(hooks)).toBe(false)
  })

  it('is idempotent', () => {
    const hooks: Record<string, unknown> = { PreToolUse: [gateGroup(), gateGroup(), gateGroup()] }
    expect(dedupeExactHookGroups(hooks)).toBe(true)
    const once = JSON.stringify(hooks)
    expect(dedupeExactHookGroups(hooks)).toBe(false)
    expect(JSON.stringify(hooks)).toBe(once)
  })

  it('handles empty, missing and malformed input', () => {
    expect(dedupeExactHookGroups(undefined)).toBe(false)
    expect(dedupeExactHookGroups(null)).toBe(false)
    expect(dedupeExactHookGroups({})).toBe(false)
    const odd: Record<string, unknown> = { PreToolUse: [], Stop: 'x', X: [null, 1, { matcher: 'a' }] }
    expect(dedupeExactHookGroups(odd)).toBe(false)
    expect(odd).toEqual({ PreToolUse: [], Stop: 'x', X: [null, 1, { matcher: 'a' }] })
  })
})

// Wiring: the collapse has to happen in the code that runs at agent start.
describe('ensureAgentHooks collapses exact-duplicate groups already on disk', () => {
  const NAME = 'hookdedupe-probe'
  const dir = join(PROJECT_ROOT, 'agents', NAME)
  const settings = agentSettingsPath(NAME)
  let root: string
  let projectScope: string

  beforeEach(() => {
    if (existsSync(join(dir, 'HANDOFF.md'))) throw new Error(`refusing: agents/${NAME} looks like a live agent`)
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(join(dir, '.claude'), { recursive: true })
    root = mkdtempSync(join(tmpdir(), 'hookdedupe-'))
    projectScope = join(root, 'repo', '.claude', 'settings.json')
    mkdirSync(join(projectScope, '..'), { recursive: true })
    writeFileSync(projectScope, JSON.stringify({ hooks: {} }))
  })
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
    rmSync(root, { recursive: true, force: true })
  })

  it('reduces 23 identical custom groups to 1 and stays stable on the next run', () => {
    const scopes = { user: settings, project: projectScope }
    // First run seeds the template so the next run takes the merge path.
    ensureAgentHooks(NAME, scopes)
    const seeded = JSON.parse(readFileSync(settings, 'utf-8')) as { hooks: Record<string, unknown[]> }
    const custom = { matcher: 'ProbeTool', hooks: [{ type: 'command', command: 'echo probe-dup', timeout: 7 }] }
    seeded.hooks.PreToolUse = [...(seeded.hooks.PreToolUse ?? []), ...Array.from({ length: 23 }, () => ({ ...custom }))]
    writeFileSync(settings, JSON.stringify(seeded, null, 2))

    expect(ensureAgentHooks(NAME, scopes)).toBe(true)
    const after = JSON.parse(readFileSync(settings, 'utf-8')) as { hooks: Record<string, Array<{ matcher?: string }>> }
    expect(after.hooks.PreToolUse.filter((g) => g.matcher === 'ProbeTool')).toHaveLength(1)

    expect(ensureAgentHooks(NAME, scopes)).toBe(false)
  })
})
