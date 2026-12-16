import { useLanguage } from '../lib/useLanguage'
import { Handle } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import { ANCHOR_SIDES } from './anchors'
import { SIDE_POSITIONS } from './sidePositions'
import type { SpecializationFlowNode } from './mcdToFlow'

/** Les ronds ne servent qu'à accrocher les traits : on ne relie rien depuis le symbole. */
const HIDDEN_HANDLE = { opacity: 0, pointerEvents: 'none' } as const

/**
 * Symbole de spécialisation : un petit cercle entre la mère et ses
 * filles. La contrainte s'y lit en lettres (XT, X, T), jamais par la
 * couleur seule. Le recouvrement partiel n'a pas de lettre, comme dans
 * la notation Merise ; son nom accessible le dit en toutes lettres.
 */
export function SpecializationNode({ data, selected }: NodeProps<SpecializationFlowNode>) {
  useLanguage()
  return (
    <div
      className={`flex size-11 items-center justify-center rounded-full border bg-surface font-mono text-xs font-semibold text-ink shadow-soft ${
        selected
          ? 'border-mark ring-3 ring-mark/45 ring-offset-2 ring-offset-canvas'
          : 'border-line-strong'
      }`}
      aria-hidden="true"
    >
      {data.label}
      {ANCHOR_SIDES.map((side) => (
        <Handle
          key={side}
          id={side}
          type="source"
          position={SIDE_POSITIONS[side]}
          style={HIDDEN_HANDLE}
          isConnectable={false}
        />
      ))}
    </div>
  )
}
