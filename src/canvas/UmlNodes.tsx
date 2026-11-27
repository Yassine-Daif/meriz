import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { Handle } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import { useSqlTypes } from '../components/sqlTypesContext'
import { ANCHOR_SIDES } from './anchors'
import { SIDE_POSITIONS } from './sidePositions'
import type { UmlClassFlowNode, UmlHubFlowNode } from './umlToFlow'

// Poignées invisibles : les liens s'y accrochent, rien ne se tire dans cette vue.
const handleStyle = { opacity: 0, width: 6, height: 6, pointerEvents: 'none' as const }

function Handles() {
  return (
    <>
      {ANCHOR_SIDES.map((side) => (
        <Handle key={`source-${side}`} id={`source-${side}`} type="source" position={SIDE_POSITIONS[side]} style={handleStyle} isConnectable={false} />
      ))}
      {ANCHOR_SIDES.map((side) => (
        <Handle key={`target-${side}`} id={`target-${side}`} type="target" position={SIDE_POSITIONS[side]} style={handleStyle} isConnectable={false} />
      ))}
      {/* Deux accroches de plus par côté, pour écarter les deux bouts d'un lien réflexif. */}
      {ANCHOR_SIDES.flatMap((side) =>
        (['a', 'b'] as const).map((slot) => {
          const offset = slot === 'a' ? '30%' : '70%'
          const along = side === 'top' || side === 'bottom' ? { left: offset } : { top: offset }
          return <Handle key={`target-${side}-${slot}`} id={`target-${side}-${slot}`} type="target" position={SIDE_POSITIONS[side]} style={{ ...handleStyle, ...along }} isConnectable={false} />
        }),
      )}
    </>
  )
}

/**
 * Une classe UML : le nom, puis les attributs « nom : type ». Le type
 * est celui que montre l'entité au MCD. Un identifiant est souligné et
 * marqué {id}, pour ne pas dépendre du soulignement seul.
 */
export function UmlClassNode({ data, selected }: NodeProps<UmlClassFlowNode>) {
  useLanguage()
  const { physicalType } = useSqlTypes()
  const { umlClass } = data
  const associationClass = umlClass.associationOf !== undefined
  return (
    <div
      className={`min-w-44 rounded-node border bg-surface text-ink shadow-soft ${
        selected ? 'border-mark ring-3 ring-mark/45 ring-offset-2 ring-offset-canvas' : 'border-line-strong'
      }`}
    >
      <div className="rounded-t-node border-b border-line bg-accent-soft px-3 py-2 text-center text-sm font-semibold tracking-tight text-ink">
        {associationClass && <span className="block text-nano font-normal text-ink-soft">{t("classe-association")}</span>}
        {umlClass.name}
      </div>
      {/* Compartiment des attributs, toujours présent même vide, comme en UML. */}
      <ul className="min-h-6 px-3 py-2 font-mono text-xs leading-5">
        {umlClass.attributes.map((attribute) => {
          const type = physicalType(attribute.propertyId, attribute.type, attribute.size)
          return (
            <li key={attribute.propertyId} className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className={attribute.isIdentifier ? 'font-medium underline decoration-accent-ink underline-offset-2' : ''}>{attribute.name}</span>
              <span className="text-ink-soft">: {type}</span>
              {attribute.isIdentifier && <span className="ml-auto pl-2 text-accent-ink">{'{id}'}</span>}
            </li>
          )
        })}
      </ul>
      {/* Compartiment des opérations : vide, le MCD n'en a pas. */}
      <div aria-hidden="true" className="h-2.5 border-t border-line" />
      <Handles />
    </div>
  )
}

/** Le point d'une association à attributs ou réflexive, ou le losange d'une n-aire. */
export function UmlHubNode({ data }: NodeProps<UmlHubFlowNode>) {
  useLanguage()
  const { association } = data
  return (
    <div className="relative grid size-6 place-items-center">
      {association.hub === 'diamond' ? (
        <span className="size-4 rotate-45 border-[1.5px] border-ink bg-surface" />
      ) : (
        <span className="size-2 rounded-full bg-ink" />
      )}
      <span className="absolute left-full top-1/2 ml-1.5 -translate-y-1/2 whitespace-nowrap rounded-control bg-canvas/85 px-1 text-xs italic text-ink">
        {association.name}
      </span>
      <Handles />
    </div>
  )
}

/** Les marqueurs des bouts de liens, aux couleurs du thème. */
export function UmlMarkers() {
  return (
    <svg aria-hidden="true" className="absolute size-0">
      <defs>
        <marker id="uml-triangle" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="14" markerHeight="14" orient="auto-start-reverse">
          <path d="M1 1 L11 6 L1 11 Z" fill="var(--c-surface)" stroke="var(--c-ink)" strokeWidth="1.2" strokeLinejoin="round" />
        </marker>
        <marker id="uml-diamond" viewBox="0 0 16 10" refX="15" refY="5" markerWidth="18" markerHeight="12" orient="auto-start-reverse">
          <path d="M1 5 L8 1 L15 5 L8 9 Z" fill="var(--c-ink)" stroke="var(--c-ink)" strokeWidth="1" strokeLinejoin="round" />
        </marker>
      </defs>
    </svg>
  )
}

