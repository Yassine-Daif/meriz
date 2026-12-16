import { useId, useState } from 'react'
import type { Dispatch } from 'react'
import { t } from '../i18n/runtime'
import { newId } from '../lib/id'
import { useLanguage } from '../lib/useLanguage'
import { cifLabel, legLabel } from '../model/cif'
import type { Association, FunctionalConstraint, Mcd } from '../model/mcd'
import type { McdAction } from '../model/mcdReducer'
import { Select } from './ui/Select'

const control = 'rounded-lg border border-line-strong bg-surface px-1.5 py-1 text-xs'
const smallButton =
  'shrink-0 rounded-lg border border-line-strong bg-surface px-2 py-1 text-xs hover:bg-shell disabled:cursor-not-allowed disabled:opacity-50'

interface CifEditorProps {
  mcd: Mcd
  association: Association
  dispatch: Dispatch<McdAction>
}

/**
 * Les CIF d'une association d'au moins trois pattes : une cible, des
 * sources qui la déterminent. Chaque CIF se lit en clair et s'édite au
 * clavier ; ajout et retrait sont annoncés.
 */
export function CifEditor({ mcd, association, dispatch }: CifEditorProps) {
  useLanguage()
  const helpId = useId()
  const [announcement, setAnnouncement] = useState('')
  const legs = association.legs
  const cifs = association.cifs ?? []

  const add = () => {
    const target = legs[legs.length - 1]!
    const cif: FunctionalConstraint = { id: newId(), targetLegId: target.id, sourceLegIds: legs.slice(0, -1).map((leg) => leg.id) }
    dispatch({ type: 'ADD_CIF', associationId: association.id, ...cif })
    setAnnouncement(t("CIF ajoutée : {0}.", [cifLabel(mcd, association, cif)]))
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-xs font-medium text-ink-soft">{t("Contraintes d'intégrité fonctionnelle (CIF)")}</legend>
      <p id={helpId} className="text-xs text-ink-soft">
        {t("Les sources déterminent la cible : pour une occurrence de chaque source, au plus une occurrence de la cible.")}
      </p>
      {cifs.map((cif, index) => (
        <CifRow
          key={cif.id}
          mcd={mcd}
          association={association}
          cif={cif}
          number={index + 1}
          helpId={helpId}
          dispatch={dispatch}
          onRemove={() => {
            dispatch({ type: 'DELETE_CIF', associationId: association.id, id: cif.id })
            setAnnouncement(t("CIF retirée : {0}.", [cifLabel(mcd, association, cif)]))
          }}
        />
      ))}
      <button type="button" onClick={add} disabled={legs.length < 3} className={`${smallButton} self-start`}>
        {t("Ajouter une CIF")}
      </button>
      <p role="status" aria-live="polite" className="text-xs text-ink-soft">
        {announcement}
      </p>
    </fieldset>
  )
}

interface CifRowProps {
  mcd: Mcd
  association: Association
  cif: FunctionalConstraint
  number: number
  helpId: string
  dispatch: Dispatch<McdAction>
  onRemove: () => void
}

function CifRow({ mcd, association, cif, number, helpId, dispatch, onRemove }: CifRowProps) {
  useLanguage()
  const targetId = useId()
  const set = (targetLegId: string, sourceLegIds: string[]) =>
    dispatch({ type: 'SET_CIF', associationId: association.id, id: cif.id, targetLegId, sourceLegIds })
  const others = association.legs.filter((leg) => leg.id !== cif.targetLegId)

  return (
    <fieldset aria-describedby={helpId} className="flex flex-col gap-1.5 rounded-lg border border-line p-2">
      <legend className="px-1 text-xs font-medium">{t("CIF {0} : {1}", [number, cifLabel(mcd, association, cif)])}</legend>
      <div className="flex min-w-0 items-center gap-2">
        <label htmlFor={targetId} className="shrink-0 text-xs text-ink-soft">
          {t("Cible")}
        </label>
        <Select
          id={targetId}
          value={cif.targetLegId}
          // Nouvelle cible : par défaut, toutes les autres pattes la déterminent.
          onValueChange={(value) => set(value, association.legs.filter((leg) => leg.id !== value).map((leg) => leg.id))}
          className={`min-w-0 flex-1 ${control}`}
        >
          {association.legs.map((leg) => (
            <option key={leg.id} value={leg.id}>{legLabel(mcd, leg)}</option>
          ))}
        </Select>
      </div>
      <fieldset>
        <legend className="text-xs text-ink-soft">{t("Sources")}</legend>
        <ul className="mt-0.5 flex flex-col gap-0.5">
          {others.map((leg) => {
            const checked = cif.sourceLegIds.includes(leg.id)
            // La dernière source ne se décoche pas : une CIF en garde au moins une.
            const last = checked && cif.sourceLegIds.length === 1
            return (
              <li key={leg.id}>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={last}
                    onChange={(event) =>
                      set(
                        cif.targetLegId,
                        event.target.checked
                          ? others.filter((l) => l.id === leg.id || cif.sourceLegIds.includes(l.id)).map((l) => l.id)
                          : cif.sourceLegIds.filter((id) => id !== leg.id),
                      )
                    }
                  />
                  {legLabel(mcd, leg)}
                </label>
              </li>
            )
          })}
        </ul>
      </fieldset>
      <button type="button" onClick={onRemove} className={`${smallButton} self-start`}>
        {t("Retirer la CIF {0}", [number])}
      </button>
    </fieldset>
  )
}
