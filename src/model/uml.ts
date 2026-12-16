import { t } from '../i18n/runtime'
import { cifLabel } from './cif'
import type { Association, AttributeType, Cardinality, Entity, Leg, Mcd, PropertyRef } from './mcd'

/**
 * Diagramme de classes UML dérivé du MCD : un autre rendu du même
 * modèle, comme le MLD. Rien n'est enregistré. Une entité devient une
 * classe, une association une relation avec ses multiplicités, une
 * spécialisation une généralisation.
 */

export interface UmlAttribute {
  propertyId: string
  name: string
  type: AttributeType
  size?: number
  isIdentifier: boolean
}

export interface UmlClass {
  /** Id de l'entité, ou de l'association pour une classe-association. */
  id: string
  name: string
  attributes: UmlAttribute[]
  /** Classe-association : l'association dont elle porte les attributs. */
  associationOf?: string
}

/** Un bout de relation, du côté d'une classe. */
export interface UmlEnd {
  classId: string
  legId: string
  /** Combien d'objets de cette classe sont liés aux autres bouts. */
  multiplicity: string
  /** Nom du bout : le rôle Merise de la patte. */
  role?: string
  /** Losange plein de composition, de ce côté. */
  composite?: true
}

export interface UmlAssociation {
  id: string
  name: string
  /**
   * `direct` : un trait entre deux classes. `point` : le trait passe par
   * un point (classe-association, lien réflexif). `diamond` : losange
   * d'une association n-aire.
   */
  hub: 'direct' | 'point' | 'diamond'
  ends: UmlEnd[]
  associationClassId?: string
}

export interface UmlGeneralization {
  id: string
  parentId: string
  childIds: string[]
  /** `{complete, disjoint}`, mots-clés de la notation UML. */
  constraint: string
}

export interface UmlDiagram {
  classes: UmlClass[]
  associations: UmlAssociation[]
  generalizations: UmlGeneralization[]
  /** Ce que la notation UML ne porte pas, à lire sous le diagramme. */
  notes: string[]
}

/** (0,1) → 0..1, (1,1) → 1, (0,n) → 0..*, (1,n) → 1..*. */
export function multiplicity(cardinality: Cardinality): string {
  if (cardinality.min === 1 && cardinality.max === 1) return '1'
  return `${cardinality.min}..${cardinality.max === 'n' ? '*' : '1'}`
}

function attributesOf(mcd: Mcd, refs: PropertyRef[]): UmlAttribute[] {
  return refs.flatMap((ref) => {
    const property = mcd.properties.find((p) => p.id === ref.propertyId)
    if (!property) return []
    return [{
      propertyId: property.id,
      name: property.name,
      type: property.type,
      ...(property.size !== undefined ? { size: property.size } : {}),
      isIdentifier: ref.isIdentifier,
    }]
  })
}

/**
 * Bouts d'une association binaire. La cardinalité Merise se lit depuis
 * l'entité : celle de la patte de A dit à combien de B un A est lié.
 * Elle s'écrit donc au bout de B. Le rôle reste du côté de sa patte.
 * L'identification relative devient une composition, losange côté
 * entité forte.
 */
function binaryEnds([a, b]: [Leg, Leg]): UmlEnd[] {
  const end = (leg: Leg, other: Leg): UmlEnd => ({
    classId: leg.entityId,
    legId: leg.id,
    multiplicity: multiplicity(other.cardinality),
    ...(leg.role?.trim() ? { role: leg.role.trim() } : {}),
    ...(other.relative ? { composite: true as const } : {}),
  })
  return [end(a, b), end(b, a)]
}

/**
 * Bouts d'une association n-aire. Les cardinalités Merise ne se
 * traduisent pas une à une : chaque bout vaut `*`, sauf la cible d'une
 * CIF que toutes les autres pattes déterminent, qui vaut `0..1`.
 */
function naryEnds(association: Association, legs: Leg[], partial: (label: string) => void): UmlEnd[] {
  const atMostOne = new Set<string>()
  for (const cif of association.cifs ?? []) {
    const others = legs.filter((leg) => leg.id !== cif.targetLegId).map((leg) => leg.id)
    if (others.length > 0 && others.every((id) => cif.sourceLegIds.includes(id))) atMostOne.add(cif.targetLegId)
    else partial(cif.id)
  }
  return legs.map((leg) => ({
    classId: leg.entityId,
    legId: leg.id,
    multiplicity: atMostOne.has(leg.id) ? '0..1' : '*',
    ...(leg.role?.trim() ? { role: leg.role.trim() } : {}),
  }))
}

export function mcdToUml(mcd: Mcd): UmlDiagram {
  const entityIds = new Set(mcd.entities.map((entity) => entity.id))
  const classes: UmlClass[] = mcd.entities.map((entity: Entity) => ({
    id: entity.id,
    name: entity.name,
    attributes: attributesOf(mcd, entity.attributes),
  }))
  const associations: UmlAssociation[] = []
  const notes: string[] = []
  let hasNary = false

  for (const association of mcd.associations) {
    const legs = association.legs.filter((leg) => entityIds.has(leg.entityId))
    if (legs.length < 2) continue
    const attributes = attributesOf(mcd, association.attributes)
    const nary = legs.length >= 3
    const reflexive = new Set(legs.map((leg) => leg.entityId)).size < legs.length
    let ends: UmlEnd[]
    if (nary) {
      hasNary = true
      ends = naryEnds(association, legs, (id) => {
        const cif = association.cifs!.find((c) => c.id === id)!
        notes.push(t("La CIF {0} de l'association {1} ne s'écrit pas en multiplicité UML : toutes les autres pattes ne sont pas ses sources.", [cifLabel(mcd, association, cif), association.name]))
      })
    } else {
      ends = binaryEnds([legs[0]!, legs[1]!])
    }
    const umlAssociation: UmlAssociation = {
      id: association.id,
      name: association.name,
      hub: nary ? 'diamond' : attributes.length > 0 || reflexive ? 'point' : 'direct',
      ends,
    }
    if (attributes.length > 0) {
      const id = `${association.id}-classe`
      classes.push({ id, name: association.name, attributes, associationOf: association.id })
      umlAssociation.associationClassId = id
    }
    associations.push(umlAssociation)
  }
  if (hasNary) {
    notes.unshift(t("Une association n-aire n'a pas de multiplicités déduites des cardinalités Merise. Chaque bout vaut *, sauf la cible d'une CIF, qui vaut 0..1."))
  }

  const generalizations: UmlGeneralization[] = (mcd.specializations ?? [])
    .filter((specialization) => entityIds.has(specialization.parentId))
    .map((specialization) => ({
      id: specialization.id,
      parentId: specialization.parentId,
      childIds: specialization.childIds.filter((id) => entityIds.has(id)),
      constraint: `{${specialization.coverage === 'totale' ? 'complete' : 'incomplete'}, ${specialization.disjunction === 'exclusive' ? 'disjoint' : 'overlapping'}}`,
    }))
    .filter((generalization) => generalization.childIds.length > 0)

  return { classes, associations, generalizations, notes }
}
