import type { CollabCursor, CollabSelectionBox } from '../model/collabProvider'

/**
 * Lissage des curseurs distants, à la manière des jeux en réseau.
 *
 * Les positions arrivent quelques fois par seconde. Les poser telles
 * quelles ferait sauter le curseur d'un point à l'autre. On affiche donc
 * chaque curseur un court instant en retard, en glissant entre les deux
 * positions reçues qui encadrent ce moment. L'œil voit un mouvement
 * continu, et personne ne remarque le retard : on ne voit jamais la
 * souris de l'autre, seulement son curseur.
 *
 * Pas d'extrapolation : au-delà de la dernière position connue, le
 * curseur s'arrête dessus. Il ne dépasse jamais l'endroit réel.
 */

export interface PresenceSample extends CollabCursor {
  /** Heure d'arrivée, en ms (`performance.now()`). */
  at: number
}

export interface PresenceTrack {
  samples: PresenceSample[]
  /** Écart moyen observé entre deux positions, en ms. */
  interval: number
}

/** Au-delà de cette distance (repère du modèle), on saute au lieu de glisser. */
export const SNAP_DISTANCE = 800

/** Retard d'affichage, borné : assez pour avoir une position d'avance, pas plus. */
export const MIN_DELAY_MS = 50
export const MAX_DELAY_MS = 250

const DEFAULT_INTERVAL_MS = 66
const KEPT_SAMPLES = 3
/**
 * Au-delà, ce n'est plus la cadence d'envoi mais une pause : un curseur
 * immobile ne publie rien. La cadence la plus lente est de 200 ms.
 */
const PAUSE_MS = 500

/** Ajoute une position reçue. Une position identique ne change rien. */
export function pushSample(track: PresenceTrack | undefined, point: CollabCursor, at: number): PresenceTrack {
  if (track === undefined || track.samples.length === 0) {
    return { samples: [{ ...point, at }], interval: DEFAULT_INTERVAL_MS }
  }
  const last = track.samples[track.samples.length - 1]!
  if (last.x === point.x && last.y === point.y) {
    return track
  }
  if (Math.hypot(point.x - last.x, point.y - last.y) > SNAP_DISTANCE) {
    // Changement de vue, retour après une absence : glisser à travers
    // tout le schéma serait plus faux qu'un saut.
    return { samples: [{ ...point, at }], interval: track.interval }
  }
  const gap = at - last.at
  if (gap > PAUSE_MS) {
    /*
     * Reprise après une pause : la dernière position date. Glisser
     * depuis elle sur toute la pause donnerait un saut presque entier.
     * On la recopie juste avant, pour glisser sur un seul intervalle.
     */
    const restart = { x: last.x, y: last.y, at: at - track.interval }
    return { samples: [restart, { ...point, at }], interval: track.interval }
  }
  const interval = Math.min(1000, Math.max(16, track.interval * 0.7 + gap * 0.3))
  return { samples: [...track.samples.slice(-(KEPT_SAMPLES - 1)), { ...point, at }], interval }
}

/** Retard d'affichage d'un pair : un intervalle et demi, borné. */
export function renderDelay(track: PresenceTrack): number {
  return Math.min(MAX_DELAY_MS, Math.max(MIN_DELAY_MS, track.interval * 1.5))
}

/** Position affichée à l'instant `time` (déjà retardé). */
export function sampleAt(samples: PresenceSample[], time: number): CollabCursor {
  const first = samples[0]
  if (first === undefined) {
    throw new Error('sampleAt: aucune position')
  }
  if (time <= first.at) {
    return { x: first.x, y: first.y }
  }
  for (let index = 0; index < samples.length - 1; index += 1) {
    const from = samples[index]!
    const to = samples[index + 1]!
    if (time < to.at) {
      const ratio = (time - from.at) / (to.at - from.at)
      return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio }
    }
  }
  const last = samples[samples.length - 1]!
  return { x: last.x, y: last.y }
}

/** Le curseur affiché a rejoint la dernière position connue. */
export function settled(track: PresenceTrack, now: number, delay: number): boolean {
  const last = track.samples[track.samples.length - 1]
  return last === undefined || now - delay >= last.at
}

/*
 * La sélection et le cadre de sélection suivent la même horloge que le
 * curseur. Sans cela, le cadre s'allume à la réception, et le curseur
 * arrive sur l'objet un temps de retard plus tard.
 */

/** Valeur reçue à un instant donné (sélection, cadre de sélection). */
export interface TimedValue<T> {
  value: T
  at: number
}

/** Ajoute une valeur reçue. Une valeur égale à la dernière ne change rien. */
export function pushValue<T>(queue: TimedValue<T>[], value: T, at: number, same: (a: T, b: T) => boolean): TimedValue<T>[] {
  const last = queue[queue.length - 1]
  if (last !== undefined && same(last.value, value)) return queue
  return [...queue.slice(-(KEPT_SAMPLES - 1)), { value, at }]
}

/** Valeur affichée à l'instant `time` (déjà retardé) : la dernière arrivée avant. */
export function valueAt<T>(queue: TimedValue<T>[], time: number): T | undefined {
  let shown = queue[0]
  for (const item of queue) {
    if (item.at <= time) shown = item
  }
  return shown?.value
}

/** Cadre de sélection affiché : il glisse entre deux cadres reçus, comme le curseur. */
export function boxAt(queue: TimedValue<CollabSelectionBox | null>[], time: number): CollabSelectionBox | null {
  for (let index = 0; index < queue.length - 1; index += 1) {
    const from = queue[index]!
    const to = queue[index + 1]!
    if (time >= from.at && time < to.at) {
      if (from.value === null || to.value === null) return from.value
      const ratio = (time - from.at) / (to.at - from.at)
      const mix = (a: number, b: number) => a + (b - a) * ratio
      return { x: mix(from.value.x, to.value.x), y: mix(from.value.y, to.value.y), width: mix(from.value.width, to.value.width), height: mix(from.value.height, to.value.height) }
    }
  }
  return valueAt(queue, time) ?? null
}

/** La dernière valeur reçue est affichée. */
export function valueSettled<T>(queue: TimedValue<T>[], now: number, delay: number): boolean {
  const last = queue[queue.length - 1]
  return last === undefined || now - delay >= last.at
}

export const sameSelection = (a: string[], b: string[]) => a.length === b.length && a.every((id, index) => id === b[index])

export const sameBox = (a: CollabSelectionBox | null, b: CollabSelectionBox | null) =>
  a === b || (a !== null && b !== null && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height)
