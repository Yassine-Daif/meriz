import { describe, expect, it } from 'vitest'
import type { RemotePresence } from '../model/collabProvider'
import { DRAG_HOLD_MS, clockDelay, delayedSelections, nextSelectionChange, updateClock } from './presenceClock'
import type { PresenceClock } from './presenceClock'
import { boxAt, valueAt, pushValue, sameSelection } from './presenceSmoothing'

const user: RemotePresence['user'] = { id: 7, name: 'Daif', firstName: 'Yassine', role: 'student', avatarBg: '#ddd', avatarFg: '#222' }

function peer(cursor: { x: number; y: number } | null, selection: string[], selectionBox: RemotePresence['selectionBox'] = null): RemotePresence {
  return { clientId: 1, user, cursor, selection, selectionBox, draft: null, ink: null }
}

/** Un participant qui bouge à 66 ms d'intervalle, puis sélectionne `e1`. */
function moving(clock: PresenceClock) {
  updateClock(clock, [peer({ x: 0, y: 0 }, [])], {}, 0)
  updateClock(clock, [peer({ x: 10, y: 0 }, [])], {}, 66)
  updateClock(clock, [peer({ x: 20, y: 0 }, [])], {}, 132)
  updateClock(clock, [peer({ x: 30, y: 0 }, ['e1'])], {}, 198)
}

describe('horloge de présence', () => {
  it('montre la sélection en même temps que le curseur, pas à la réception', () => {
    const clock: PresenceClock = new Map()
    moving(clock)
    const others = [peer({ x: 30, y: 0 }, ['e1'])]
    const delay = clockDelay(clock.get(1), 198)
    expect(delay).toBeGreaterThan(0)
    expect(delayedSelections(clock, others, 198)[0]!.selection).toEqual([])
    expect(delayedSelections(clock, others, 198 + delay)[0]!.selection).toEqual(['e1'])
  })

  it('annonce quand la prochaine sélection doit apparaître', () => {
    const clock: PresenceClock = new Map()
    moving(clock)
    const delay = clockDelay(clock.get(1), 198)
    expect(nextSelectionChange(clock, 198)).toBe(Math.ceil(delay))
    expect(nextSelectionChange(clock, 198 + delay)).toBeNull()
  })

  it('sans curseur, la sélection se montre tout de suite', () => {
    const clock: PresenceClock = new Map()
    updateClock(clock, [peer(null, ['e1'])], {}, 0)
    expect(clockDelay(clock.get(1), 0)).toBe(0)
    expect(delayedSelections(clock, [peer(null, ['e1'])], 0)[0]!.selection).toEqual(['e1'])
  })

  it('pendant un déplacement, plus de retard : le curseur reste collé aux objets', () => {
    const clock: PresenceClock = new Map()
    moving(clock)
    updateClock(clock, [peer({ x: 40, y: 0 }, ['e1'])], { e1: { x: 0, y: 0 } }, 264)
    updateClock(clock, [peer({ x: 50, y: 0 }, ['e1'])], { e1: { x: 10, y: 0 } }, 330)
    expect(clockDelay(clock.get(1), 340)).toBe(0)
    expect(clockDelay(clock.get(1), 330 + DRAG_HOLD_MS + 1)).toBeGreaterThan(0)
  })

  it('oublie un participant parti', () => {
    const clock: PresenceClock = new Map()
    moving(clock)
    updateClock(clock, [], {}, 300)
    expect(clock.size).toBe(0)
  })
})

describe('valeurs datées', () => {
  it('garde la dernière valeur arrivée avant l’instant affiché', () => {
    let queue = pushValue<string[]>([], [], 0, sameSelection)
    queue = pushValue(queue, ['a'], 100, sameSelection)
    expect(valueAt(queue, 50)).toEqual([])
    expect(valueAt(queue, 100)).toEqual(['a'])
    expect(pushValue(queue, ['a'], 200, sameSelection)).toBe(queue)
  })

  it('fait glisser le cadre de sélection entre deux cadres reçus', () => {
    let queue = pushValue<{ x: number; y: number; width: number; height: number } | null>([], { x: 0, y: 0, width: 10, height: 10 }, 0, () => false)
    queue = pushValue(queue, { x: 0, y: 0, width: 30, height: 50 }, 100, () => false)
    expect(boxAt(queue, 50)).toEqual({ x: 0, y: 0, width: 20, height: 30 })
    expect(boxAt(queue, 150)).toEqual({ x: 0, y: 0, width: 30, height: 50 })
    queue = pushValue(queue, null, 200, () => false)
    expect(boxAt(queue, 210)).toBeNull()
  })
})
