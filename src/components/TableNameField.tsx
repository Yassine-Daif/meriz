import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useContext, useId } from 'react'
import { ConventionsControlContext } from './conventionsControl'
import type { Dispatch } from 'react'
import type { Mcd } from '../model/mcd'
import type { McdAction } from '../model/mcdReducer'
import { computedTableName, conventionsOf } from '../model/conventions'

interface TableNameFieldProps {
  mcd: Mcd
  ownerId: string
  ownerName: string
  dispatch: Dispatch<McdAction>
}

/**
 * Nom de la table d'une entité ou d'une association, quand la convention
 * « Nom de table au choix » est active. Vide : le nom calculé, affiché
 * en indication.
 */
export function TableNameField({ mcd, ownerId, ownerName, dispatch }: TableNameFieldProps) {
  useLanguage()
  const id = useId()
  const hintId = useId()
  const { canEdit } = useContext(ConventionsControlContext)
  const conventions = conventionsOf(mcd)
  if (!conventions.customTableNames) return null
  const computed = computedTableName(mcd, ownerId, ownerName).trim()
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-ink-soft">{t("Nom de la table")}</label>
      <input
        id={id}
        type="text"
        value={conventions.tableNames?.[ownerId] ?? ''}
        placeholder={computed}
        aria-describedby={hintId}
        disabled={!canEdit}
        onChange={(event) => dispatch({ type: 'SET_TABLE_NAME', ownerId, name: event.target.value })}
        className="mt-0.5 w-full rounded-lg border border-line-strong px-2 py-1 text-sm"
      />
      <p id={hintId} className="mt-0.5 text-xs text-ink-soft">
        {computed === '' ? t("Facultatif. Vide : le nom de l'élément.") : t("Facultatif. Vide : « {0} ».", [computed])}
      </p>
    </div>
  )
}
