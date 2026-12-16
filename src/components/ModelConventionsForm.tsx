import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useContext, useId } from 'react'
import type { Dispatch } from 'react'
import type { Mcd, ModelConventions } from '../model/mcd'
import type { McdAction } from '../model/mcdReducer'
import { conventionsOf } from '../model/conventions'
import { ConventionsControlContext } from './conventionsControl'
import { ConventionsPresetBar } from './ConventionsPresetBar'
import { ConventionsFields } from './ConventionsFields'
import { Button } from './ui/Button'

interface ModelConventionsFormProps {
  mcd: Mcd
  dispatch: Dispatch<McdAction>
}

/**
 * Conventions du modèle, pour tout le document. Merise classique par
 * défaut ; le style Souple accueille les habitudes venues d'UML et du
 * relationnel (`id` dans chaque table, tables au pluriel, place_id).
 * Chaque règle reste réglable à part, rangée dans un groupe repliable.
 */
export function ModelConventionsForm({ mcd, dispatch }: ModelConventionsFormProps) {
  useLanguage()
  const headingId = useId()
  const control = useContext(ConventionsControlContext)
  const conventions = conventionsOf(mcd)
  const set = (next: ModelConventions) => dispatch({ type: 'SET_CONVENTIONS', conventions: next })

  return (
    <section aria-labelledby={headingId} className="mt-4 flex flex-col gap-3 border-t border-line pt-3">
      <div>
        <h2 id={headingId} className="text-sm font-semibold">{t("Conventions du modèle")}</h2>
        <p className="text-xs text-ink-soft">
          {t("Pour tout le document, et pour chaque élève qui ouvre un sujet fait ici.")}
        </p>
        {control.shared && <p className="text-xs text-ink-soft">{t("Partagées avec tous ceux qui travaillent sur ce fichier.")}</p>}
        {!control.canEdit && !control.readOnly && (
          <p className="text-xs font-medium text-ink">
            {control.imposed ? t("Réglages imposés par votre professeur.") : t("Seul le propriétaire du fichier change les conventions.")}</p>
        )}
        {control.changedLater && <p role="status" className="text-xs text-ink">{t("Votre professeur a modifié les conventions : elles s'appliqueront à la réouverture.")}</p>}
        {control.onOpenHistory && control.historyCount > 0 && (
          <Button size="sm" variant="ghost" className="mt-1" onClick={control.onOpenHistory}>
            {t("Historique ({0})", [String(control.historyCount)])}</Button>
        )}
      </div>
      <ConventionsPresetBar
        conventions={conventions}
        canEdit={control.canEdit}
        onApply={(rules) => set({
          ...rules,
          ...(conventions.tableNames ? { tableNames: conventions.tableNames } : {}),
          ...(conventions.keyNames ? { keyNames: conventions.keyNames } : {}),
        })}
      />
      <ConventionsFields conventions={conventions} onChange={set} mcd={mcd} disabled={!control.canEdit} />
    </section>
  )
}
