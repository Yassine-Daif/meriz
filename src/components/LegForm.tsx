import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import { useId } from 'react'
import type { Dispatch } from 'react'
import type { Association, Cardinality, Leg, Mcd } from '../model/mcd'
import type { McdAction } from '../model/mcdReducer'
import { findEntity } from '../model/queries'

// Les quatre seules cardinalités valides en Merise.
const CARDINALITY_OPTIONS: readonly Cardinality[] = [
  { min: 0, max: 1 },
  { min: 1, max: 1 },
  { min: 0, max: 'n' },
  { min: 1, max: 'n' },
]

interface LegFormProps {
  mcd: Mcd
  association: Association
  leg: Leg
  dispatch: Dispatch<McdAction>
}

/** Formulaire d'édition d'une patte : cardinalité, rôle, identification relative. */
export function LegForm({ mcd, association, leg, dispatch }: LegFormProps) {
  useLanguage()
  const roleId = useId()
  const radioName = useId()
  const relativeHelpId = useId()
  const entity = findEntity(mcd, leg.entityId)

  return (
    <form onSubmit={(event) => event.preventDefault()} className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold">{t("Patte")}</h2>
      <p className="text-xs text-ink-soft">
        {association.name} → {entity ? entity.name : t("entité inexistante")}
      </p>

      <fieldset>
        <legend className="text-xs font-medium text-ink-soft">{t("Cardinalité")}</legend>
        <div className="mt-1 flex gap-1">
          {CARDINALITY_OPTIONS.map((option) => {
            const label = `${option.min},${option.max}`
            const checked =
              leg.cardinality.min === option.min && leg.cardinality.max === option.max
            return (
              <label
                key={label}
                className={`relative flex-1 cursor-pointer rounded-lg border px-2 py-1 text-center text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus ${
                  checked ? 'border-accent bg-accent-soft font-semibold' : 'border-line-strong'
                }`}
              >
                <input
                  type="radio"
                  name={radioName}
                  value={label}
                  checked={checked}
                  onChange={() =>
                    dispatch({ type: 'SET_LEG_CARDINALITY', legId: leg.id, cardinality: option })
                  }
                  className="sr-only"
                />
                {label}
              </label>
            )
          })}
        </div>
      </fieldset>

      <div>
        <label htmlFor={roleId} className="block text-xs font-medium text-ink-soft">
          {t("Rôle")}</label>
        <input
          id={roleId}
          type="text"
          value={leg.role ?? ''}
          onChange={(event) =>
            dispatch({
              type: 'SET_LEG_ROLE',
              legId: leg.id,
              // Rôle effacé → champ optionnel absent du modèle.
              role: event.target.value === '' ? undefined : event.target.value,
            })
          }
          className="mt-0.5 w-full rounded-lg border border-line-strong px-2 py-1 text-sm"
        />
        <p className="mt-0.5 text-xs text-ink-soft">
          {t("Utile quand plusieurs pattes visent la même entité.")}</p>
      </div>

      <div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={leg.relative === true}
            aria-describedby={relativeHelpId}
            onChange={(event) =>
              dispatch({ type: 'SET_LEG_RELATIVE', legId: leg.id, relative: event.target.checked })
            }
          />
          {t("Identification relative")}</label>
        <p id={relativeHelpId} className="mt-0.5 text-xs text-ink-soft">
          {t("L'entité de cette patte est identifiée par l'entité en face plus son propre identifiant. La patte est alors 1,1.")}</p>
      </div>
    </form>
  )
}
