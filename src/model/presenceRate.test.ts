import { describe, expect, it } from 'vitest'
import { PRESENCE_FASTEST_MS, PRESENCE_SLOWEST_MS, presenceInterval } from './presenceRate'

describe('cadence de la présence', () => {
  it('garde la cadence d’origine jusqu’à quatre présents', () => {
    expect(presenceInterval(0)).toBe(PRESENCE_FASTEST_MS)
    expect(presenceInterval(1)).toBe(PRESENCE_FASTEST_MS)
    expect(presenceInterval(4)).toBe(PRESENCE_FASTEST_MS)
  })

  it('ralentit avec le nombre de présents', () => {
    expect(presenceInterval(6)).toBeGreaterThan(presenceInterval(5))
    expect(presenceInterval(10)).toBeGreaterThan(presenceInterval(6))
  })

  it('ne descend jamais sous cinq envois par seconde', () => {
    expect(presenceInterval(12)).toBeLessThanOrEqual(PRESENCE_SLOWEST_MS)
    expect(presenceInterval(30)).toBe(PRESENCE_SLOWEST_MS)
    expect(presenceInterval(500)).toBe(PRESENCE_SLOWEST_MS)
  })
})
