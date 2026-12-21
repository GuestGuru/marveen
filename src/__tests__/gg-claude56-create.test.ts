import { expect, it, vi } from 'vitest'

vi.mock('../web/claude-cli-version.js', async (orig) => ({
  ...(await orig<typeof import('../web/claude-cli-version.js')>()),
  measureClaudeCliVersion: async () => ({ version: '2.1.354' }),
}))

import { canonicalAgentSpec } from '../web/agent-create-spec.js'

it.each([
  ['opus', 'claude-opus-5-6'],
  ['sonnet', 'claude-sonnet-5-6'],
  ['claude-sonnet-5-5', 'claude-sonnet-5-5'],
])('jóváhagyásra a kiválasztott modell kerül (%s)', async (model, expected) => {
  const result = await canonicalAgentSpec({ spec_version: 1, name: 'gg-model-test', description: 'Modellpróba', model })
  expect(result).toMatchObject({ ok: true, spec: { model: expected } })
})
