import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import { useId } from 'react'
import type { Dispatch } from 'react'
import type { Association, Mcd } from '../model/mcd'
import type { McdAction } from '../model/mcdReducer'
import { resolveAttributes, unplacedProperties } from '../model/queries'
import { AttributesEditor } from './AttributesEditor'
import { CifEditor } from './CifEditor'
import { LegConnector } from './LegConnector'
import { TableNameField } from './TableNameField'

interface AssociationFormProps {
  mcd: Mcd
  association: Association
  dispatch: Dispatch<McdAction>
}

/**
 * Formulaire d'édition d'une association : nom, pattes, attributs portés,
 * et CIF dès trois pattes.
 * L'option identifiant n'est jamais proposée ici (invariant du modèle).
 */
export function AssociationForm({ mcd, association, dispatch }: AssociationFormProps) {
  useLanguage()
  const nameId = useId()
  return (
    <form onSubmit={(event) => event.preventDefault()} className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold">{t("Association")}</h2>
      <div>
        <label htmlFor={nameId} className="block text-xs font-medium text-ink-soft">
          {t("Nom")}</label>
        <input
          id={nameId}
          type="text"
          value={association.name}
          onChange={(event) =>
            dispatch({ type: 'RENAME_ASSOCIATION', id: association.id, name: event.target.value })
          }
          className="mt-0.5 w-full rounded-lg border border-line-strong px-2 py-1 text-sm"
        />
      </div>
      <TableNameField mcd={mcd} ownerId={association.id} ownerName={association.name} dispatch={dispatch} />
      {/* key : liste et annonce repartent à zéro d'une association à l'autre. */}
      <LegConnector key={association.id} mcd={mcd} association={association} dispatch={dispatch} />
      <AttributesEditor
        attributes={resolveAttributes(mcd, association.attributes)}
        unplaced={unplacedProperties(mcd)}
        allowIdentifier={false}
        onAdd={() => dispatch({ type: 'ADD_ATTRIBUTE', ownerId: association.id })}
        onPlace={(propertyId) =>
          dispatch({ type: 'PLACE_PROPERTY', ownerId: association.id, propertyId })
        }
        onRename={(propertyId, name) =>
          dispatch({ type: 'UPDATE_PROPERTY', propertyId, patch: { name } })
        }
        onChangeType={(propertyId, type) =>
          dispatch({ type: 'UPDATE_PROPERTY', propertyId, patch: { type } })
        }
        onRemove={(propertyId) =>
          dispatch({ type: 'REMOVE_ATTRIBUTE', ownerId: association.id, propertyId })
        }
      />
      {/* Une CIF déjà posée reste visible sous trois pattes, pour pouvoir la retirer. */}
      {(association.legs.length >= 3 || (association.cifs?.length ?? 0) > 0) && (
        <CifEditor key={`cif-${association.id}`} mcd={mcd} association={association} dispatch={dispatch} />
      )}
    </form>
  )
}
