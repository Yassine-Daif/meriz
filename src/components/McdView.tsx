import { Icon } from './ui/Icon'
import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { Dispatch, KeyboardEvent, PointerEvent, ReactNode, SetStateAction } from 'react'
import type { McdAction, McdEditorState } from '../model/mcdReducer'
import type { RemotePresence, CollabSelectionBox } from '../model/collabProvider'
import type { ValidationProblem } from '../model/validate'
import { McdCanvas } from '../canvas/McdCanvas'
import { CommentLayer } from '../canvas/CommentLayer'
import type { CommentDraftSpot } from '../canvas/CommentLayer'
import { anchorAt, movedPins } from '../canvas/commentPlacement'
import type { PresenceFocus } from '../canvas/deadZone'
import type { CanvasSelection } from '../canvas/selection'
import { McdToolbar } from './McdToolbar'
import { Inspector } from './Inspector'
import { CommentsPanel } from './CommentsPanel'
import { ProblemsPanel } from './ProblemsPanel'
import { useComments } from './useComments'
import type { CommentsAccess } from './useComments'
import type { CommentPosition } from '../lib/commentsApi'
import { displayName } from '../lib/authApi'
import { isEditableTarget } from '../lib/keyboard'
import { LiveAnnouncement } from './ui/LiveAnnouncement'
import { useAnnotationInk } from './useAnnotationInk'
import { AnnotationControls } from './AnnotationControls'
import { Button } from './ui/Button'
import { Notice } from './ui/Notice'
import type { CollabInk } from '../model/collabProvider'
import type { InkPoint } from '../model/inkTrace'

const PANEL_MIN = 240
const PANEL_MAX = 640
const PANEL_STEP = 16

function clampWidth(width: number): number {
  return Math.min(PANEL_MAX, Math.max(PANEL_MIN, width))
}

interface McdViewProps {
  canGenerate?: boolean
  state: McdEditorState
  dispatch: Dispatch<McdAction>
  selection: CanvasSelection
  onSelectionChange: Dispatch<SetStateAction<CanvasSelection>>
  problems: ValidationProblem[]
  onSelectElement: (elementId: string) => void
  onGenerate: () => void
  /**
   * La vue reste montée quand elle est inactive (le zoom et la
   * position du canvas survivent), simplement masquée.
   */
  isActive: boolean
  /** Curseurs des autres participants, en co-édition. */
  others?: RemotePresence[]
  /** Ma position de pointeur, pour que les autres me voient. */
  onPointerFlow?: (position: { x: number; y: number } | null) => void
  onSelectionBox?: (box: CollabSelectionBox | null) => void
  /** La liaison que je tire, pour que les autres la voient. */
  onDraftLink?: (from: { x: number; y: number } | null) => void
  /** Faux entre pairs d'un groupe : aucune étiquette prof sur les curseurs. */
  teacherTag?: boolean
  presenceFocus?: PresenceFocus | null
  onPresenceFocusEnd?: () => void
  /** Bande de co-édition, posée sous la barre d'outils. */
  banner?: ReactNode
  /** Consultation seule : le modèle se parcourt, il ne se modifie pas. */
  readOnly?: boolean
  /**
   * Commentaires du travail. Absent : aucun fil, aucune bulle. Il ne
   * dépend surtout pas de readOnly : commenter, c'est corriger.
   */
  comments?: CommentsAccess
  onPendingAnnotationsChange?: (pending: boolean) => void
  commentsVersion?: number
  onCommentsChanged?: () => void
  /** Crayon rouge : offert au prof en correction à deux, sinon absent. */
  onInkStroke?: (ink: CollabInk | null) => void
}

/**
 * Vue MCD : sous-barre d'outils, canvas, et un panneau latéral
 * redimensionnable qui empile l'inspecteur et la validation.
 */
export function McdView({
  canGenerate = true,
  state,
  dispatch,
  selection,
  onSelectionChange,
  problems,
  onSelectElement,
  onGenerate,
  isActive,
  others,
  onPointerFlow,
  onSelectionBox,
  onDraftLink,
  teacherTag,
  presenceFocus,
  onPresenceFocusEnd,
  banner,
  readOnly = false,
  comments,
  commentsVersion,
  onPendingAnnotationsChange,
  onCommentsChanged,
  onInkStroke,
}: McdViewProps) {
  useLanguage()
  const panelId = useId()
  const panelButtonId = useId()
  const [panelOpen, setPanelOpen] = useState(false)
  const [panelWidth, setPanelWidth] = useState(300)
  const [commentDraft, setCommentDraft] = useState(false)
  const [threadOpen, setThreadOpen] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [draftSpot, setDraftSpot] = useState<CommentDraftSpot | null>(null)
  const [openPinId, setOpenPinId] = useState<string | null>(null)
  const [layerDirty, setLayerDirty] = useState(false)
  const [revealed, setRevealed] = useState<{ id: string; nonce: number } | null>(null)
  const [showInk, setShowInk] = useState(true)
  const [inkNotice, setInkNotice] = useState<string | null>(null)
  const [pencil, setPencil] = useState(false)
  const [annotating, setAnnotating] = useState<string | null>(null)

  // La relecture ne tourne que fil ouvert et vue affichée : sinon elle
  // continuerait depuis la vue SQL, pour personne.
  const thread = useComments({ access: comments ?? null, watching: isActive, version: commentsVersion, onChanged: onCommentsChanged })
  const addComment = thread.add
  const saveInk = useCallback(async (points: InkPoint[]) => {
    if (!comments) return t("Ce document ne permet pas de conserver des annotations.")
    const result = await addComment({ body: t("Annotation au crayon"), position: null, drawing: points })
    return result?.message ?? null
  }, [comments, addComment])
  const annotation = useAnnotationInk({ enabled: !!onInkStroke && isActive, onPublish: onInkStroke, onSave: saveInk })
  useEffect(() => { onPendingAnnotationsChange?.(annotation.pendingCount > 0 || commentDraft || layerDirty) }, [annotation.pendingCount, commentDraft, layerDirty, onPendingAnnotationsChange])

  /*
   * Une bulle accrochée suit son objet chez les clients récents. Pour les
   * anciens, qui ne lisent que la position absolue, l'onglet qui a bougé
   * l'objet la renvoie, une seconde après la fin du geste. Limite : un
   * déplacement annulé par Ctrl+Z ne la renvoie pas.
   */
  const pendingMoves = useRef(new Map<string, CommentPosition>())
  const movesTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const moveComments = thread.move
  const commentsRef = useRef(thread.comments)
  useEffect(() => { commentsRef.current = thread.comments }, [thread.comments])
  const flushMoves = useCallback(() => {
    movesTimer.current = null
    const batch = [...pendingMoves.current].map(([id, position]) => ({ id, position }))
    pendingMoves.current.clear()
    if (batch.length > 0) void moveComments(batch)
  }, [moveComments])
  const flushRef = useRef(flushMoves)
  useEffect(() => { flushRef.current = flushMoves }, [flushMoves])
  // On quitte la vue avant la fin du délai : les positions partent quand même.
  useEffect(() => () => {
    if (movesTimer.current === null) return
    clearTimeout(movesTimer.current)
    flushRef.current()
  }, [])
  const canvasDispatch = useCallback((action: McdAction) => {
    dispatch(action)
    if (!comments || readOnly || (action.type !== 'MOVE_NODES' && action.type !== 'MOVE_NODE')) return
    const moves = action.type === 'MOVE_NODES' ? action.moves : [{ id: action.id, position: action.position }]
    const pins = movedPins(commentsRef.current ?? [], moves)
    if (pins.length === 0) return
    for (const pin of pins) pendingMoves.current.set(pin.id, pin.position)
    if (movesTimer.current !== null) clearTimeout(movesTimer.current)
    movesTimer.current = setTimeout(flushMoves, 1000)
  }, [dispatch, comments, readOnly, flushMoves])

  useEffect(() => {
    if (!comments || !isActive) return
    const commentShortcut = (event: globalThis.KeyboardEvent) => {
      if (event.key.toLowerCase() === 'c' && !event.ctrlKey && !event.metaKey && !event.altKey && !isEditableTarget(event.target)) {
        event.preventDefault()
        setPencil(false)
        setPlacing(true)
        setThreadOpen(true)
      }
    }
    window.addEventListener('keydown', commentShortcut)
    return () => window.removeEventListener('keydown', commentShortcut)
  }, [comments, isActive])

  /* Échap sort du mode bulle, sans voler l'Échap d'un champ de saisie. */
  useEffect(() => {
    if (!placing && !pencil) {
      return
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !isEditableTarget(event.target)) {
        setPlacing(false)
        setPencil(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [placing, pencil])

  useEffect(() => { if (!onInkStroke) setPencil(false) }, [onInkStroke])

  /* Quitter la vue éteint le crayon et efface le trait en cours. */
  useEffect(() => {
    if (!isActive && pencil) {
      setPencil(false)
      onInkStroke?.(null)
    }
  }, [isActive, pencil, onInkStroke])

  /*
   * Un trait apparaît chez un autre : on le dit une fois, pas à chaque
   * geste. Une région live bavarde noierait l'information.
   */
  const inker = others?.find((other) => other.ink !== null) ?? null
  useEffect(() => {
    setAnnotating((current) => {
      if (inker === null) {
        return null
      }
      const name = displayName(inker.user) || t("Votre prof")
      return current === null ? t("{0} annote le schéma.", [name]) : current
    })
  }, [inker])

  const onSeparatorPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const startX = event.clientX
    const startWidth = panelWidth
    const separator = event.currentTarget
    separator.setPointerCapture(event.pointerId)
    const onMove = (moveEvent: globalThis.PointerEvent) => {
      setPanelWidth(clampWidth(startWidth + (startX - moveEvent.clientX)))
    }
    const onUp = () => {
      separator.removeEventListener('pointermove', onMove)
    }
    separator.addEventListener('pointermove', onMove)
    separator.addEventListener('pointerup', onUp, { once: true })
  }

  const onSeparatorKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Poignée à gauche du panneau : flèche gauche = panneau plus large.
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      setPanelWidth((width) => clampWidth(width + PANEL_STEP))
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      setPanelWidth((width) => clampWidth(width - PANEL_STEP))
    }
  }

  return (
    <section
      aria-label={t("Vue MCD")}
      className={isActive ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}
    >
      <McdToolbar canGenerate={canGenerate}
        dispatch={dispatch}
        problems={problems}
        onGenerate={onGenerate}
        readOnly={readOnly}
        panel={{ open: panelOpen, onToggle: () => setPanelOpen(open => !open), controls: panelId, buttonId: panelButtonId }}
        comment={comments ? { active: placing, onToggle: () => { setPencil(false); setPlacing((value) => !value); setThreadOpen(true) } } : undefined}
        pencil={
          onInkStroke
            ? {
                active: pencil,
                onSelect: () => { setPencil(false); setPlacing(false); annotation.onStroke(null) },
                onToggle: () => {
                  // Dessiner sans voir ses traits n'a pas de sens : le crayon les réaffiche.
                  if (!pencil && !showInk) {
                    setShowInk(true)
                    setInkNotice(t("Traits de crayon réaffichés."))
                  }
                  setPencil((active) => {
                    if (active) annotation.onStroke(null)
                    else setPlacing(false)
                    return !active
                  })
                },
              }
            : undefined
        }
      />
      {comments && <AnnotationControls
        canDraw={!!onInkStroke}
        drawingActive={pencil}
        duration={annotation.duration} onDuration={annotation.setDuration}
        visible={showInk} onToggleVisible={() => { setInkNotice(null); setShowInk((value) => !value) }} onClear={annotation.clear}
        saved={thread.drawings} onDelete={thread.remove}
      />}
      {annotation.error && <Notice tone="error" action={<Button size="sm" onClick={() => void annotation.retry()}>{t("Réessayer (")}{annotation.pendingCount})</Button>}>{annotation.error}</Notice>}
      <LiveAnnouncement message={annotating} />
      <LiveAnnouncement message={inkNotice} />
      {banner}
      <div className="relative flex min-h-0 flex-1">
        <McdCanvas
          state={state}
          dispatch={canvasDispatch}
          selection={selection}
          onSelectionChange={onSelectionChange}
          isActive={isActive}
          others={others}
          onPointerFlow={onPointerFlow}
          onSelectionBox={onSelectionBox}
          onDraftLink={onDraftLink}
          teacherTag={teacherTag}
          presenceFocus={presenceFocus}
          onPresenceFocusEnd={onPresenceFocusEnd}
          readOnly={readOnly}
          commentLayer={comments ? (
            <CommentLayer
              thread={thread}
              me={comments.me}
              layout={state.layout}
              muted={placing || pencil}
              openId={openPinId}
              onOpen={setOpenPinId}
              draft={draftSpot}
              onDraftDone={() => setDraftSpot(null)}
              revealed={revealed}
              onDirtyChange={setLayerDirty}
            />
          ) : undefined}
          placing={placing}
          onPlacePin={(position, nodeId) => {
            setOpenPinId(null)
            setDraftSpot({ position, anchor: anchorAt(position, nodeId, state.layout) })
            setPlacing(false)
          }}
          savedInk={thread.drawings}
          hideInk={!showInk}
          ink={onInkStroke ? { active: pencil, onStroke: annotation.onStroke, preview: annotation.preview } : undefined}
        />
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t("Redimensionner le panneau latéral")}
          aria-valuemin={PANEL_MIN}
          aria-valuemax={PANEL_MAX}
          aria-valuenow={panelWidth}
          tabIndex={0}
          onPointerDown={onSeparatorPointerDown}
          onKeyDown={onSeparatorKeyDown}
          className="editor-panel-resize w-1.5 shrink-0 cursor-col-resize bg-line hover:bg-mark"
        />
        <div
          id={panelId}
          style={{ width: panelWidth, maxWidth: '60vw' }}
          className={'editor-inspector ' + (panelOpen ? '' : 'mobile-panel-closed')}
        >
          <div className="flex items-center justify-between border-b border-line px-3 py-2 md:hidden"><span className="text-sm font-semibold">{t("Inspecteur")}</span><Button size="sm" variant="ghost" aria-label={t("Fermer l’inspecteur")} onClick={() => { setPanelOpen(false); document.getElementById(panelButtonId)?.focus() }}><Icon name="close" /></Button></div>
          <Inspector mcd={state.mcd} selection={selection} dispatch={dispatch} readOnly={readOnly} onSelectNode={(id) => onSelectionChange({ nodeIds: new Set([id]), edgeIds: new Set() })} />
          <ProblemsPanel problems={problems} mcd={state.mcd} onSelectElement={onSelectElement} />
          {comments && (
            <CommentsPanel
              thread={thread}
              onDraftChange={setCommentDraft}
              revealedId={revealed?.id}
              me={comments.me}
              open={threadOpen}
              onToggleOpen={() => setThreadOpen((value) => !value)}
              placing={placing}
              onTogglePlacing={() => {
                setPlacing((value) => {
                  if (!value) {
                    setPencil(false)
                    setThreadOpen(true)
                  }
                  return !value
                })
              }}
              onReveal={(commentId) => setRevealed({ id: commentId, nonce: Date.now() })}
            />
          )}
        </div>
      </div>
    </section>
  )
}
