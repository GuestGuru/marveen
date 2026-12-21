import { describe, it, expect } from 'vitest'
import { getSettingDefinition, validateSettingValue } from '../config-registry.js'
import { CLAUDE_MODEL_MIN_CLI } from '../claude-cli-support.js'

// GG fork (OPUS56DEFAULT1221): the owner made Opus 5.6 the fleet default on 2026-12-21.
// If the valueSet drops it, the settings editor rejects the value this install runs on.
describe('GG fork: Opus 5.6 as DEFAULT_AGENT_MODEL', () => {
  const def = getSettingDefinition('DEFAULT_AGENT_MODEL')!
  const fast = getSettingDefinition('MARVEEN_WORKER_MODEL_FAST')!

  it.each(['claude-opus-5-6', 'claude-opus-5-6[1m]'])('accepts %s for both worker settings', (id) => {
    expect(validateSettingValue(def, id)).toEqual({ ok: true, value: id })
    expect(validateSettingValue(fast, id)).toEqual({ ok: true, value: id })
  })

  it('keeps Opus 5.5 accepted (control: existing saved values)', () => {
    expect(validateSettingValue(def, 'claude-opus-5-5').ok).toBe(true)
  })

  it('carries the measured CLI minimum', () => {
    expect(CLAUDE_MODEL_MIN_CLI['claude-opus-5-6'].minCli).toBe('2.1.353')
  })
})
