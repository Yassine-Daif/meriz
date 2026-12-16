import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useMemo } from 'react'
import type { Mcd } from '../model/mcd'
import { mcdToMld } from '../model/mld'
import { conventionsOf, formatForeignKey } from '../model/conventions'

/**
 * Aperçu d'une clé étrangère avec les conventions en cours : la première
 * clé du vrai modèle (people.place_id → places.id), ou un exemple tant
 * que le modèle n'en a pas.
 */
export function ForeignKeyPreview({ mcd }: { mcd: Mcd }) {
  useLanguage()
  const sample = useMemo(() => {
    for (const table of mcdToMld(mcd)) {
      const column = table.columns.find((candidate) => candidate.references)
      if (column?.references) return `${table.name}.${column.name} → ${column.references.tableName}.${column.references.columnName}`
    }
    return null
  }, [mcd])
  const format = conventionsOf(mcd).foreignKeyFormat
  if (!sample && !format) return null
  const example = `people.${format ? formatForeignKey(format, 'place', 'id') : ''} → places.id`
  return (
    <p>
      {sample ? t("Dans ce modèle :") : t("Exemple :")}{' '}
      <span className="font-mono text-ink">{sample ?? example}</span>
    </p>
  )
}
