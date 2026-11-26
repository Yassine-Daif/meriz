import { t } from '../i18n/runtime'
import type { Association, Entity, Leg, Mcd, Specialization } from './mcd'
import type { MldTable } from './mld'
import { uniqueName } from './mld'
import type { InheritanceStrategy } from './mpd'
import { specializationsOf } from './queries'

/**
 * Passage au MLD d'une spécialisation. La table par sous-type se fait
 * dans `mld.ts`, au moment où les clés primaires sont posées. Les deux
 * autres stratégies réécrivent le MCD avant les règles ordinaires, qui
 * s'appliquent ensuite sans changement.
 */

export interface Hierarchy {
  /** Spécialisations cohérentes, les mères avant leurs filles. */
  ordered: Specialization[]
  /** Mère directe de chaque fille. */
  parentOf: Map<string, string>
}

/**
 * Ne garde que ce qui se dérive sans ambiguïté : mère et filles
 * existantes, une fille dans une seule spécialisation, aucun cycle.
 * La validation signale le reste.
 */
export function buildHierarchy(mcd: Mcd): Hierarchy {
  const entityIds = new Set(mcd.entities.map((e) => e.id))
  const parentOf = new Map<string, string>()
  const cleaned: Specialization[] = []
  for (const specialization of specializationsOf(mcd)) {
    if (!entityIds.has(specialization.parentId)) continue
    const childIds = [...new Set(specialization.childIds)].filter(
      (id) => entityIds.has(id) && id !== specialization.parentId && !parentOf.has(id),
    )
    if (childIds.length === 0) continue
    for (const id of childIds) parentOf.set(id, specialization.parentId)
    cleaned.push({ ...specialization, childIds })
  }

  // Profondeur de la mère dans la hiérarchie, nulle en cas de cycle.
  const depth = (entityId: string): number | null => {
    const seen = new Set<string>()
    let current = entityId
    while (parentOf.has(current)) {
      if (seen.has(current)) return null
      seen.add(current)
      current = parentOf.get(current)!
    }
    return seen.size
  }
  const ordered = cleaned
    .map((specialization) => ({ specialization, level: depth(specialization.parentId) }))
    .filter((entry): entry is { specialization: Specialization; level: number } => entry.level !== null)
    .sort((a, b) => a.level - b.level)
    .map((entry) => entry.specialization)

  const kept = new Map<string, string>()
  for (const specialization of ordered) {
    for (const id of specialization.childIds) kept.set(id, specialization.parentId)
  }
  return { ordered, parentOf: kept }
}

/** Les ancêtres d'une entité, de la racine jusqu'à sa mère directe. */
function ancestorsOf(entityId: string, parentOf: Map<string, string>): string[] {
  const ancestors: string[] = []
  let current = parentOf.get(entityId)
  while (current !== undefined && !ancestors.includes(current)) {
    ancestors.unshift(current)
    current = parentOf.get(current)
  }
  return ancestors
}

function rootOf(entityId: string, parentOf: Map<string, string>): string {
  return ancestorsOf(entityId, parentOf)[0] ?? entityId
}

/* ------------------------------------------------------------------ */
/* Table unique avec discriminant                                     */

/**
 * Les filles se fondent dans la table de la mère racine. Leurs attributs
 * et les clés étrangères qu'elles portaient deviennent facultatifs, car
 * une ligne peut appartenir à une autre fille. Le discriminant s'ajoute
 * une fois les tables construites, d'où `finish`.
 */
export function singleTableMcd(
  mcd: Mcd,
  hierarchy: Hierarchy,
): { mcd: Mcd; finish: (tables: MldTable[]) => void } {
  const { parentOf } = hierarchy
  const optionalIds = new Set<string>()
  const legsFromChildren = new Set<string>()

  const entities: Entity[] = mcd.entities
    .filter((entity) => !parentOf.has(entity.id))
    .map((entity) => {
      const inherited = mcd.entities
        .filter((other) => ancestorsOf(other.id, parentOf).includes(entity.id))
        .flatMap((descendant) => descendant.attributes)
      for (const ref of inherited) optionalIds.add(ref.propertyId)
      return {
        ...entity,
        attributes: [...entity.attributes, ...inherited.map((ref) => ({ ...ref, isIdentifier: false }))],
      }
    })
  const associations: Association[] = mcd.associations.map((association) => ({
    ...association,
    legs: association.legs.map((leg) => {
      if (!parentOf.has(leg.entityId)) return leg
      legsFromChildren.add(leg.id)
      for (const ref of association.attributes) optionalIds.add(ref.propertyId)
      return { ...leg, entityId: rootOf(leg.entityId, parentOf) }
    }),
  }))
  // Seules les tables racines d'une hiérarchie reçoivent des colonnes de filles.
  const roots = new Set(hierarchy.ordered.map((s) => rootOf(s.parentId, parentOf)))

  const finish = (tables: MldTable[]) => {
    for (const table of tables) {
      if (!roots.has(table.id)) continue
      for (const column of table.columns) {
        const legId = column.id.split(':')[0] ?? ''
        if (optionalIds.has(column.id) || (column.references && legsFromChildren.has(legId))) {
          column.nullable = true
        }
      }
    }

    // Exclusion : un type texte dit quelle fille porte la ligne.
    // Recouvrement : un booléen par fille, une ligne pouvant en avoir plusieurs.
    for (const specialization of hierarchy.ordered) {
      const root = rootOf(specialization.parentId, parentOf)
      const table = tables.find((candidate) => candidate.id === root)
      const parent = mcd.entities.find((e) => e.id === specialization.parentId)
      if (!table || !parent) continue
      const used = new Set(table.columns.map((c) => c.name.toLowerCase()))
      // Sous une autre fille, la ligne peut venir d'une branche voisine.
      const nested = root !== specialization.parentId
      if (specialization.disjunction === 'exclusive') {
        table.columns.push({
          id: `${specialization.id}:discriminant`,
          name: uniqueName(`type_${parent.name}`, used),
          type: 'texte',
          size: 50,
          isPrimaryKey: false,
          nullable: nested || specialization.coverage === 'partielle',
        })
        continue
      }
      for (const childId of specialization.childIds) {
        const child = mcd.entities.find((e) => e.id === childId)
        if (!child) continue
        table.columns.push({
          id: `${specialization.id}:${childId}`,
          name: uniqueName(`est_${child.name}`, used),
          type: 'booleen',
          isPrimaryKey: false,
          nullable: nested,
        })
      }
    }
  }

  return { mcd: { ...mcd, entities, associations }, finish }
}

/* ------------------------------------------------------------------ */
/* Poussée des attributs de la mère dans chaque fille                 */

/**
 * Les mères n'ont plus de table. Chaque fille sans descendance reçoit les
 * attributs de ses ancêtres, identifiant compris. Une patte vers une mère
 * devient une patte vers chacune de ces filles : l'association est
 * dupliquée, avec des identifiants dérivés et stables.
 */
export function pushDownMcd(mcd: Mcd, hierarchy: Hierarchy): Mcd {
  const { parentOf } = hierarchy
  const parents = new Set(hierarchy.ordered.map((s) => s.parentId))
  const byId = new Map(mcd.entities.map((e) => [e.id, e]))

  const entities: Entity[] = mcd.entities
    .filter((entity) => !parents.has(entity.id))
    .map((entity) => {
      const ancestors = ancestorsOf(entity.id, parentOf)
      if (ancestors.length === 0) return entity
      const inherited = ancestors.flatMap((id) => byId.get(id)?.attributes ?? [])
      return {
        ...entity,
        attributes: [...inherited, ...entity.attributes.map((ref) => ({ ...ref, isIdentifier: false }))],
      }
    })
  const leavesUnder = (entityId: string) =>
    entities.filter((entity) => ancestorsOf(entity.id, parentOf).includes(entityId))

  const associations: Association[] = mcd.associations.flatMap((association) => {
    let variants: { legs: Leg[]; names: string[] }[] = [{ legs: [], names: [] }]
    for (const leg of association.legs) {
      if (!parents.has(leg.entityId)) {
        variants = variants.map((variant) => ({ ...variant, legs: [...variant.legs, leg] }))
        continue
      }
      const targets = leavesUnder(leg.entityId)
      variants = variants.flatMap((variant) =>
        targets.map((target) => ({
          legs: [...variant.legs, { ...leg, id: `${leg.id}:${target.id}`, entityId: target.id }],
          names: [...variant.names, target.name],
        })),
      )
    }
    // Dupliquée, une identification relative donnerait à l'entité faible
    // une clé par fille, toutes obligatoires : elle redevient une patte
    // ordinaire, et une note le dit.
    const legsOf = (variant: { legs: Leg[] }) =>
      variants.length > 1 ? variant.legs.map(({ relative: _relative, ...leg }) => leg) : variant.legs
    // Les CIF suivent leurs pattes, renommées dans chaque variante (même ordre).
    const cifsOf = (variant: { legs: Leg[] }) => {
      const renamed = new Map(association.legs.map((leg, i) => [leg.id, variant.legs[i]?.id ?? leg.id]))
      const rename = (id: string) => renamed.get(id) ?? id
      return association.cifs?.map((cif) => ({ ...cif, sourceLegIds: cif.sourceLegIds.map(rename), targetLegId: rename(cif.targetLegId) }))
    }
    return variants.map((variant) =>
      variant.names.length === 0
        ? association
        : {
            ...association,
            id: `${association.id}:${variant.legs.map((leg) => leg.entityId).join(':')}`,
            name: `${association.name}_${variant.names.join('_')}`,
            legs: legsOf(variant),
            ...(association.cifs ? { cifs: cifsOf(variant) } : {}),
          },
    )
  })

  return { ...mcd, entities, associations }
}

/* ------------------------------------------------------------------ */

/**
 * Ce que la stratégie choisie transforme ou perd, à lire avec le MLD.
 * Ce ne sont pas des problèmes du modèle.
 */
export function inheritanceNotices(mcd: Mcd, strategy: InheritanceStrategy): string[] {
  const hierarchy = buildHierarchy(mcd)
  const name = (id: string) => mcd.entities.find((e) => e.id === id)?.name ?? id
  const notices: string[] = []
  for (const specialization of hierarchy.ordered) {
    const parent = name(specialization.parentId)
    if (strategy === 'push-down') {
      if (specialization.coverage === 'partielle') {
        notices.push(t("La spécialisation de {0} est partielle : sans table {0}, une occurrence qui n'appartient à aucune fille ne peut plus être enregistrée.", [parent]))
      }
      for (const association of mcd.associations) {
        if (association.legs.some((leg) => leg.entityId === specialization.parentId)) {
          notices.push(t("L'association {0} touche {1} : elle est dupliquée pour chaque fille.", [association.name, parent]))
          if (association.legs.some((leg) => leg.relative) && specialization.childIds.length > 1) {
            notices.push(t("L'identification relative portée par {0} devient une clé étrangère ordinaire, une par fille.", [association.name]))
          }
        }
      }
    }
    if (strategy === 'single-table' && specialization.disjunction === 'recouvrement') {
      notices.push(t("La spécialisation de {0} admet le recouvrement : un booléen par fille remplace le discriminant unique.", [parent]))
    }
  }
  return notices
}
