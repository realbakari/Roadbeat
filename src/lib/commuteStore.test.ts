import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setCommutePromptHidden } from './commuteStore'

let items: Record<string, string>

beforeEach(() => {
  items = {}
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => items[k] ?? null,
    setItem: (k: string, v: string) => {
      items[k] = v
    },
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('setCommutePromptHidden', () => {
  it('keeps the hidden prompt in this browser, and clears it when shown again', () => {
    setCommutePromptHidden(true)
    expect(items['roadbeat-commute-prompt-hidden']).toBe('[true]')
    setCommutePromptHidden(false)
    expect(items['roadbeat-commute-prompt-hidden']).toBe('[]')
  })
})
