import { useId } from 'react'
import type { ReactNode } from 'react'
import { Select } from './ui/Select'

/** Valeur de la liste qui éteint le réglage. */
export const NAMING_OFF = 'off'

interface NamingChoiceProps {
  label: string
  /** Valeur choisie, ou NAMING_OFF. */
  value: string
  options: readonly { value: string; label: string }[]
  onChange: (value: string) => void
  /** Précision sous la liste (un aperçu, une règle). */
  hint?: ReactNode
}

/**
 * Un réglage de nommage dont les choix s'excluent (place_id ou id_place) :
 * une liste plutôt que des cases, pour qu'on ne puisse pas en cocher deux.
 */
export function NamingChoice({ label, value, options, onChange, hint }: NamingChoiceProps) {
  const id = useId()
  const hintId = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-ink">{label}</label>
      <Select
        id={id}
        value={value}
        onValueChange={onChange}
        aria-describedby={hint ? hintId : undefined}
        className="min-w-0 rounded-lg border border-line-strong bg-surface px-1.5 py-1 text-xs"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </Select>
      {hint && <div id={hintId} className="text-xs text-ink-soft">{hint}</div>}
    </div>
  )
}
