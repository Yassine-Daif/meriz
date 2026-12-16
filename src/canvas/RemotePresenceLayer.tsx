import { useEffect, useMemo, useState } from 'react'
import type { RefObject } from 'react'
import type { RemotePresence } from '../model/collabProvider'
import { RemoteCursors } from './RemoteCursors'
import { RemoteDraftLinks } from './RemoteDraftLinks'
import { RemoteSelectionBoxes } from './RemoteSelections'
import { boxAt, sampleAt, settled, valueSettled } from './presenceSmoothing'
import { clockDelay } from './presenceClock'
import type { PresenceClock } from './presenceClock'

/**
 * Curseurs, cadres de sélection et liaisons en cours des autres, avec un
 * mouvement continu.
 *
 * Les positions reçues sont inscrites dans l'horloge de présence
 * (`presenceClock`) : chaque curseur et chaque cadre glisse entre deux
 * positions au lieu de sauter, avec le même retard que la sélection des
 * objets. Seul ce calque se redessine à chaque image, et seulement tant
 * que quelqu'un n'a pas rejoint sa dernière position. La zone de dessin
 * et l'éditeur ne bougent pas.
 *
 * En mouvement réduit, aucun glissement : tout se pose directement sur la
 * dernière position reçue.
 */
export function RemotePresenceLayer({ others, clock, smooth, teacherTag }: {
  others: RemotePresence[]
  /** Horloge tenue par la zone de dessin (`usePresenceClock`). */
  clock: RefObject<PresenceClock>
  smooth: boolean
  teacherTag?: boolean
}) {
  const [now, setNow] = useState(() => performance.now())

  useEffect(() => {
    if (!smooth) return
    // Une image après l'autre, jusqu'à ce que tout le monde soit arrivé.
    let frame = 0
    const step = () => {
      const time = performance.now()
      setNow(time)
      const moving = [...clock.current.values()].some((client) => {
        const delay = clockDelay(client, time)
        return (client.cursor !== undefined && !settled(client.cursor, time, delay)) || !valueSettled(client.box, time, delay)
      })
      if (moving) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [others, smooth, clock])

  const shown = useMemo(() => {
    if (!smooth) return others
    return others.map((other) => {
      const client = clock.current.get(other.clientId)
      if (client === undefined) return other
      const time = now - clockDelay(client, now)
      const cursor = other.cursor === null || client.cursor === undefined ? other.cursor : sampleAt(client.cursor.samples, time)
      return { ...other, cursor, selectionBox: boxAt(client.box, time) }
    })
  }, [others, now, smooth, clock])

  if (others.length === 0) return null
  return (
    <>
      <RemoteSelectionBoxes others={shown} />
      <RemoteDraftLinks others={shown} />
      <RemoteCursors others={shown} teacherTag={teacherTag} />
    </>
  )
}
