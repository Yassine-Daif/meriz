import { describe, expect, it } from 'vitest'
import { MAX_DELAY_MS, MIN_DELAY_MS, SNAP_DISTANCE, pushSample, renderDelay, sampleAt, settled } from './presenceSmoothing'

describe('lissage des curseurs distants', () => {
  it('glisse à mi-chemin entre deux positions', () => {
    const track = pushSample(pushSample(undefined, { x: 0, y: 0 }, 1000), { x: 100, y: 50 }, 1100)
    expect(sampleAt(track.samples, 1050)).toEqual({ x: 50, y: 25 })
  })

  it('reste sur la première position avant elle, et sur la dernière après', () => {
    const track = pushSample(pushSample(undefined, { x: 0, y: 0 }, 1000), { x: 100, y: 0 }, 1100)
    expect(sampleAt(track.samples, 900)).toEqual({ x: 0, y: 0 })
    // Pas d'extrapolation : jamais au-delà de l'endroit réel.
    expect(sampleAt(track.samples, 5000)).toEqual({ x: 100, y: 0 })
  })

  it('saute au lieu de glisser à travers tout le schéma', () => {
    const track = pushSample(pushSample(undefined, { x: 0, y: 0 }, 1000), { x: SNAP_DISTANCE + 10, y: 0 }, 1066)
    expect(track.samples).toHaveLength(1)
    expect(sampleAt(track.samples, 1000)).toEqual({ x: SNAP_DISTANCE + 10, y: 0 })
  })

  it('reprend après une pause en glissant sur un seul intervalle', () => {
    const before = pushSample(pushSample(undefined, { x: 0, y: 0 }, 1000), { x: 10, y: 0 }, 1066)
    const after = pushSample(before, { x: 110, y: 0 }, 5000)
    const start = after.samples[0]!
    expect(start).toMatchObject({ x: 10, y: 0 })
    expect(5000 - start.at).toBeCloseTo(before.interval, 5)
    const middle = sampleAt(after.samples, 5000 - before.interval / 2)
    expect(middle.x).toBeCloseTo(60, 5)
  })

  it('ignore une position identique', () => {
    const track = pushSample(undefined, { x: 5, y: 5 }, 1000)
    expect(pushSample(track, { x: 5, y: 5 }, 1066)).toBe(track)
  })

  it('suit la cadence observée pour régler son retard', () => {
    let fast = pushSample(undefined, { x: 0, y: 0 }, 0)
    let slow = pushSample(undefined, { x: 0, y: 0 }, 0)
    for (let index = 1; index <= 10; index += 1) {
      fast = pushSample(fast, { x: index, y: 0 }, index * 66)
      slow = pushSample(slow, { x: index, y: 0 }, index * 200)
    }
    expect(renderDelay(fast)).toBeGreaterThanOrEqual(MIN_DELAY_MS)
    expect(renderDelay(slow)).toBeGreaterThan(renderDelay(fast))
    expect(renderDelay(slow)).toBeLessThanOrEqual(MAX_DELAY_MS)
  })

  it('sait quand le curseur affiché a rejoint la dernière position', () => {
    const track = pushSample(pushSample(undefined, { x: 0, y: 0 }, 1000), { x: 10, y: 0 }, 1066)
    expect(settled(track, 1100, 100)).toBe(false)
    expect(settled(track, 1166, 100)).toBe(true)
    // Sans retard (mouvement réduit), on est toujours à jour.
    expect(settled(track, 1066, 0)).toBe(true)
  })
})
