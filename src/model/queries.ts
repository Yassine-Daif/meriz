import type {
  Association,
  PropertyRef,
  AttributeType,
  Entity,
  Leg,
  Mcd,
  Property,
  Specialization,
} from './mcd'

/** Lectures pures du modèle, partagées par l'interface et la validation. */

/** Attribut résolu : la référence jointe à sa propriété du dictionnaire. */
export interface ResolvedAttribute {
  propertyId: string
  name: string
  type: AttributeType
  size?: number
  isIdentifier: boolean
}

/** Porteur d'une propriété placée : entité ou association. */
export type Placement =
  | { kind: 'entity'; owner: Entity }
  | { kind: 'association'; owner: Association }

export function findEntity(mcd: Mcd, id: string): Entity | undefined {
  return mcd.entities.find((entity) => entity.id === id)
}

export function findAssociation(mcd: Mcd, id: string): Association | undefined {
  return mcd.associations.find((association) => association.id === id)
}

export function findProperty(mcd: Mcd, id: string): Property | undefined {
  return mcd.properties.find((property) => property.id === id)
}

/** Retrouve une patte et l'association qui la porte. */
export function findLeg(
  mcd: Mcd,
  legId: string,
): { association: Association; leg: Leg } | undefined {
  for (const association of mcd.associations) {
    const leg = association.legs.find((l) => l.id === legId)
    if (leg) {
      return { association, leg }
    }
  }
  return undefined
}

/**
 * Une patte va toujours d'une association vers une entité, jamais
 * l'inverse, et jamais entre deux objets de même nature.
 *
 * Le sens ne se devine pas à la forme d'un point de connexion : c'est
 * une règle Merise, donc elle vit dans le modèle, où un test la couvre.
 */
export function canCreateLeg(
  mcd: Mcd,
  sourceId: string | null,
  targetId: string | null,
): boolean {
  if (sourceId === null || targetId === null) {
    return false
  }
  return findAssociation(mcd, sourceId) !== undefined && findEntity(mcd, targetId) !== undefined
}

/**
 * Résout des références d'attributs vers leurs propriétés. Une
 * référence vers une propriété inexistante est ignorée ici : c'est
 * la validation qui la signale.
 */
export function resolveAttributes(mcd: Mcd, refs: PropertyRef[]): ResolvedAttribute[] {
  const resolved: ResolvedAttribute[] = []
  for (const ref of refs) {
    const property = findProperty(mcd, ref.propertyId)
    if (property) {
      resolved.push({
        propertyId: property.id,
        name: property.name,
        type: property.type,
        size: property.size,
        isIdentifier: ref.isIdentifier,
      })
    }
  }
  return resolved
}

/** Où une propriété est-elle placée ? Au plus un porteur si le modèle est valide. */
export function findPlacement(mcd: Mcd, propertyId: string): Placement | undefined {
  for (const entity of mcd.entities) {
    if (entity.attributes.some((ref) => ref.propertyId === propertyId)) {
      return { kind: 'entity', owner: entity }
    }
  }
  for (const association of mcd.associations) {
    if (association.attributes.some((ref) => ref.propertyId === propertyId)) {
      return { kind: 'association', owner: association }
    }
  }
  return undefined
}

/** Les spécialisations du modèle, liste vide pour un modèle sans héritage. */
export function specializationsOf(mcd: Mcd): Specialization[] {
  return mcd.specializations ?? []
}

export function findSpecialization(mcd: Mcd, id: string): Specialization | undefined {
  return specializationsOf(mcd).find((specialization) => specialization.id === id)
}

/** La spécialisation dont l'entité est fille, si elle l'est. */
export function specializationOfChild(mcd: Mcd, entityId: string): Specialization | undefined {
  return specializationsOf(mcd).find((specialization) => specialization.childIds.includes(entityId))
}

/**
 * Notation Merise de la contrainte : XT pour une partition, X pour
 * l'exclusion seule, T pour la totalité seule, rien pour le
 * recouvrement partiel.
 */
export function constraintLabel(specialization: Specialization): '' | 'X' | 'T' | 'XT' {
  const exclusive = specialization.disjunction === 'exclusive'
  const total = specialization.coverage === 'totale'
  return exclusive && total ? 'XT' : exclusive ? 'X' : total ? 'T' : ''
}

/** Propriétés du dictionnaire qui ne sont placées nulle part. */
export function unplacedProperties(mcd: Mcd): Property[] {
  const placed = new Set<string>()
  for (const entity of mcd.entities) {
    for (const ref of entity.attributes) {
      placed.add(ref.propertyId)
    }
  }
  for (const association of mcd.associations) {
    for (const ref of association.attributes) {
      placed.add(ref.propertyId)
    }
  }
  return mcd.properties.filter((property) => !placed.has(property.id))
}
