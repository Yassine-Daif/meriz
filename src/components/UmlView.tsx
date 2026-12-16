import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Dispatch } from 'react'
import { applyNodeChanges, Background, ReactFlow, ReactFlowProvider } from '@xyflow/react'
import type { NodeChange, OnNodeDrag } from '@xyflow/react'
import { t } from '../i18n/runtime'
import { counted } from '../lib/plural'
import { useLanguage } from '../lib/useLanguage'
import { useTheme } from '../lib/useTheme'
import { ARIA_LABELS } from '../canvas/ariaLabels'
import { UmlEdge } from '../canvas/UmlEdge'
import { UmlClassNode, UmlHubNode, UmlMarkers } from '../canvas/UmlNodes'
import { umlToFlow } from '../canvas/umlToFlow'
import type { UmlFlowEdge, UmlFlowNode } from '../canvas/umlToFlow'
import type { McdLayout } from '../model/layout'
import type { Mcd } from '../model/mcd'
import type { McdAction } from '../model/mcdReducer'
import { newId } from '../lib/id'
import { Button } from './ui/Button'
import { mcdToUml } from '../model/uml'
import { EmptyGeneration } from './GenerationNotices'
import { Notice } from './ui/Notice'

const nodeTypes = { umlClass: UmlClassNode, umlHub: UmlHubNode }
const edgeTypes = { uml: UmlEdge }

interface UmlViewProps {
  mcd: Mcd
  layout: McdLayout
  /** Positions choisies dans la vue UML, à part de celles du MCD. */
  umlLayout?: McdLayout | undefined
  dispatch: Dispatch<McdAction>
  readOnly?: boolean
}

/**
 * Vue UML : le MCD courant en diagramme de classes. Un autre rendu du
 * même modèle, recalculé à chaque changement. Le contenu ne se modifie
 * pas ici. Les classes partent de la place de leur entité au MCD, et
 * peuvent être déplacées : leur position va dans `umlLayout`.
 */
export function UmlView({ mcd, layout, umlLayout, dispatch, readOnly = false }: UmlViewProps) {
  const locale = useLanguage()
  const theme = useTheme()
  const diagram = useMemo(() => mcdToUml(mcd), [mcd])
  const { nodes, edges } = useMemo(() => { void locale; return umlToFlow(diagram, layout, umlLayout) }, [diagram, layout, umlLayout, locale])
  const ariaLabels = useMemo(() => { void locale; return { ...ARIA_LABELS } }, [locale])
  // Nœuds contrôlés : React Flow y écrit la mesure et la sélection, le MCD y écrit le reste.
  const [flowNodes, setFlowNodes] = useState(nodes)
  useEffect(() => setFlowNodes(nodes), [nodes])
  // Pendant un glisser de souris, la position reste locale : le lâcher l'enregistre en une étape.
  const dragging = useRef(false)
  const onNodesChange = useCallback((changes: NodeChange<UmlFlowNode>[]) => {
    setFlowNodes((current) => applyNodeChanges(changes, current))
    if (dragging.current) return
    // Flèches du clavier : une position finale par appui, fondue par classe dans l'historique.
    const moves = changes.flatMap((change) => change.type === 'position' && change.position && change.dragging !== true ? [{ id: change.id, position: change.position }] : [])
    if (moves.length > 0) dispatch({ type: 'MOVE_UML_NODES', moves })
  }, [dispatch])
  const onNodeDragStart = useCallback(() => { dragging.current = true }, [])
  const onNodeDragStop = useCallback<OnNodeDrag<UmlFlowNode>>((_event, _node, draggedNodes) => {
    dragging.current = false
    const before = new Map(nodes.map((node) => [node.id, node.position]))
    const moves = draggedNodes
      .filter((node) => { const from = before.get(node.id); return !from || from.x !== node.position.x || from.y !== node.position.y })
      .map((node) => ({ id: node.id, position: { x: node.position.x, y: node.position.y } }))
    if (moves.length > 0) dispatch({ type: 'MOVE_UML_NODES', moves, gesture: newId() })
  }, [dispatch, nodes])
  const arranged = umlLayout !== undefined && Object.keys(umlLayout).length > 0

  if (mcd.entities.length === 0) {
    return <EmptyGeneration viewName={t("Diagramme de classes UML")} />
  }
  const classes = diagram.classes.filter((umlClass) => !umlClass.associationOf).length

  return (
    <section aria-label={t("Vue UML")} className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-surface px-4 py-2">
        <p className="text-xs font-medium text-ink">
          {[
            counted(classes, 'classe', 'classes'),
            counted(diagram.associations.length, 'association', 'associations'),
            diagram.generalizations.length > 0 && counted(diagram.generalizations.length, 'généralisation', 'généralisations'),
          ].filter(Boolean).join(', ')}
        </p>
        <p className="order-last min-w-0 basis-full text-xs text-ink-soft xl:order-none xl:basis-0 xl:flex-1">
          {t("Diagramme de classes dérivé du MCD : son contenu suit chaque modification.")}
          {!readOnly && <> {t("Déplacez les classes pour éclaircir le schéma, leur place est enregistrée avec le document.")}</>}
        </p>
        {!readOnly && (
          <Button size="sm" variant="ghost" className="ml-auto shrink-0" disabled={!arranged} onClick={() => dispatch({ type: 'RESET_UML_LAYOUT' })}>
            {t("Reprendre la disposition du MCD")}
          </Button>
        )}
      </div>
      {diagram.notes.length > 0 && (
        <Notice tone="info" announce={false} className="mx-4 mt-3">
          <ul className="flex flex-col gap-1">
            {diagram.notes.map((note) => <li key={note}>{note}</li>)}
          </ul>
        </Notice>
      )}
      <div className="relative min-h-0 flex-1 bg-canvas">
        <UmlMarkers />
        <ReactFlowProvider>
          <ReactFlow<UmlFlowNode, UmlFlowEdge>
            nodes={flowNodes}
            onNodesChange={onNodesChange}
            onNodeDragStart={onNodeDragStart}
            onNodeDragStop={onNodeDragStop}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            nodesDraggable={!readOnly}
            nodesConnectable={false}
            edgesFocusable
            deleteKeyCode={null}
            ariaLabelConfig={ariaLabels}
            colorMode={theme.resolved}
            proOptions={{ hideAttribution: true }}
            fitView
            fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
          >
            <Background gap={16} />
          </ReactFlow>
        </ReactFlowProvider>
      </div>
    </section>
  )
}
