import { useCallback, useEffect, useMemo, useState } from 'react'
import { applyNodeChanges, Background, ReactFlow, ReactFlowProvider } from '@xyflow/react'
import type { NodeChange } from '@xyflow/react'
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
import { mcdToUml } from '../model/uml'
import { EmptyGeneration } from './GenerationNotices'
import { Notice } from './ui/Notice'

const nodeTypes = { umlClass: UmlClassNode, umlHub: UmlHubNode }
const edgeTypes = { uml: UmlEdge }

interface UmlViewProps {
  mcd: Mcd
  layout: McdLayout
}

/**
 * Vue UML : le MCD courant en diagramme de classes. Un autre rendu du
 * même modèle, recalculé à chaque changement, en lecture seule. Les
 * classes sont à la place des entités du MCD.
 */
export function UmlView({ mcd, layout }: UmlViewProps) {
  const locale = useLanguage()
  const theme = useTheme()
  const diagram = useMemo(() => mcdToUml(mcd), [mcd])
  const { nodes, edges } = useMemo(() => { void locale; return umlToFlow(diagram, layout) }, [diagram, layout, locale])
  const ariaLabels = useMemo(() => { void locale; return { ...ARIA_LABELS } }, [locale])
  // Nœuds contrôlés : React Flow y écrit la mesure et la sélection, le MCD y écrit le reste.
  const [flowNodes, setFlowNodes] = useState(nodes)
  useEffect(() => setFlowNodes(nodes), [nodes])
  const onNodesChange = useCallback((changes: NodeChange<UmlFlowNode>[]) => setFlowNodes((current) => applyNodeChanges(changes, current)), [])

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
        <p className="text-xs text-ink-soft">{t("Diagramme de classes dérivé du MCD, en lecture seule. Il suit chaque modification du MCD.")}</p>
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
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            nodesDraggable={false}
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
