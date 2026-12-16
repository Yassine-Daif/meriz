import { BaseEdge, EdgeLabelRenderer, getStraightPath } from '@xyflow/react'
import type { EdgeProps } from '@xyflow/react'
import type { UmlFlowEdge } from './umlToFlow'

/** Distance entre un bout de lien et son étiquette, le long du trait puis de côté. */
const ALONG = 26
const ASIDE = 12

/**
 * Un lien du diagramme de classes : trait droit, multiplicité et rôle
 * près de chaque bout, nom au milieu. Les marqueurs (triangle de
 * généralisation, losange de composition) viennent de `UmlMarkers`.
 */
export function UmlEdge({ id, sourceX, sourceY, targetX, targetY, data, markerStart, markerEnd, selected }: EdgeProps<UmlFlowEdge>) {
  const [path, centerX, centerY] = getStraightPath({ sourceX, sourceY, targetX, targetY })
  const length = Math.hypot(targetX - sourceX, targetY - sourceY) || 1
  const ux = (targetX - sourceX) / length
  const uy = (targetY - sourceY) / length
  // Étiquette d'un bout : un peu en retrait sur le trait, puis décalée sur le côté.
  const near = (x: number, y: number, direction: 1 | -1) => ({
    x: x + direction * ux * ALONG - uy * ASIDE,
    y: y + direction * uy * ALONG + ux * ASIDE,
  })
  const labels = [
    data?.sourceLabel ? { key: 'source', text: data.sourceLabel, ...near(sourceX, sourceY, 1) } : null,
    data?.targetLabel ? { key: 'target', text: data.targetLabel, ...near(targetX, targetY, -1) } : null,
    data?.centerLabel ? { key: 'center', text: data.centerLabel, x: centerX, y: centerY, center: true } : null,
  ].filter((label) => label !== null)

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerStart={markerStart}
        markerEnd={markerEnd}
        style={{
          stroke: selected ? 'var(--c-mark)' : 'var(--c-ink-soft)',
          strokeWidth: selected ? 2.25 : 1.5,
          ...(data?.dashed ? { strokeDasharray: '6 4' } : {}),
        }}
      />
      {labels.length > 0 && (
        <EdgeLabelRenderer>
          {labels.map((label) => (
            <div
              key={label.key}
              aria-hidden="true"
              style={{ transform: `translate(-50%, -50%) translate(${label.x}px, ${label.y}px)` }}
              className={`nodrag nopan pointer-events-none absolute whitespace-pre rounded-control bg-canvas/85 px-1 text-center font-mono text-micro leading-tight text-ink ${
                'center' in label ? 'font-sans text-xs italic' : ''
              }`}
            >
              {label.text}
            </div>
          ))}
        </EdgeLabelRenderer>
      )}
    </>
  )
}
