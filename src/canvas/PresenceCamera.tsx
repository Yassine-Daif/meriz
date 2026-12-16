import { useEffect, useRef } from 'react'
import { useReactFlow, useStore } from '@xyflow/react'
import { useMotion } from '../lib/useMotion'
import type { RemotePresence } from '../model/collabProvider'
import { outsideDeadZone } from './deadZone'
import type { PresenceFocus } from './deadZone'

/**
 * Déplace la vue du MCD vers le curseur d'un autre. Rien n'est dessiné.
 * Le suivi s'arrête dès que je déplace la vue moi-même.
 */
export function PresenceCamera({ focus, others, onEnd }: { focus: PresenceFocus | null; others: RemotePresence[]; onEnd: () => void }) {
  const { setCenter, getViewport } = useReactFlow()
  const width = useStore((store) => store.width)
  const height = useStore((store) => store.height)
  const domNode = useStore((store) => store.domNode)
  const { enabled: motion } = useMotion()
  const target = focus === null ? undefined : others.find((other) => other.user.id === focus.userId && other.cursor !== null)?.cursor ?? undefined
  const done = useRef<number | null>(null)
  const end = useRef(onEnd)
  useEffect(() => { end.current = onEnd }, [onEnd])

  const x = target?.x
  const y = target?.y
  useEffect(() => {
    if (focus === null) return
    // Plus de curseur à rejoindre : la demande tombe, sans saut plus tard.
    if (focus.mode === 'go' && (x === undefined || y === undefined)) { end.current(); return }
    // Zone pas encore mesurée (vue tout juste rouverte) : on attend.
    if (x === undefined || y === undefined || width === 0 || height === 0) return
    const viewport = getViewport()
    if (focus.mode === 'go') {
      if (done.current === focus.nonce) return
      done.current = focus.nonce
      void setCenter(x, y, { zoom: viewport.zoom, duration: motion ? 300 : 0 })
      end.current()
      return
    }
    if (outsideDeadZone({ x, y }, viewport, width, height)) {
      void setCenter(x, y, { zoom: viewport.zoom, duration: motion ? 200 : 0 })
    }
  }, [focus, x, y, width, height, motion, getViewport, setCenter])

  // Ma molette ou mon clic sur la zone : je reprends la main.
  const following = focus?.mode === 'follow'
  useEffect(() => {
    if (!following || domNode === null) return
    const stop = () => end.current()
    domNode.addEventListener('wheel', stop, { passive: true })
    domNode.addEventListener('pointerdown', stop)
    return () => {
      domNode.removeEventListener('wheel', stop)
      domNode.removeEventListener('pointerdown', stop)
    }
  }, [following, domNode])

  return null
}
