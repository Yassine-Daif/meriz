import { BaseEdge, getStraightPath } from '@xyflow/react'
import type { EdgeProps } from '@xyflow/react'
import type { InheritanceFlowEdge } from './mcdToFlow'

/** Identifiant du marqueur de flèche, posé une fois dans le canevas. */
export const INHERITANCE_ARROW_ID = 'meriz-inheritance-arrow'

/**
 * Trait de spécialisation : droit, du symbole vers une entité. Vers la
 * mère, il porte une flèche, ce qui distingue la mère des filles par la
 * forme et non par la couleur.
 */
export function InheritanceEdge({ id, sourceX, sourceY, targetX, targetY, data }: EdgeProps<InheritanceFlowEdge>) {
  const [path] = getStraightPath({ sourceX, sourceY, targetX, targetY })
  return (
    <BaseEdge
      id={id}
      path={path}
      markerEnd={data?.toParent ? `url(#${INHERITANCE_ARROW_ID})` : undefined}
      style={{ stroke: 'var(--c-line-strong)', strokeWidth: 1.5 }}
    />
  )
}

/** Définition SVG de la flèche, à rendre une fois dans le canevas. */
export function InheritanceArrowDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
      <defs>
        <marker
          id={INHERITANCE_ARROW_ID}
          viewBox="0 0 12 12"
          refX="11"
          refY="6"
          markerWidth="12"
          markerHeight="12"
          orient="auto-start-reverse"
        >
          <path d="M 1 1 L 11 6 L 1 11 z" fill="var(--c-surface)" stroke="var(--c-line-strong)" strokeWidth="1.5" />
        </marker>
      </defs>
    </svg>
  )
}
