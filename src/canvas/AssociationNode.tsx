import { useSqlTypes } from '../components/sqlTypesContext'
import { useLanguage } from "../lib/useLanguage"
import { Handle } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import { ANCHOR_SIDES } from './anchors'
import { SIDE_POSITIONS } from './sidePositions'
import type { AssociationFlowNode } from './mcdToFlow'

/**
 * Nœud association : ovale sobre, légèrement teinté d'accent (jamais
 * un lien). Affiche le nom et les attributs portés s'il y en a. Ses
 * quatre ronds amorcent le geste « relier » vers une entité.
 */
export function AssociationNode({ data, selected, isConnectable }: NodeProps<AssociationFlowNode>) {
  useLanguage()
  const { physicalType } = useSqlTypes()
  const { association, attributes, cifs } = data
  return (
    <div
      /*
       * La capsule, affinée : le fond reste celui de l'accent doux, qui
       * la distingue d'une entité blanche, et la sélection ne joue que
       * sur le bord et la bague, pour que les deux signaux ne se
       * confondent pas.
       */
      className={`rounded-full border px-6 py-3 text-center text-ink shadow-soft ${
        selected
          ? 'border-mark ring-3 ring-mark/45 ring-offset-2 ring-offset-canvas'
          : 'border-line-strong'
      } bg-accent-soft`}
    >
      <div className="text-sm font-semibold tracking-tight">{association.name}</div>
      {/* Les CIF en texte : lisibles sans couleur, et sans élément à placer. */}
      {cifs.length > 0 && (
        <ul className="mt-1 font-mono text-micro leading-4 text-ink-soft">
          {cifs.map((cif) => (
            <li key={cif}>CIF : {cif}</li>
          ))}
        </ul>
      )}
      {attributes.length > 0 && (
        <ul className="mt-1.5 text-xs leading-5">
          {attributes.map((attribute) => (
            <li key={attribute.propertyId}>
              {attribute.name}{' '}
              <span className="max-w-40 truncate font-mono text-micro text-ink-soft" title={physicalType(attribute.propertyId, attribute.type, attribute.size)}>
                {physicalType(attribute.propertyId, attribute.type, attribute.size)}
                </span>
            </li>
          ))}
        </ul>
      )}
      {/* Les quatre ronds du bord, points de départ d'une patte. */}
      {ANCHOR_SIDES.map((side) => (
        <Handle
          key={side}
          id={side}
          type="source"
          position={SIDE_POSITIONS[side]}
          className="meriz-handle"
          isConnectable={isConnectable}
        />
      ))}
    </div>
  )
}
