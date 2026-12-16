import { useEffect, useRef, useState } from 'react'
import type { CollabSelectionBox, RemotePresence } from '../model/collabProvider'
import type { McdLayout } from '../model/layout'
import { pushSample, pushValue, renderDelay, sameBox, sameSelection, valueAt } from './presenceSmoothing'
import type { PresenceTrack, TimedValue } from './presenceSmoothing'

/**
 * Une seule horloge par participant pour tout ce qu'il montre : curseur,
 * objets sélectionnés, cadre de sélection. Chaque chose s'affiche avec le
 * même retard que le curseur lissé, donc le cadre d'un objet s'allume
 * quand le curseur de l'autre arrive dessus, pas avant.
 *
 * Pendant qu'un participant déplace des objets, le retard tombe à zéro :
 * les objets bougent en direct par le modèle, et le curseur doit rester
 * collé à eux.
 */
export interface ClientClock {
  cursor: PresenceTrack | undefined
  selection: TimedValue<string[]>[]
  box: TimedValue<CollabSelectionBox | null>[]
  /** Positions des objets sélectionnés à la dernière réception. */
  grabbed: string
  /** Déplacement en cours jusqu'à cet instant. */
  dragUntil: number
}

export type PresenceClock = Map<number, ClientClock>

/** Un déplacement se termine quand les objets ne bougent plus depuis ce délai. */
export const DRAG_HOLD_MS = 300

/** Retard d'affichage d'un participant, le même pour tout ce qu'il montre. */
export function clockDelay(client: ClientClock | undefined, now: number): number {
  if (client?.cursor === undefined || client.dragUntil > now) return 0
  return renderDelay(client.cursor)
}

function grabbedKey(selection: string[], layout: McdLayout): string {
  return selection.map((id) => {
    const position = layout[id]
    return position ? `${id}:${position.x},${position.y}` : id
  }).join('|')
}

/** Inscrit ce qui vient d'arriver. Modifie l'horloge en place. */
export function updateClock(clock: PresenceClock, others: RemotePresence[], layout: McdLayout, at: number): void {
  const present = new Set<number>()
  for (const other of others) {
    present.add(other.clientId)
    const client = clock.get(other.clientId) ?? { cursor: undefined, selection: [], box: [], grabbed: '', dragUntil: 0 }
    if (other.cursor !== null) client.cursor = pushSample(client.cursor, other.cursor, at)
    const previous = client.selection[client.selection.length - 1]?.value
    const grabbed = grabbedKey(other.selection, layout)
    if (other.selection.length > 0 && previous !== undefined && sameSelection(previous, other.selection) && grabbed !== client.grabbed) {
      client.dragUntil = at + DRAG_HOLD_MS
    }
    client.grabbed = grabbed
    client.selection = pushValue(client.selection, other.selection, at, sameSelection)
    client.box = pushValue(client.box, other.selectionBox ?? null, at, sameBox)
    clock.set(other.clientId, client)
  }
  for (const clientId of [...clock.keys()]) {
    if (!present.has(clientId)) clock.delete(clientId)
  }
}

/** Les participants avec la sélection à montrer à l'instant `now`. */
export function delayedSelections(clock: PresenceClock, others: RemotePresence[], now: number): RemotePresence[] {
  return others.map((other) => {
    const client = clock.get(other.clientId)
    if (client === undefined) return other
    const selection = valueAt(client.selection, now - clockDelay(client, now)) ?? other.selection
    return selection === other.selection ? other : { ...other, selection }
  })
}

/** Attente, en ms, avant qu'une sélection reçue doive s'afficher. Null : rien en attente. */
export function nextSelectionChange(clock: PresenceClock, now: number): number | null {
  let wait: number | null = null
  for (const client of clock.values()) {
    const delay = clockDelay(client, now)
    for (const item of client.selection) {
      const due = item.at + delay - now
      if (due > 0 && (wait === null || due < wait)) wait = due
    }
  }
  return wait === null ? null : Math.ceil(wait)
}

const sameShown = (a: RemotePresence[], b: RemotePresence[]) =>
  a.length === b.length && a.every((left, index) => {
    const right = b[index]!
    return left.clientId === right.clientId && sameSelection(left.selection, right.selection)
      && left.user.id === right.user.id && left.user.name === right.user.name && left.user.firstName === right.user.firstName
      && left.user.avatarBg === right.user.avatarBg && left.user.avatarFg === right.user.avatarFg
  })

/**
 * Tient l'horloge à jour et renvoie les sélections à afficher. Elles ne
 * changent qu'au moment où une sélection doit apparaître : la zone de
 * dessin ne se redessine pas à chaque image. En mouvement réduit, aucun
 * retard : tout se pose sur la dernière valeur reçue, comme le curseur.
 */
export function usePresenceClock(others: RemotePresence[], layout: McdLayout, smooth: boolean) {
  const clock = useRef<PresenceClock>(new Map())
  const [selections, setSelections] = useState(others)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      const now = performance.now()
      const next = smooth ? delayedSelections(clock.current, others, now) : others
      setSelections((current) => (sameShown(current, next) ? current : next))
      const wait = smooth ? nextSelectionChange(clock.current, now) : null
      if (wait !== null) timer = setTimeout(refresh, wait)
    }
    if (smooth) updateClock(clock.current, others, layout, performance.now())
    else clock.current.clear()
    refresh()
    return () => clearTimeout(timer)
  }, [others, layout, smooth])

  return { clock, selections }
}
