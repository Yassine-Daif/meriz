import { useId } from 'react'
import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import type { InheritanceStrategy } from '../model/mpd'
import { INHERITANCE_STRATEGIES } from '../model/mpd'
import { Select } from './ui/Select'

const LABELS: Record<InheritanceStrategy, () => string> = {
  'subtype-tables': () => t("Une table par fille, clé héritée"),
  'single-table': () => t("Une table unique, avec discriminant"),
  'push-down': () => t("Attributs de la mère poussés dans les filles"),
}

interface InheritanceStrategyControlProps {
  strategy: InheritanceStrategy
  onChange: (strategy: InheritanceStrategy) => void
  readOnly?: boolean
}

/**
 * Choix du passage au MLD des spécialisations, pour tout le document.
 * Comme le dialecte SQL, c'est un réglage de génération : le MCD ne
 * change pas, seules les tables dérivées suivent.
 */
export function InheritanceStrategyControl({ strategy, onChange, readOnly = false }: InheritanceStrategyControlProps) {
  useLanguage()
  const id = useId()
  return (
    <div className="flex min-w-0 items-center gap-2">
      <label htmlFor={id} className="text-xs font-medium text-ink-soft">
        {t("Héritage")}
      </label>
      <Select
        id={id}
        value={strategy}
        disabled={readOnly}
        onValueChange={(value) => {
          const next = INHERITANCE_STRATEGIES.find((candidate) => candidate === value)
          if (next) onChange(next)
        }}
        className="min-w-0 rounded-lg border border-line-strong bg-surface px-1.5 py-1 text-xs"
      >
        {INHERITANCE_STRATEGIES.map((candidate) => (
          <option key={candidate} value={candidate}>
            {LABELS[candidate]()}
          </option>
        ))}
      </Select>
    </div>
  )
}
