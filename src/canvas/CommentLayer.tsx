import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useReactFlow, useStore } from '@xyflow/react'
import { pinLabel } from '../lib/commentsApi'
import type { CommentAnchor, CommentPosition } from '../lib/commentsApi'
import { useMotion } from '../lib/useMotion'
import type { CollabUser } from '../model/collabProvider'
import type { McdLayout } from '../model/layout'
import type { CommentsThread } from '../components/useComments'
import { CommentBubble } from './CommentBubble'
import { CommentComposer } from './CommentComposer'
import { CommentPins } from './CommentPins'
import type { CommentPin } from './CommentPins'
import { CommentPreview } from './CommentPreview'
import { BUBBLE_WIDTH, COMPOSER_WIDTH, PREVIEW_WIDTH, pinPosition, placeCard } from './commentPlacement'

/** Bulle en cours d'écriture : là où l'on a cliqué, et l'objet touché. */
export interface CommentDraftSpot {
  position: CommentPosition
  anchor: CommentAnchor | null
}

interface CommentLayerProps {
  thread: CommentsThread
  me: CollabUser
  layout: McdLayout
  /** Un geste d'outil est en cours : les pastilles laissent passer. */
  muted: boolean
  openId: string | null
  onOpen: (commentId: string | null) => void
  draft: CommentDraftSpot | null
  onDraftDone: () => void
  /** Bulle à montrer depuis le panneau : la vue la recentre et l'ouvre. */
  revealed: { id: string; nonce: number } | null
  onDirtyChange: (dirty: boolean) => void
}

/** Attente avant de fermer l'aperçu : le temps d'y glisser la souris. */
const PREVIEW_CLOSE_MS = 150
/** Hauteur supposée d'une carte avant sa première mesure. */
const FIRST_HEIGHT = { preview: 120, bubble: 320, composer: 190 }

/**
 * Les bulles de commentaires sur le schéma, à la manière d'un outil de
 * maquette : pastille, aperçu au survol ou au focus, discussion complète
 * au clic, saisie sur place en mode bulle.
 *
 * Les pastilles vivent dans le repère du modèle. Les cartes vivent en
 * pixels de la zone, collées à leur pastille et rabattues dans la zone.
 */
export function CommentLayer({ thread, me, layout, muted, openId, onOpen, draft, onDraftDone, revealed, onDirtyChange }: CommentLayerProps) {
  const tooltipId = useId()
  const { setCenter, getZoom } = useReactFlow()
  const { enabled: motion } = useMotion()
  const [tx, ty, zoom] = useStore((state) => state.transform)
  const pane = { width: useStore((state) => state.width), height: useStore((state) => state.height) }
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [bubbleHeight, setBubbleHeight] = useState(FIRST_HEIGHT.bubble)
  const [focus, setFocus] = useState<{ id: string; nonce: number } | null>(null)
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dirtyParts = useRef({ bubble: false, composer: false })

  const comments = useMemo(() => thread.comments ?? [], [thread.comments])
  const roots = useMemo(() => comments.filter((comment) => !comment.parentId), [comments])
  const repliesOf = useCallback((id: string) => comments.filter((comment) => comment.parentId === id), [comments])

  const pins = useMemo<CommentPin[]>(() => roots.flatMap((comment, index) => {
    const position = pinPosition(comment, layout)
    if (position === null) return []
    const replies = comments.filter((reply) => reply.parentId === comment.id).length
    return [{ id: comment.id, index, position, label: pinLabel(comment, index, replies), resolved: comment.resolved, author: comment.author, replies }]
  }), [roots, comments, layout])

  /** Coin de la pastille en pixels de la zone, et son centre à l'écran. */
  const onScreen = (point: CommentPosition) => ({ x: point.x * zoom + tx + 16, y: point.y * zoom + ty - 16 })

  const holdPreview = (id: string | null) => {
    if (closing.current !== null) clearTimeout(closing.current)
    closing.current = null
    if (id !== null) setPreviewId(id)
    else closing.current = setTimeout(() => setPreviewId(null), PREVIEW_CLOSE_MS)
  }
  useEffect(() => () => { if (closing.current !== null) clearTimeout(closing.current) }, [])

  // Échap ferme l'aperçu sans déplacer le focus (WCAG 1.4.13).
  useEffect(() => {
    if (previewId === null) return
    const dismiss = (event: KeyboardEvent) => { if (event.key === 'Escape') setPreviewId(null) }
    window.addEventListener('keydown', dismiss)
    return () => window.removeEventListener('keydown', dismiss)
  }, [previewId])

  // Depuis le panneau : on recentre sur la bulle, puis on l'ouvre.
  const pinsRef = useRef(pins)
  useEffect(() => { pinsRef.current = pins }, [pins])
  useEffect(() => {
    if (revealed === null) return
    const pin = pinsRef.current.find((candidate) => candidate.id === revealed.id)
    if (pin === undefined) return
    void setCenter(pin.position.x, pin.position.y, { zoom: getZoom(), duration: motion ? 300 : 0 })
    onOpen(pin.id)
  }, [revealed, setCenter, getZoom, motion, onOpen])

  const reportDirty = useCallback((part: 'bubble' | 'composer', dirty: boolean) => {
    dirtyParts.current[part] = dirty
    onDirtyChange(dirtyParts.current.bubble || dirtyParts.current.composer)
  }, [onDirtyChange])
  const bubbleDirty = useCallback((dirty: boolean) => reportDirty('bubble', dirty), [reportDirty])
  const composerDirty = useCallback((dirty: boolean) => reportDirty('composer', dirty), [reportDirty])

  const closeBubble = useCallback(() => {
    const id = openId
    onOpen(null)
    if (id !== null) setFocus({ id, nonce: Date.now() })
  }, [openId, onOpen])

  // Un clic ailleurs sur la zone ferme la bulle, sauf réponse en cours.
  const domNode = useStore((state) => state.domNode)
  useEffect(() => {
    if (openId === null || domNode === null) return
    const outside = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element) || target.closest('[data-comment-bubble], [data-comment-pin]')) return
      if (!dirtyParts.current.bubble) onOpen(null)
    }
    domNode.addEventListener('pointerdown', outside)
    return () => domNode.removeEventListener('pointerdown', outside)
  }, [openId, domNode, onOpen])

  const openPin = pins.find((pin) => pin.id === openId)
  const openRoot = roots.find((comment) => comment.id === openId)
  const previewPin = previewId === openId ? undefined : pins.find((pin) => pin.id === previewId)
  const previewRoot = previewPin && roots.find((comment) => comment.id === previewPin.id)

  return (
    <>
      <CommentPins
        pins={pins}
        onOpen={(id) => { setPreviewId(null); onOpen(id === openId ? null : id) }}
        onPreview={holdPreview}
        openId={openId}
        preview={previewPin ? { id: previewPin.id, tooltipId } : null}
        focus={focus}
        muted={muted}
      />
      {previewPin && previewRoot && (
        <CommentPreview
          id={tooltipId}
          comment={previewRoot}
          replies={previewPin.replies}
          at={placeCard(onScreen(previewPin.position), { width: PREVIEW_WIDTH, height: FIRST_HEIGHT.preview }, pane)}
          onHold={(holding) => holdPreview(holding ? previewPin.id : null)}
        />
      )}
      {openPin && openRoot && (
        <CommentBubble
          key={openRoot.id}
          root={openRoot}
          replies={repliesOf(openRoot.id)}
          index={openPin.index}
          me={me}
          thread={thread}
          at={placeCard(onScreen(openPin.position), { width: BUBBLE_WIDTH, height: bubbleHeight }, pane)}
          onClose={closeBubble}
          onDirtyChange={bubbleDirty}
          onMeasure={setBubbleHeight}
        />
      )}
      {draft && (
        <div
          aria-hidden="true"
          style={{ left: draft.position.x * zoom + tx, top: draft.position.y * zoom + ty - 32 }}
          className="pointer-events-none absolute z-[1001] h-8 w-8 rounded-full rounded-bl-none border-2 border-dashed border-accent bg-accent-soft"
        />
      )}
      {draft && (
        <CommentComposer
          at={placeCard(onScreen(draft.position), { width: COMPOSER_WIDTH, height: FIRST_HEIGHT.composer }, pane)}
          onDirtyChange={composerDirty}
          onCancel={onDraftDone}
          onSubmit={async (body) => {
            const result = await thread.create({ body, position: draft.position, anchor: draft.anchor })
            if (result.error !== null) return result.error.message
            onDraftDone()
            if (result.id !== null) onOpen(result.id)
            return null
          }}
        />
      )}
    </>
  )
}
