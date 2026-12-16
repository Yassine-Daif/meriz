import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import type { Dispatch, ReactNode } from 'react'
import type { Mcd } from '../model/mcd'
import type { McdAction } from '../model/mcdReducer'
import { findAssociation, findEntity, findLeg, findSpecialization } from '../model/queries'
import type { CanvasSelection } from '../canvas/selection'
import { EntityForm } from './EntityForm'
import { AssociationForm } from './AssociationForm'
import { LegForm } from './LegForm'
import { SpecializationForm } from './SpecializationForm'
import { ModelConventionsForm } from './ModelConventionsForm'

interface InspectorProps {
  mcd: Mcd
  selection: CanvasSelection
  dispatch: Dispatch<McdAction>
  /** Consultation seule : les champs s'affichent, désactivés. */
  readOnly?: boolean
  /** Sélectionne un nœud du canvas, même tout juste créé (une spécialisation). */
  onSelectNode?: (nodeId: string) => void
}

/**
 * Panneau d'inspection : édite l'élément sélectionné dans le canvas
 * quand la sélection compte exactement un élément.
 */
export function Inspector({ mcd, selection, dispatch, readOnly = false, onSelectNode }: InspectorProps) {
  useLanguage()
  const selectedCount = selection.nodeIds.size + selection.edgeIds.size

  // Sans sélection : l'invitation à choisir un élément, puis les
  // conventions du document.
  let content: ReactNode = (
    <>
      <p className="text-sm text-ink-soft">
        {t("Sélectionnez une entité, une association, une patte ou une spécialisation pour ")}{readOnly ? t("voir son détail") : t("l'éditer")}.
      </p>
      <ModelConventionsForm mcd={mcd} dispatch={dispatch} />
    </>
  )
  if (selectedCount > 1) {
    content = (
      <p className="text-sm text-ink-soft">
        {selectedCount} {t(" éléments sélectionnés.")}{' '}
        {readOnly
          ? t("Sélectionnez un seul élément pour voir son détail.")
          : t("Déplacez-les ensemble, ou Suppr pour tout supprimer. Sélectionnez un seul élément pour l'éditer.")}
      </p>
    )
  }

  if (selectedCount === 1) {
    const nodeId = [...selection.nodeIds][0]
    const edgeId = [...selection.edgeIds][0]
    if (nodeId !== undefined) {
      const entity = findEntity(mcd, nodeId)
      const association = findAssociation(mcd, nodeId)
      const specialization = findSpecialization(mcd, nodeId)
      if (entity) {
        content = <EntityForm mcd={mcd} entity={entity} dispatch={dispatch} onSelectNode={onSelectNode} />
      } else if (specialization) {
        content = <SpecializationForm key={specialization.id} mcd={mcd} specialization={specialization} dispatch={dispatch} />
      } else if (association) {
        content = <AssociationForm mcd={mcd} association={association} dispatch={dispatch} />
      }
    } else if (edgeId !== undefined) {
      const found = findLeg(mcd, edgeId)
      if (found) {
        content = (
          <LegForm mcd={mcd} association={found.association} leg={found.leg} dispatch={dispatch} />
        )
      }
    }
  }

  // En consultation, un fieldset désactivé neutralise d'un seul attribut
  // tous les champs et boutons du formulaire affiché.
  return (
    <section aria-label={t("Inspecteur")} className="border-b border-line p-3">
      {readOnly ? (
        <fieldset disabled className="min-w-0 border-0 p-0">
          {content}
        </fieldset>
      ) : (
        content
      )}
    </section>
  )
}
