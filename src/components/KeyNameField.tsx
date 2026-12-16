import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useContext, useId } from 'react'
import { ConventionsControlContext } from './conventionsControl'
import type { Dispatch } from 'react'
import type { Entity, Mcd } from '../model/mcd'
import type { McdAction } from '../model/mcdReducer'
import { computedKeyName, conventionsOf, formatForeignKey } from '../model/conventions'
import { resolveAttributes } from '../model/queries'

interface KeyNameFieldProps {
  mcd: Mcd
  entity: Entity
  dispatch: Dispatch<McdAction>
}

/**
 * Nom d'une entité dans les clés étrangères qui la visent, quand un
 * format de clé est choisi. Vide : le nom calculé (au singulier si la
 * règle est active), affiché avec la clé qu'il donne.
 */
export function KeyNameField({ mcd, entity, dispatch }: KeyNameFieldProps) {
  useLanguage()
  const id = useId()
  const hintId = useId()
  const { canEdit } = useContext(ConventionsControlContext)
  const conventions = conventionsOf(mcd)
  const format = conventions.foreignKeyFormat
  if (!format) return null
  const computed = computedKeyName(mcd, entity.name)
  const chosen = conventions.keyNames?.[entity.id] ?? ''
  const identifier = resolveAttributes(mcd, entity.attributes).find((attribute) => attribute.isIdentifier)?.name ?? 'id'
  const key = formatForeignKey(format, chosen.trim() || computed || entity.name, identifier)
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-ink-soft">{t("Nom dans les clés étrangères")}</label>
      <input
        id={id}
        type="text"
        value={chosen}
        placeholder={computed}
        aria-describedby={hintId}
        disabled={!canEdit}
        onChange={(event) => dispatch({ type: 'SET_KEY_NAME', entityId: entity.id, name: event.target.value })}
        className="mt-0.5 w-full rounded-lg border border-line-strong px-2 py-1 text-sm"
      />
      <p id={hintId} className="mt-0.5 text-xs text-ink-soft">
        {t("Facultatif. Vide : « {0} ». Clé produite : {1}.", [computed, key])}
      </p>
    </div>
  )
}
