import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import { useId } from 'react'
import type { Dispatch } from 'react'
import type { Entity, Mcd } from '../model/mcd'
import type { McdAction } from '../model/mcdReducer'
import { findEntity, resolveAttributes, specializationOfChild, specializationsOf, unplacedProperties } from '../model/queries'
import { newId } from '../lib/id'
import { AttributesEditor } from './AttributesEditor'
import { TableNameField } from './TableNameField'
import { KeyNameField } from './KeyNameField'

interface EntityFormProps {
  mcd: Mcd
  entity: Entity
  dispatch: Dispatch<McdAction>
  /** Sélectionne un nœud du canvas, ici le symbole d'une spécialisation. */
  onSelectNode?: (nodeId: string) => void
}

/** Formulaire d'édition d'une entité : nom et attributs. */
export function EntityForm({ mcd, entity, dispatch, onSelectNode }: EntityFormProps) {
  useLanguage()
  const nameId = useId()
  const parentSpecialization = specializationOfChild(mcd, entity.id)
  const ownSpecializations = specializationsOf(mcd).filter((s) => s.parentId === entity.id)
  const specialize = () => {
    const id = newId()
    dispatch({ type: 'ADD_SPECIALIZATION', id, parentId: entity.id })
    onSelectNode?.(id)
  }
  return (
    <form onSubmit={(event) => event.preventDefault()} className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold">{t("Entité")}</h2>
      <div>
        <label htmlFor={nameId} className="block text-xs font-medium text-ink-soft">
          {t("Nom")}</label>
        <input
          id={nameId}
          type="text"
          value={entity.name}
          onChange={(event) =>
            dispatch({ type: 'RENAME_ENTITY', id: entity.id, name: event.target.value })
          }
          className="mt-0.5 w-full rounded-lg border border-line-strong px-2 py-1 text-sm"
        />
      </div>
      <TableNameField mcd={mcd} ownerId={entity.id} ownerName={entity.name} dispatch={dispatch} />
      <KeyNameField mcd={mcd} entity={entity} dispatch={dispatch} />
      {parentSpecialization && (
        <p className="text-xs text-ink-soft">
          {t("Fille de {0} : elle hérite de ses attributs et de son identifiant.", [findEntity(mcd, parentSpecialization.parentId)?.name ?? ''])}
        </p>
      )}
      <AttributesEditor
        attributes={resolveAttributes(mcd, entity.attributes)}
        unplaced={unplacedProperties(mcd)}
        allowIdentifier
        onAdd={() => dispatch({ type: 'ADD_ATTRIBUTE', ownerId: entity.id })}
        onPlace={(propertyId) =>
          dispatch({ type: 'PLACE_PROPERTY', ownerId: entity.id, propertyId })
        }
        onRename={(propertyId, name) =>
          dispatch({ type: 'UPDATE_PROPERTY', propertyId, patch: { name } })
        }
        onChangeType={(propertyId, type) =>
          dispatch({ type: 'UPDATE_PROPERTY', propertyId, patch: { type } })
        }
        onToggleIdentifier={(propertyId, isIdentifier) =>
          dispatch({
            type: 'SET_ATTRIBUTE_IDENTIFIER',
            entityId: entity.id,
            propertyId,
            isIdentifier,
          })
        }
        onRemove={(propertyId) =>
          dispatch({ type: 'REMOVE_ATTRIBUTE', ownerId: entity.id, propertyId })
        }
      />
      <div className="flex flex-wrap gap-2">
        {ownSpecializations.map((specialization) => (
          <button
            key={specialization.id}
            type="button"
            onClick={() => onSelectNode?.(specialization.id)}
            className="rounded-lg border border-line-strong bg-surface px-2 py-1 text-xs hover:bg-shell"
          >
            {t("Modifier la spécialisation")}
          </button>
        ))}
        <button
          type="button"
          onClick={specialize}
          className="rounded-lg border border-line-strong bg-surface px-2 py-1 text-xs hover:bg-shell"
        >
          {t("Spécialiser cette entité")}
        </button>
      </div>
    </form>
  )
}
