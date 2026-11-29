import { useEffect, useMemo, useRef, useState } from 'react'
import { useMotion } from '../lib/useMotion'
import type { RemotePresence } from '../model/collabProvider'
import { RemoteCursors } from './RemoteCursors'
import { RemoteDraftLinks } from './RemoteDraftLinks'
import { pushSample, renderDelay, sampleAt, settled } from './presenceSmoothing'
import type { PresenceTrack } from './presenceSmoothing'

/**
 * Curseurs et liaisons en cours des autres, avec un mouvement continu.
 *
 * Les positions reçues passent par `presenceSmoothing` : chaque curseur
 * glisse entre deux positions au lieu de sauter. Seul ce calque se
 * redessine à chaque image, et seulement tant qu'un curseur n'a pas
 * rejoint sa dernière position. La zone de dessin et l'éditeur ne
 * bougent pas.
 *
 * En mouvement réduit, aucun glissement : chaque curseur se pose
 * directement sur la dernière position reçue.
 */
export function RemotePresenceLayer({ others, teacherTag }: { others: RemotePresence[]; teacherTag?: boolean }) {
  const { enabled: smooth } = useMotion()
  const tracks = useRef(new Map<number, PresenceTrack>())
  const [now, setNow] = useState(() => performance.now())

  useEffect(() => {
    if (!smooth) return
    const at = performance.now()
    const present = new Set<number>()
    for (const other of others) {
      if (other.cursor === null) continue
      present.add(other.clientId)
      tracks.current.set(other.clientId, pushSample(tracks.current.get(other.clientId), other.cursor, at))
    }
    for (const clientId of tracks.current.keys()) {
      if (!present.has(clientId)) tracks.current.delete(clientId)
    }

    // Une image après l'autre, jusqu'à ce que tout le monde soit arrivé.
    let frame = 0
    const step = () => {
      const time = performance.now()
      setNow(time)
      const moving = [...tracks.current.values()].some((track) => !settled(track, time, renderDelay(track)))
      if (moving) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [others, smooth])

  const shown = useMemo(() => {
    if (!smooth) return others
    return others.map((other) => {
      const track = tracks.current.get(other.clientId)
      if (other.cursor === null || track === undefined) return other
      return { ...other, cursor: sampleAt(track.samples, now - renderDelay(track)) }
    })
  }, [others, now, smooth])

  if (others.length === 0) return null
  return (
    <>
      <RemoteDraftLinks others={shown} />
      <RemoteCursors others={shown} teacherTag={teacherTag} />
    </>
  )
}
