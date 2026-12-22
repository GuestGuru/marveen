import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { getSettingDefinition, validateSettingValue } from '../config-registry.js'
import { CLAUDE_MODEL_MIN_CLI, isModelUnsupportedByCli } from '../claude-cli-support.js'
import { MODEL_ALIASES, resolveModelId, resolveSelectedModelId } from '../web/agent-config.js'
import { classifyPersona, suggestForAgent } from '../web/model-suggest.js'
import { contextWindowForModel } from '../context-guard.js'
import { GG_CURRENT_OPUS_MODEL, GG_CURRENT_SONNET_MODEL } from '../gg/claude-model-line.js'

const read = (...p: string[]) => readFileSync(join(process.cwd(), ...p), 'utf8')

// GG fork (CLAUDE56SELECTION1221): a new pick and a recommendation land on the 5.6 line, saved values stay.
describe('GG fork: Claude 5.6 selection', () => {
  it('new picks land on 5.6, a saved short alias keeps its old model', () => {
    expect([resolveSelectedModelId('opus'), resolveSelectedModelId('sonnet')]).toEqual(['claude-opus-5-6', 'claude-sonnet-5-6'])
    expect([MODEL_ALIASES.opus, MODEL_ALIASES.sonnet]).toEqual(['claude-opus-5[1m]', 'claude-sonnet-5'])
  })

  it('5.6 has pinned aliases on both paths, the 5.5 ones and haiku do not move', () => {
    for (const resolve of [resolveModelId, resolveSelectedModelId]) {
      expect(['opus56', 'opus-5-6', 'sonnet56', 'sonnet-5-6'].map(resolve))
        .toEqual(['claude-opus-5-6', 'claude-opus-5-6', 'claude-sonnet-5-6', 'claude-sonnet-5-6'])
      expect(resolve('sonnet55')).toBe('claude-sonnet-5-5')
    }
    expect(resolveSelectedModelId('opus55')).toBe('claude-opus-5-5[1m]')
    expect(resolveSelectedModelId('haiku')).toBe('claude-haiku-5-5')
    for (const id of ['claude-opus-5-5', 'claude-opus-5-5[1m]', 'claude-sonnet-5-5']) expect(resolveSelectedModelId(id)).toBe(id)
  })

  it('the advisor names the model it recommends', () => {
    const r = classifyPersona('általános asszisztens')
    expect(r.suggestedModel).toBe('claude-sonnet-5-6')
    expect(r.reason).toContain('Sonnet 5.6 ajánlott')
    expect(suggestForAgent('a', 'claude-sonnet-5-5', 'általános').changeAdvised).toBe(true)
    // 4 USD (Opus 5.6) vs 2 USD (Sonnet 5.6), not the older 'claude-opus-5' / 'claude-sonnet-5' prefix rows
    expect(suggestForAgent('a', 'claude-opus-5-6', 'általános').reason).toContain('$4/M → $2/M input token (50% olcsóbb)')
  })

  it('settings accept Sonnet 5.6 and still accept 5.5', () => {
    for (const key of ['DEFAULT_AGENT_MODEL', 'MARVEEN_WORKER_MODEL_FAST']) {
      const def = getSettingDefinition(key)!
      for (const id of ['claude-sonnet-5-6', 'claude-sonnet-5-5']) expect(validateSettingValue(def, id)).toEqual({ ok: true, value: id })
    }
  })

  it('Sonnet 5.6 carries the measured CLI minimum and a decided 1M window', () => {
    expect(CLAUDE_MODEL_MIN_CLI['claude-sonnet-5-6'].minCli).toBe('2.1.354')
    expect(isModelUnsupportedByCli('claude-sonnet-5-6', '2.1.353')).toBe(true)
    expect(contextWindowForModel('claude-sonnet-5-6')).toEqual({ limit: 1_000_000, known: true })
  })

  it('both selects and the API list offer the recommended models; only 5.6 is labelled newest', () => {
    const html = read('web', 'index.html')
    const api = read('src', 'web', 'routes', 'agents.ts')
    for (const id of [GG_CURRENT_OPUS_MODEL, GG_CURRENT_SONNET_MODEL]) {
      expect(html.split(`<option value="${id}"`).length - 1, id).toBe(2)
      expect(api, id).toContain(`{ id: '${id}'`)
    }
    for (const src of [html, api, read('web', 'lang', 'hu.js')]) expect(src).not.toMatch(/(Opus|Sonnet) 5\.5 \([^)]*legújabb/)
    expect(read('web', 'lang', 'en.js')).not.toMatch(/(Opus|Sonnet) 5\.5 \([^)]*newest/)
    for (const lang of ['hu', 'en']) expect(read('web', 'lang', `${lang}.js`)).toContain("'agents.model.sonnet56'")
  })

  it('the usage view prices 5.6 at its own rate', () => {
    const app = read('web', 'app.js')
    const from = app.indexOf('const TU_SONNET5_INTRO_END')
    const fn = app.indexOf('function tuPriceForModel(model)', from)
    const src = app.slice(from, app.indexOf('\n}\n', fn) + 3)
    const price = runInNewContext(`${src}\ntuPriceForModel`, { Date }) as (m: string) => unknown
    expect(price('claude-opus-5-6')).toEqual({ in: 4, out: 20, cw: 5, cr: 0.2 })
    expect(price('claude-sonnet-5-6')).toEqual({ in: 2, out: 10, cw: 2.5, cr: 0.1 })
  })
})
