import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import { selectionBoxInFlow } from './selectionBox'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import {
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  ReactFlow,
  SelectionMode,
  useReactFlow,
  useStoreApi,
} from '@xyflow/react'
import type {
  Connection,
  EdgeChange,
  IsValidConnection,
  NodeChange,
  OnConnectEnd,
  OnConnectStart,
  OnNodeDrag,
} from '@xyflow/react'
import { anchorBox, pickAnchors } from './anchors'
import { mcdToFlow } from './mcdToFlow'
import type { LegFlowEdge, McdFlowEdge, McdFlowNode } from './mcdToFlow'
import { EntityNode } from './EntityNode'
import { ARIA_LABELS } from './ariaLabels'
import { AssociationNode } from './AssociationNode'
import { LegEdge } from './LegEdge'
import { SpecializationNode } from './SpecializationNode'
import { InheritanceArrowDefs, InheritanceEdge } from './InheritanceEdge'
import type { McdAction, McdEditorState } from '../model/mcdReducer'
import { canCreateLeg } from '../model/queries'
import type { CanvasSelection } from './selection'
import { McdDispatchContext } from './dispatchContext'
import { useGestureStream } from './gestureStream'
import { RemoteSelectionContext } from './remoteSelectionContext'
import { RemoteSelections } from './RemoteSelections'
import { RemotePresenceLayer } from './RemotePresenceLayer'
import { usePresenceClock } from './presenceClock'
import { useMotion } from '../lib/useMotion'
import { PresenceCamera } from './PresenceCamera'
import type { PresenceFocus } from './deadZone'
import { RemoteInk } from './RemoteInk'
import type { RemotePresence, CollabSelectionBox } from '../model/collabProvider'
import { useTheme } from '../lib/useTheme'
import { appendInkPoint } from '../model/inkTrace'
import type { Comment } from '../lib/commentsApi'
import type { CollabInk } from '../model/collabProvider'
import type { InkPoint } from '../model/inkTrace'

// Déclarés hors composant pour garder des références stables.
const nodeTypes = { entity: EntityNode, association: AssociationNode, specialization: SpecializationNode }
const edgeTypes = { leg: LegEdge, inheritance: InheritanceEdge }

interface McdCanvasProps {
  state: McdEditorState
  dispatch: Dispatch<McdAction>
  selection: CanvasSelection
  onSelectionChange: Dispatch<SetStateAction<CanvasSelection>>
  /** Vue MCD affichée ou non : masquée, ses raccourcis Suppr sont coupés. */
  isActive: boolean
  /** Curseurs des autres participants, en co-édition. */
  others?: RemotePresence[]
  /** Ma position de pointeur, pour que les autres me voient. */
  onPointerFlow?: (position: { x: number; y: number } | null) => void
  onSelectionBox?: (box: CollabSelectionBox | null) => void
  /**
   * La liaison que je tire, pour que les autres la voient se dessiner.
   * Null au lâcher. Ce tracé ne passe jamais par le modèle.
   */
  onDraftLink?: (from: { x: number; y: number } | null) => void
  /** Faux entre pairs d'un groupe : aucune étiquette prof sur les curseurs. */
  teacherTag?: boolean
  /** Aller vers un autre, ou suivre sa vue. */
  presenceFocus?: PresenceFocus | null
  onPresenceFocusEnd?: () => void
  /** Calque des bulles de commentaires, dessiné au-dessus du schéma. */
  commentLayer?: ReactNode
  /** Mode « poser une bulle » : le prochain clic donne une position. */
  placing?: boolean
  /** Clic en mode bulle : le point, et l'objet touché s'il y en a un. */
  onPlacePin?: (position: { x: number; y: number }, nodeId: string | null) => void
  /**
   * Crayon rouge : le trait part dans la présence et n'entre jamais dans
   * le modèle. Absent : aucun geste de dessin n'est possible.
   */
  savedInk?: Comment[]
  hideInk?: boolean
  ink?: { preview?: CollabInk | null; active: boolean; onStroke: (points: InkPoint[] | null) => void }
  /**
   * Consultation seule : on parcourt, on zoome, on sélectionne pour lire,
   * mais rien ne se déplace, ne se relie ni ne se supprime.
   */
  readOnly?: boolean
}

/**
 * Zone de dessin du MCD. Le modèle + layout reste la source de vérité,
 * mais les nœuds et liens passent par un état local de vue : pendant un
 * glisser, React Flow met à jour cet état image par image (fluide, sans
 * clignotement), et la position n'est validée dans le layout qu'en fin
 * de geste. Toute autre interaction dispatche une action du reducer,
 * puis l'effet de resynchronisation redérive la vue depuis le modèle.
 */
export function McdCanvas({
  state,
  dispatch,
  selection,
  onSelectionChange,
  isActive,
  others,
  onPointerFlow,
  onSelectionBox,
  onDraftLink,
  teacherTag = true,
  presenceFocus = null,
  onPresenceFocusEnd,
  commentLayer,
  placing = false,
  onPlacePin,
  ink,
  savedInk,
  hideInk,
  readOnly = false,
}: McdCanvasProps) {
  const locale = useLanguage()
  const canvasOthers = useMemo(() => (others ?? []).filter((other) => !other.view || other.view === 'mcd'), [others])
  // Curseur, sélection et cadre des autres suivent une seule horloge (voir presenceClock).
  const { enabled: smoothPresence } = useMotion()
  const presence = usePresenceClock(canvasOthers, state.layout, smoothPresence)
  const selectionBoxReporter = useRef(onSelectionBox)
  selectionBoxReporter.current = onSelectionBox
  const store = useStoreApi<McdFlowNode, McdFlowEdge>()
  const annotationTool = placing || ink?.active === true
  useEffect(() => {
    store.setState({ userSelectionActive: false, userSelectionRect: null, nodesSelectionActive: false })
    selectionBoxReporter.current?.(null)
  }, [annotationTool, store])
  const ariaLabels = useMemo(() => { void locale; return { ...ARIA_LABELS } }, [locale])
  const theme = useTheme()
  const { screenToFlowPosition } = useReactFlow()
  // Réutilise le rectangle réel de React Flow, y compris son zoom et son auto-pan.
  useEffect(() => {
    const clear = () => selectionBoxReporter.current?.(null)
    if (!isActive) { clear(); return }
    let cancelled = false
    const cancel = () => { cancelled = true; clear() }
    const publish = (state: ReturnType<typeof store.getState>) => {
      if (!state.userSelectionActive || !state.userSelectionRect) {
        cancelled = false
        clear()
      } else if (!cancelled) {
        selectionBoxReporter.current?.(selectionBoxInFlow(state.userSelectionRect, state.transform))
      }
    }
    publish(store.getState())
    const unsubscribe = store.subscribe((next, previous) => {
      if (next.userSelectionRect !== previous.userSelectionRect || next.userSelectionActive !== previous.userSelectionActive || next.transform !== previous.transform) publish(next)
    })
    window.addEventListener('pointerup', cancel, true)
    window.addEventListener('pointercancel', cancel, true)
    window.addEventListener('blur', cancel)
    return () => {
      unsubscribe()
      window.removeEventListener('pointerup', cancel, true)
      window.removeEventListener('pointercancel', cancel, true)
      window.removeEventListener('blur', cancel)
      clear()
    }
  }, [isActive, store])

  // Un geste de souris se diffuse pendant qu'il se fait, et ne compte
  // que pour une seule étape d'annulation.
  const gesture = useGestureStream(dispatch)
  const paneRef = useRef<HTMLElement | null>(null)

  /*
   * Les gestes de la zone de dessin passent tous par une écoute en phase
   * de capture, sur l'élément : React Flow arrête la propagation de ces
   * évènements, donc un gestionnaire React posé plus haut ne les verrait
   * jamais passer. Elle porte la position du pointeur qu'on diffuse aux
   * autres, la pose d'une bulle, et le trait du crayon.
   */
  const strokeRef = useRef<InkPoint[] | null>(null)
  const capturedPointer = useRef<number | null>(null)
  /*
   * Les écouteurs se posent une fois pour toutes, et lisent l'état du
   * moment dans une ref. Les relier aux props les ferait reposer à chaque
   * rendu, et le nettoyage effacerait le trait en cours : or le canevas
   * se rend à la cadence des curseurs des autres.
   */
  const gestureRef = useRef({ onPointerFlow, placing, onPlacePin, ink })
  gestureRef.current = { onPointerFlow, placing, onPlacePin, ink }
  useEffect(() => {
    if (isActive && ink?.active) return
    const pointer = capturedPointer.current
    capturedPointer.current = null
    const pane = paneRef.current
    if (pointer !== null && pane?.hasPointerCapture(pointer)) pane.releasePointerCapture(pointer)
    if (strokeRef.current !== null) {
      strokeRef.current = null
      gestureRef.current.ink?.onStroke(null)
    }
  }, [isActive, ink?.active])


  /*
   * Une seule porte pour les gestes d'outil. Posée sur la section, en
   * capture, elle passe avant React Flow : un stopPropagation() y suffit
   * pour qu'un clic de bulle ou un trait de crayon ne devienne ni une
   * sélection au rectangle, ni un déplacement de nœud.
   */
  useEffect(() => {
    const pane = paneRef.current
    if (pane === null) {
      return
    }
    const flowAt = (event: PointerEvent) => {
      const point = screenToFlowPosition({ x: event.clientX, y: event.clientY })
      return { x: Math.max(-1_000_000, Math.min(1_000_000, point.x)), y: Math.max(-1_000_000, Math.min(1_000_000, point.y)) }
    }

    // Le calque d'outil couvre la zone, et les objets n'y prennent plus le
    // pointeur : on cherche par géométrie l'objet sous le point, le dernier
    // dessiné l'emportant.
    const nodeAt = (point: { x: number; y: number }): string | null => {
      let hit: string | null = null
      for (const node of store.getState().nodeLookup.values()) {
        const { x, y } = node.internals.positionAbsolute
        const { width = 0, height = 0 } = node.measured
        if (point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height) hit = node.id
      }
      return hit
    }

    const onDown = (event: PointerEvent) => {
      if ((event.target as HTMLElement).closest?.('button,input,select,textarea,a')) return
      const { placing: placingNow, onPlacePin: place, ink: inkNow } = gestureRef.current
      if (placingNow && place) {
        event.stopPropagation()
        event.preventDefault()
        const point = flowAt(event)
        place(point, nodeAt(point))
        return
      }
      if (inkNow?.active === true && event.button === 0 && event.isPrimary) {
        event.stopPropagation()
        event.preventDefault()
        capturedPointer.current = event.pointerId
        pane.setPointerCapture(event.pointerId)
        strokeRef.current = appendInkPoint([], flowAt(event))
        inkNow.onStroke(strokeRef.current)
      }
    }

    const endStroke = () => {
      const pointer = capturedPointer.current
      capturedPointer.current = null
      if (pointer !== null && pane.hasPointerCapture(pointer)) pane.releasePointerCapture(pointer)
      if (strokeRef.current !== null) {
        strokeRef.current = null
        gestureRef.current.ink?.onStroke(null)
      }
    }

    const onMove = (event: PointerEvent) => {
      if (strokeRef.current !== null) {
        // Le mouvement n'est arrêté que pendant un trait : hors geste, la
        // position du pointeur doit continuer de partir aux autres.
        event.stopPropagation()
        strokeRef.current = appendInkPoint(strokeRef.current, flowAt(event))
        gestureRef.current.ink?.onStroke(strokeRef.current)
        return
      }
      gestureRef.current.onPointerFlow?.(flowAt(event))
    }

    const onLeave = () => gestureRef.current.onPointerFlow?.(null)
    const onClickCapture = (event: MouseEvent) => {
      // Sinon le volet vide la sélection juste après avoir posé la bulle.
      if (gestureRef.current.placing) {
        event.stopPropagation()
        event.preventDefault()
      }
    }

    pane.addEventListener('lostpointercapture', endStroke, true)
    window.addEventListener('blur', endStroke)
    pane.addEventListener('pointerdown', onDown, true)
    pane.addEventListener('pointermove', onMove, true)
    pane.addEventListener('pointerleave', onLeave, true)
    window.addEventListener('pointerup', endStroke, true)
    pane.addEventListener('pointerup', endStroke, true)
    pane.addEventListener('pointercancel', endStroke, true)
    pane.addEventListener('click', onClickCapture, true)
    return () => {
      pane.removeEventListener('lostpointercapture', endStroke, true)
      window.removeEventListener('blur', endStroke)
      pane.removeEventListener('pointerdown', onDown, true)
      pane.removeEventListener('pointermove', onMove, true)
      pane.removeEventListener('pointerleave', onLeave, true)
      window.removeEventListener('pointerup', endStroke, true)
      pane.removeEventListener('pointerup', endStroke, true)
      pane.removeEventListener('pointercancel', endStroke, true)
      pane.removeEventListener('click', onClickCapture, true)
      endStroke()
    }
  }, [screenToFlowPosition, store])
  const [nodes, setNodes] = useState<McdFlowNode[]>([])
  const [edges, setEdges] = useState<McdFlowEdge[]>([])

  /*
   * Resynchronise la vue depuis le modèle. Un nœud en cours de glisser
   * garde sa position locale, plus fraîche que le layout.
   *
   * La mesure d'un nœud se conserve d'un relevé à l'autre : les objets
   * sont neufs à chaque fois, et un nœud qui perdrait sa taille au
   * milieu d'un glisser ne serait plus déplaçable pour React Flow.
   */
  useEffect(() => {
    void locale // Les noms accessibles suivent la langue, sans changer les identifiants.
    const derived = mcdToFlow(state.mcd, state.layout)
    setNodes((current) => {
      const byId = new Map(current.map((node) => [node.id, node]))
      return derived.nodes.map((node) => {
        const existing = byId.get(node.id)
        const measured = existing?.measured ? { measured: existing.measured } : {}
        if (existing?.dragging) {
          return {
            ...node,
            ...measured,
            position: existing.position,
            dragging: true,
            selected: existing.selected,
          }
        }
        return { ...node, ...measured, selected: selection.nodeIds.has(node.id) }
      })
    })
    setEdges(derived.edges.map((edge) => ({ ...edge, selected: selection.edgeIds.has(edge.id) })))
  }, [state.mcd, state.layout, selection, locale])

  /*
   * Le côté d'accroche de chaque patte, recalculé à chaque image depuis les
   * positions vivantes et les tailles mesurées. Le modèle, lui, n'est écrit
   * qu'à la cadence du geste : s'y fier ferait courir le trait après son
   * bloc. Même idée que la vue MPD, qui dérive ses liens de ses nœuds.
   *
   * On ne touche jamais à l'état `edges` : il reste le seul propriétaire de
   * la sélection. Et quand aucun côté ne change, on rend le tableau reçu,
   * donc React Flow ne réconcilie pas les liens pour rien.
   */
  const anchoredEdges = useMemo(() => {
    const boxes = new Map(nodes.map((node) => [node.id, anchorBox(node)]))
    const next = edges.map((edge) => {
      const source = boxes.get(edge.source)
      const target = boxes.get(edge.target)
      if (!source || !target) {
        // Sans boîte, aucun identifiant : React Flow prend le premier rond,
        // plutôt que de chercher un côté qui n'existerait pas.
        return edge
      }
      const anchors = pickAnchors(source, target)
      return edge.sourceHandle === anchors.sourceHandle && edge.targetHandle === anchors.targetHandle
        ? edge
        : { ...edge, ...anchors }
    })
    return next.every((edge, index) => edge === edges[index]) ? edges : next
  }, [edges, nodes])

  const onNodesChange = useCallback(
    (changes: NodeChange<McdFlowNode>[]) => {
      setNodes((current) => applyNodeChanges(changes, current))
      for (const change of changes) {
        if (change.type === 'position' && change.position && change.dragging !== true) {
          /*
           * Deux cas arrivent ici. Les flèches du clavier, sans geste en
           * cours : position finale immédiate, fondue par cible comme
           * avant. Et la fin d'un glisser de souris, que React Flow
           * écrit juste avant d'appeler onNodeDragStop : le jeton la
           * rattache alors au geste, donc un glisser groupé reste une
           * seule étape d'annulation.
           */
          dispatch({
            type: 'MOVE_NODE',
            id: change.id,
            position: change.position,
            gesture: gesture.token() ?? undefined,
          })
        } else if (change.type === 'select') {
          onSelectionChange((previous) => {
            const nodeIds = new Set(previous.nodeIds)
            if (change.selected) {
              nodeIds.add(change.id)
            } else {
              nodeIds.delete(change.id)
            }
            return { ...previous, nodeIds }
          })
        }
      }
    },
    [dispatch, gesture, onSelectionChange],
  )

  const onNodeDragStart = useCallback<OnNodeDrag<McdFlowNode>>(() => {
    gesture.begin()
  }, [gesture])

  /*
   * Pendant le glisser, les positions intermédiaires partent à cadence
   * tenue : l'autre participant voit le mouvement, au lieu d'attendre
   * le lâcher. Celui qui glisse garde sa fluidité, parce que l'effet de
   * resynchronisation préserve la position locale d'un nœud en cours de
   * glisser.
   */
  const onNodeDrag = useCallback<OnNodeDrag<McdFlowNode>>(
    (_event, _node, draggedNodes) => {
      gesture.push({
        type: 'MOVE_NODES',
        moves: draggedNodes.map((dragged) => ({ id: dragged.id, position: dragged.position })),
        gesture: gesture.token() ?? gesture.begin(),
      })
    },
    [gesture],
  )

  // Lâcher : les positions exactes, et le geste se referme. L'attente
  // est jetée, sinon une image en retard reposerait le nœud à côté.
  const onNodeDragStop = useCallback<OnNodeDrag<McdFlowNode>>(
    (_event, _node, draggedNodes) => {
      gesture.commit({
        type: 'MOVE_NODES',
        moves: draggedNodes.map((dragged) => ({ id: dragged.id, position: dragged.position })),
        gesture: gesture.token() ?? undefined,
      })
    },
    [gesture],
  )

  const onEdgesChange = useCallback(
    (changes: EdgeChange<McdFlowEdge>[]) => {
      setEdges((current) => applyEdgeChanges(changes, current))
      for (const change of changes) {
        if (change.type === 'select') {
          onSelectionChange((previous) => {
            const edgeIds = new Set(previous.edgeIds)
            if (change.selected) {
              edgeIds.add(change.id)
            } else {
              edgeIds.delete(change.id)
            }
            return { ...previous, edgeIds }
          })
        }
      }
    },
    [onSelectionChange],
  )

  /*
   * Le sens est imposé : une patte va d'une association vers une entité.
   * La forme des ronds le dit déjà, `source` d'un côté et `target` de
   * l'autre, mais c'est la règle du modèle qui le prouve, et c'est elle qui
   * est couverte par un test.
   */
  const isValidConnection = useCallback<IsValidConnection<McdFlowEdge>>(
    (connection) => canCreateLeg(state.mcd, connection.source, connection.target),
    [state.mcd],
  )

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!canCreateLeg(state.mcd, connection.source, connection.target)) {
        return
      }
      dispatch({ type: 'ADD_LEG', associationId: connection.source, entityId: connection.target })
    },
    [dispatch, state.mcd],
  )

  /*
   * Un tracé en cours ne passe jamais par le modèle : il part dans la
   * présence, comme un curseur, et disparaît au lâcher. L'ancrage se lit
   * dans le store, donc le trait des autres part exactement d'où part le
   * mien.
   */
  const onConnectStart = useCallback<OnConnectStart>(() => {
    const { connection } = store.getState()
    onDraftLink?.(connection.inProgress ? { x: connection.from.x, y: connection.from.y } : null)
  }, [store, onDraftLink])

  const onConnectEnd = useCallback<OnConnectEnd>(() => {
    onDraftLink?.(null)
  }, [onDraftLink])

  const onNodesDelete = useCallback(
    (deleted: McdFlowNode[]) => {
      for (const node of deleted) {
        dispatch(
          node.type === 'entity'
            ? { type: 'DELETE_ENTITY', id: node.id }
            : node.type === 'specialization'
              ? { type: 'DELETE_SPECIALIZATION', id: node.id }
              : { type: 'DELETE_ASSOCIATION', id: node.id },
        )
      }
      // React Flow n'émet pas de désélection pour un nœud supprimé :
      // on purge la sélection pour ne pas garder d'ids morts.
      onSelectionChange((previous) => {
        const nodeIds = new Set(previous.nodeIds)
        for (const node of deleted) {
          nodeIds.delete(node.id)
        }
        return { ...previous, nodeIds }
      })
    },
    [dispatch, onSelectionChange],
  )

  // Suppression groupée : au-delà de deux éléments d'un coup, une
  // confirmation modale. L'erreur reste annulable avec Ctrl+Z.
  // React Flow attend la résolution de la promesse pendant que la
  // boîte est ouverte.
  const [pendingDelete, setPendingDelete] = useState<{
    count: number
    resolve: (confirmed: boolean) => void
  } | null>(null)

  const onBeforeDelete = useCallback(
    ({ nodes, edges }: { nodes: McdFlowNode[]; edges: McdFlowEdge[] }) => {
      const count = nodes.length + edges.length
      if (count <= 2) {
        return Promise.resolve(true)
      }
      return new Promise<boolean>((resolve) => {
        setPendingDelete({ count, resolve })
      })
    },
    [],
  )

  const closePendingDelete = useCallback(
    (confirmed: boolean) => {
      pendingDelete?.resolve(confirmed)
      setPendingDelete(null)
    },
    [pendingDelete],
  )

  const onEdgesDelete = useCallback(
    (deleted: McdFlowEdge[]) => {
      // Seules les pattes se suppriment : un trait de spécialisation suit son symbole.
      for (const edge of deleted.filter((candidate): candidate is LegFlowEdge => candidate.type === 'leg')) {
        dispatch({ type: 'DELETE_LEG', id: edge.id })
      }
      onSelectionChange((previous) => {
        const edgeIds = new Set(previous.edgeIds)
        for (const edge of deleted) {
          edgeIds.delete(edge.id)
        }
        return { ...previous, edgeIds }
      })
    },
    [dispatch, onSelectionChange],
  )

  return (
    <section ref={paneRef} aria-label={t("Zone de dessin du MCD")} className="relative min-h-0 min-w-0 flex-1 bg-canvas">
      <McdDispatchContext.Provider value={dispatch}>
      <RemoteSelectionContext.Provider value={presence.selections}>
      <InheritanceArrowDefs />
      <ReactFlow<McdFlowNode, McdFlowEdge>
        nodes={nodes}
        edges={anchoredEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStart={onNodeDragStart}
        onNodeDrag={onNodeDrag}
        onNodeDragStop={onNodeDragStop}
        onConnect={readOnly ? undefined : onConnect}
        onConnectStart={readOnly ? undefined : onConnectStart}
        onConnectEnd={readOnly ? undefined : onConnectEnd}
        isValidConnection={isValidConnection}
        onNodesDelete={onNodesDelete}
        onEdgesDelete={onEdgesDelete}
        onBeforeDelete={onBeforeDelete}
        nodesDraggable={!readOnly && !annotationTool}
        nodesConnectable={!readOnly && !annotationTool}
        deleteKeyCode={isActive && !readOnly && !annotationTool ? ['Backspace', 'Delete'] : null}
        edgesFocusable
        fitView
        minZoom={0.1}
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
        // Sélection multiple : glisser gauche = zone de sélection
        // (toucher un élément suffit), Shift/Ctrl+clic = ajout.
        // Le déplacement de la vue passe au bouton du milieu ou droit,
        // et à la molette.
        connectionLineStyle={{ stroke: 'var(--c-mark)', strokeWidth: 1.5 }}
        ariaLabelConfig={ariaLabels}
        colorMode={theme.resolved}
        elementsSelectable={!annotationTool}
        selectionKeyCode={annotationTool ? null : 'Shift'}
        selectionOnDrag={!annotationTool}
        selectionMode={SelectionMode.Partial}
        multiSelectionKeyCode={['Shift', 'Control', 'Meta']}
        panOnDrag={annotationTool ? false : [1, 2]}
        panOnScroll
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={16} />
        <RemoteSelections others={presence.selections} nodes={nodes} />
        <RemoteInk others={canvasOthers} localInk={ink?.preview} saved={savedInk} hidden={hideInk} />
        {others && others.length > 0 && <RemotePresenceLayer others={canvasOthers} clock={presence.clock} smooth={smoothPresence} teacherTag={teacherTag} />}
        {onPresenceFocusEnd && <PresenceCamera focus={presenceFocus} others={canvasOthers} onEnd={onPresenceFocusEnd} />}
        {commentLayer}
      </ReactFlow>
      {annotationTool && <div className="absolute inset-0 z-20 touch-none cursor-crosshair" data-annotation-surface="true" aria-hidden="true" />}
      </RemoteSelectionContext.Provider>
      </McdDispatchContext.Provider>
      <ConfirmDialog
        open={pendingDelete !== null}
        title={t("Suppression groupée")}
        message={t("Supprimer {0} éléments d'un coup ? Vous pourrez annuler avec Ctrl+Z.", [pendingDelete?.count ?? 0])}
        confirmLabel={t("Oui, supprimer")}
        onConfirm={() => closePendingDelete(true)}
        onCancel={() => closePendingDelete(false)}
      />
    </section>
  )
}
