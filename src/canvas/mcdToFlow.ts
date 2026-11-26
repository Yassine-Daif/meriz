import { t } from "../i18n/runtime"
import type { Edge, Node } from '@xyflow/react'
import type { Association, Cardinality, Entity, Mcd, Specialization } from '../model/mcd'
import type { McdLayout } from '../model/layout'
import { cifLabel } from '../model/cif'
import { constraintLabel, resolveAttributes, specializationsOf } from '../model/queries'
import type { ResolvedAttribute } from '../model/queries'

/**
 * Types React Flow dérivés du modèle. Le `data` des nœuds est une vue
 * calculée à chaque rendu (références résolues vers le dictionnaire) :
 * la source de vérité reste le Mcd.
 */
export type EntityFlowNode = Node<
  { entity: Entity; attributes: ResolvedAttribute[] },
  'entity'
>
export type AssociationFlowNode = Node<
  {
    association: Association
    attributes: ResolvedAttribute[]
    /** Les CIF en toutes lettres : « Produit, Magasin → Fournisseur ». */
    cifs: string[]
  },
  'association'
>
export type SpecializationFlowNode = Node<
  { specialization: Specialization; label: string },
  'specialization'
>
export type McdFlowNode = EntityFlowNode | AssociationFlowNode | SpecializationFlowNode
/** Trait du symbole de spécialisation vers la mère (flèche) ou vers une fille. */
export type InheritanceFlowEdge = Edge<{ toParent: boolean }, 'inheritance'>
export type McdFlowEdge = LegFlowEdge | InheritanceFlowEdge
export type LegFlowEdge = Edge<
  {
    cardinality: Cardinality
    role?: string
    /** Patte d'identification relative, notée (R) après la cardinalité. */
    relative?: boolean
    /** Patte cible d'une CIF, notée « CIF » après la cardinalité. */
    cif?: boolean
    /** Position choisie de l'étiquette (layout), sinon défaut sur la ligne. */
    labelPosition?: { x: number; y: number }
  },
  'leg'
>

const FALLBACK_POSITION = { x: 0, y: 0 }

/** Phrase lue par un lecteur d'écran : la contrainte en toutes lettres. */
export function specializationAriaLabel(mcd: Mcd, specialization: Specialization): string {
  const name = (id: string) => mcd.entities.find((e) => e.id === id)?.name ?? id
  const disjunction = specialization.disjunction === 'exclusive' ? t("exclusive") : t("avec recouvrement")
  const coverage = specialization.coverage === 'totale' ? t("totale") : t("partielle")
  const children = specialization.childIds.map(name).join(', ')
  return t("Spécialisation de {0}, {1} et {2}, filles : {3}", [name(specialization.parentId), disjunction, coverage, children || t("aucune")])
}

/**
 * Transformation pure : Mcd + McdLayout → nœuds et liens React Flow.
 * Une entité et une association sont des nœuds, une patte est un lien.
 *
 * Aucun côté d'accroche n'est posé ici : il dépend des tailles mesurées et
 * des positions vivantes, donc il se choisit dans le canevas, à chaque
 * image, par `anchors.ts`. Le modèle n'a pas à connaître la géométrie.
 */
export function mcdToFlow(
  mcd: Mcd,
  layout: McdLayout,
): { nodes: McdFlowNode[]; edges: McdFlowEdge[] } {
  const nodes: McdFlowNode[] = [
    ...mcd.entities.map(
      (entity): EntityFlowNode => ({
        id: entity.id,
        type: 'entity',
        position: layout[entity.id] ?? FALLBACK_POSITION,
        data: { entity, attributes: resolveAttributes(mcd, entity.attributes) },
        ariaLabel: t("Entité {0}", [entity.name]),
      }),
    ),
    ...mcd.associations.map((association): AssociationFlowNode => {
      const cifs = (association.cifs ?? []).map((cif) => cifLabel(mcd, association, cif))
      return {
        id: association.id,
        type: 'association',
        position: layout[association.id] ?? FALLBACK_POSITION,
        data: { association, attributes: resolveAttributes(mcd, association.attributes), cifs },
        ariaLabel: t("Association {0}", [association.name]) + cifs.map((cif) => t(", CIF : {0}", [cif])).join(''),
      }
    }),
    ...specializationsOf(mcd).map((specialization): SpecializationFlowNode => {
      // Sans position enregistrée, le symbole se pose sous sa mère.
      const parent = layout[specialization.parentId] ?? FALLBACK_POSITION
      return {
        id: specialization.id,
        type: 'specialization',
        position: layout[specialization.id] ?? { x: parent.x + 64, y: parent.y + 140 },
        data: { specialization, label: constraintLabel(specialization) },
        ariaLabel: specializationAriaLabel(mcd, specialization),
      }
    }),
  ]

  const entityIds = new Set(mcd.entities.map((e) => e.id))
  // Le symbole ne se sélectionne que par lui-même : ses traits ne sont pas des éléments du modèle.
  const inheritanceEdges: InheritanceFlowEdge[] = specializationsOf(mcd).flatMap((specialization) =>
    [
      { entityId: specialization.parentId, toParent: true },
      ...[...new Set(specialization.childIds)].map((entityId) => ({ entityId, toParent: false })),
    ]
      .filter(({ entityId }) => entityIds.has(entityId))
      .map(({ entityId, toParent }): InheritanceFlowEdge => ({
        id: `${specialization.id}:${toParent ? 'mere' : `fille:${entityId}`}`,
        type: 'inheritance',
        source: specialization.id,
        target: entityId,
        selectable: false,
        deletable: false,
        focusable: false,
        data: { toParent },
      })),
  )

  const edges: McdFlowEdge[] = mcd.associations.flatMap((association) =>
    association.legs.map((leg): LegFlowEdge => {
      const entityName = mcd.entities.find((e) => e.id === leg.entityId)?.name ?? leg.entityId
      const cif = association.cifs?.some((c) => c.targetLegId === leg.id) ?? false
      return {
        id: leg.id,
        type: 'leg',
        source: association.id,
        target: leg.entityId,
        data: { cardinality: leg.cardinality, role: leg.role, relative: leg.relative, cif, labelPosition: layout[leg.id] },
        ariaLabel:
          t("Patte de {0} vers {1}, cardinalité {2},{3}", [association.name, entityName, leg.cardinality.min, leg.cardinality.max]) +
          (leg.relative ? t(", identification relative") : '') +
          (cif ? t(", cible d'une CIF") : ''),
      }
    }),
  )

  return { nodes, edges: [...edges, ...inheritanceEdges] }
}
