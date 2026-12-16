import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import { useContext, useState } from 'react'
import type { Dispatch, PointerEvent } from 'react'
import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, useReactFlow } from '@xyflow/react'
import type { EdgeProps } from '@xyflow/react'
import type { LegFlowEdge } from './mcdToFlow'
import { RemoteSelectionContext } from './remoteSelectionContext'
import { displayName } from '../lib/authApi'
import { McdDispatchContext } from './dispatchContext'
import { useGestureStream } from './gestureStream'
import type { McdAction } from '../model/mcdReducer'
import type { Position } from '../model/layout'

/** Hors contexte de dispatch : rien à écrire, et une identité stable. */
const IGNORE_ACTION: Dispatch<McdAction> = () => {}

/**
 * Lien patte : trait entre une association et une entité, avec une
 * étiquette de cardinalité (et de rôle) déplaçable. Quand on la
 * déplace, la ligne se courbe pour passer par elle ; sa position est
 * enregistrée dans le layout (donc annulable et sauvegardée).
 */
export function LegEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected }: EdgeProps<LegFlowEdge>) {
  useLanguage()
  const remoteSelections = useContext(RemoteSelectionContext).filter((other) => other.selection.includes(id))
  const dispatch = useContext(McdDispatchContext)
  const { screenToFlowPosition } = useReactFlow()
  const [dragPosition, setDragPosition] = useState<Position | null>(null)
  // Même geste que pour un nœud : diffusé pendant qu'il se fait, et une
  // seule étape d'annulation au bout.
  const gesture = useGestureStream(dispatch ?? IGNORE_ACTION)

  // Les nouveaux tracés suivent les ancrages. Les étiquettes déjà déplacées gardent leur courbe.
  const [automaticPath, labelX, labelY] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 12, offset: 24 })
  const label = dragPosition ?? data?.labelPosition ?? { x: labelX, y: labelY }
  const controlX = 2 * label.x - (sourceX + targetX) / 2
  const controlY = 2 * label.y - (sourceY + targetY) / 2
  const path = dragPosition || data?.labelPosition ? 'M ' + sourceX + ',' + sourceY + ' Q ' + controlX + ',' + controlY + ' ' + targetX + ',' + targetY : automaticPath

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!dispatch) return
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragPosition(label)
    gesture.begin()
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
      return
    }
    const position = screenToFlowPosition({ x: event.clientX, y: event.clientY })
    setDragPosition(position)
    gesture.push({
      type: 'MOVE_NODE',
      id,
      position,
      gesture: gesture.token() ?? gesture.begin(),
    })
  }
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
      return
    }
    event.currentTarget.releasePointerCapture(event.pointerId)
    if (dragPosition && dispatch) {
      // La position de l'étiquette vit dans le layout, indexée par
      // l'id de la patte : même canal que les nœuds, même undo.
      gesture.commit({
        type: 'MOVE_NODE',
        id,
        position: dragPosition,
        gesture: gesture.token() ?? undefined,
      })
    }
    setDragPosition(null)
  }

  return (
    <>
      {remoteSelections.map((other, index) => (
        <g key={other.clientId} data-remote-selection={id} data-participant={other.user.id} role="img" aria-label={t("Sélection de ")+displayName(other.user)}>
          <title>{t("Sélection de ")+displayName(other.user)}</title>
          <path d={path} fill="none" stroke={other.user.avatarBg} strokeWidth={7+index*4} pointerEvents="none" />
          <path d={path} fill="none" stroke={other.user.avatarFg} strokeWidth={1} pointerEvents="none" />
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--c-canvas)" strokeWidth={6} strokeLinejoin="round" pointerEvents="none" />
      <BaseEdge
        id={id}
        path={path}
        style={
          selected
            ? { stroke: 'var(--c-mark)', strokeWidth: 2.25 }
            : { stroke: 'var(--c-line-strong)', strokeWidth: 1.5 }
        }
      />
      {data && (
        <EdgeLabelRenderer>
          <div
            style={{
              transform: `translate(-50%, -50%) translate(${label.x}px, ${label.y}px)`,
              pointerEvents: 'all',
            }}
            className={`nodrag nopan absolute cursor-move touch-none rounded-control border bg-surface px-2 py-0.5 font-mono text-micro font-medium shadow-soft ${
              selected ? 'border-mark font-semibold text-accent-ink' : 'border-line-strong text-ink'
            }`}
            title={t("Glisser pour déplacer l'étiquette")}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => { setDragPosition(null) }}
          >
            {data.cardinality.min},{data.cardinality.max}
            {data.relative && ' (R)'}
            {data.cif && ' · CIF'}
            {data.role !== undefined && ` · ${data.role}`}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
