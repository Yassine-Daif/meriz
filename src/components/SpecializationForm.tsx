import { useId, useRef, useState } from 'react'
import type { Dispatch } from 'react'
import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import type { Mcd, Specialization, SpecializationCoverage, SpecializationDisjunction } from '../model/mcd'
import type { McdAction } from '../model/mcdReducer'
import { constraintLabel, findEntity, specializationOfChild } from '../model/queries'
import { Select } from './ui/Select'

interface SpecializationFormProps {
  mcd: Mcd
  specialization: Specialization
  dispatch: Dispatch<McdAction>
}

const control = 'rounded-lg border border-line-strong bg-surface px-1.5 py-1 text-xs'
const smallButton =
  'shrink-0 rounded-lg border border-line-strong bg-surface px-2 py-1 text-xs hover:bg-shell disabled:cursor-not-allowed disabled:opacity-50'

/**
 * Formulaire d'une spécialisation : ses deux contraintes, ses filles.
 * La mère se choisit à la création, depuis le formulaire de l'entité.
 */
export function SpecializationForm({ mcd, specialization, dispatch }: SpecializationFormProps) {
  useLanguage()
  const coverageId = useId()
  const disjunctionId = useId()
  const childSelectId = useId()
  const childSelectRef = useRef<HTMLButtonElement>(null)
  const [childId, setChildId] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const name = (id: string) => findEntity(mcd, id)?.name ?? t("(entité supprimée)")
  const parentName = name(specialization.parentId)
  const label = constraintLabel(specialization)

  // Seules les entités libres peuvent devenir filles : ni la mère, ni une fille d'ailleurs.
  const candidates = mcd.entities.filter(
    (entity) => entity.id !== specialization.parentId && !specializationOfChild(mcd, entity.id),
  )

  const setConstraint = (coverage: SpecializationCoverage, disjunction: SpecializationDisjunction) =>
    dispatch({ type: 'SET_SPECIALIZATION_CONSTRAINT', id: specialization.id, coverage, disjunction })

  const attach = () => {
    const entity = findEntity(mcd, childId)
    if (!entity) return
    dispatch({ type: 'ATTACH_SPECIALIZATION_CHILD', id: specialization.id, entityId: entity.id })
    setChildId('')
    setAnnouncement(t("{0} est maintenant fille de {1}. Elle hérite de son identifiant.", [entity.name, parentName]))
    childSelectRef.current?.focus()
  }

  const detach = (entityId: string) => {
    dispatch({ type: 'DETACH_SPECIALIZATION_CHILD', id: specialization.id, entityId })
    setAnnouncement(t("{0} n'est plus fille de {1}.", [name(entityId), parentName]))
    childSelectRef.current?.focus()
  }

  return (
    <form onSubmit={(event) => event.preventDefault()} className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold">{t("Spécialisation de {0}", [parentName])}</h2>
      <p className="text-xs text-ink-soft">
        {label === ''
          ? t("Notation : aucune lettre, recouvrement partiel.")
          : t("Notation : {0}.", [label])}
      </p>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
        <label htmlFor={disjunctionId} className="text-xs font-medium text-ink-soft">{t("Disjonction")}</label>
        <Select
          id={disjunctionId}
          value={specialization.disjunction}
          onValueChange={(value) => setConstraint(specialization.coverage, value === 'recouvrement' ? 'recouvrement' : 'exclusive')}
          className={control}
        >
          <option value="exclusive">{t("Exclusive")}</option>
          <option value="recouvrement">{t("Avec recouvrement")}</option>
        </Select>
        <label htmlFor={coverageId} className="text-xs font-medium text-ink-soft">{t("Couverture")}</label>
        <Select
          id={coverageId}
          value={specialization.coverage}
          onValueChange={(value) => setConstraint(value === 'totale' ? 'totale' : 'partielle', specialization.disjunction)}
          className={control}
        >
          <option value="partielle">{t("Partielle")}</option>
          <option value="totale">{t("Totale")}</option>
        </Select>
      </div>

      <fieldset className="flex min-w-0 flex-col gap-1.5">
        <legend className="text-xs font-medium text-ink-soft">{t("Filles")}</legend>
        {specialization.childIds.length === 0 ? (
          <p className="text-xs text-ink-soft">{t("Aucune fille pour l'instant.")}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {specialization.childIds.map((id) => (
              <li key={id} className="flex min-w-0 items-center justify-between gap-2 text-sm">
                <span className="truncate">{name(id)}</span>
                <button
                  type="button"
                  onClick={() => detach(id)}
                  aria-label={t("Détacher {0} de la spécialisation", [name(id)])}
                  className={smallButton}
                >
                  {t("Détacher")}
                </button>
              </li>
            ))}
          </ul>
        )}
        {candidates.length === 0 ? (
          <p className="text-xs text-ink-soft">{t("Aucune entité libre à rattacher.")}</p>
        ) : (
          <div className="flex min-w-0 items-center gap-2">
            <label htmlFor={childSelectId} className="sr-only">
              {t("Entité à rattacher comme fille de {0}", [parentName])}
            </label>
            <Select
              id={childSelectId}
              ref={childSelectRef}
              value={childId}
              onValueChange={(value) => setChildId(value)}
              className={`min-w-0 flex-1 ${control}`}
            >
              <option value="">{t("Choisir une entité")}</option>
              {candidates.map((entity) => (
                <option key={entity.id} value={entity.id}>{entity.name}</option>
              ))}
            </Select>
            <button type="button" onClick={attach} disabled={childId === ''} className={smallButton}>
              {t("Rattacher")}
            </button>
          </div>
        )}
        <p role="status" aria-live="polite" className="text-xs text-ink-soft">
          {announcement}
        </p>
      </fieldset>

      <button
        type="button"
        onClick={() => dispatch({ type: 'DELETE_SPECIALIZATION', id: specialization.id })}
        className={`${smallButton} self-start`}
      >
        {t("Supprimer la spécialisation")}
      </button>
    </form>
  )
}
