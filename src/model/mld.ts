import type { AttributeType, Association, Mcd, MldNotation, Specialization } from './mcd'
import { junctionKey } from './cif'
import type { InheritanceStrategy } from './mpd'
import { resolveAttributes } from './queries'
import { buildHierarchy, pushDownMcd, singleTableMcd } from './inheritance'
import { applyTableNames, conventionsOf, foreignKeyName } from './conventions'

/**
 * MLD : modèle logique de données, dérivé du MCD par les règles de
 * passage Merise. Structure pure, types conceptuels seulement, le
 * passage aux types SQL se fait au MPD (sql.ts).
 */

export interface MldReference {
  tableId: string
  tableName: string
  /** Colonne cible dans la table référencée. */
  columnName: string
  /** Groupe de clé étrangère (une patte = un groupe), pour les FK composées. */
  group: string
}

export interface MldColumn {
  id: string
  name: string
  type: AttributeType
  /** Longueur héritée de la propriété (les FK héritent de la PK visée). */
  size?: number
  isPrimaryKey: boolean
  nullable: boolean
  references?: MldReference
}

export interface MldTable {
  id: string
  name: string
  columns: MldColumn[]
}

/**
 * Notation relationnelle textuelle d'une table (le MLDR d'AnalyseSI) :
 * `Client (numeroClient, nom)`, clés étrangères préfixées `#`.
 */
export function relationalLine(table: MldTable, notation?: MldNotation): string {
  const columns = table.columns
    .map((column) => notation === 'pk-fk'
      // people (id PK, place_id FK → places)
      ? [column.name, column.isPrimaryKey ? 'PK' : '', column.references ? `FK → ${column.references.tableName}` : ''].filter(Boolean).join(' ')
      : `${column.references ? '#' : ''}${column.name}`)
    .join(', ')
  return `${table.name} (${columns})`
}

/** Premier nom libre : « base », puis « base2 », « base3»… */
export function uniqueName(base: string, used: Set<string>): string {
  let candidate = base
  let n = 2
  while (used.has(candidate.toLowerCase())) {
    candidate = `${base}${n}`
    n += 1
  }
  used.add(candidate.toLowerCase())
  return candidate
}

/**
 * Règles de passage MCD → MLD :
 * 1. Entité → table, références identifiantes → clé primaire.
 * 2. Association binaire dont une patte a max = 1 → clé étrangère dans
 *    la table de cette patte (la cardinalité se lit depuis l'entité :
 *    max = 1 signifie « une seule occurrence en face », la clé va là).
 *    NOT NULL si min = 1. Les attributs portés migrent dans cette table.
 *    Si les deux pattes ont max = 1, la patte (1,1) est prioritaire.
 * 3. Tout autre cas (toutes pattes max = n, ternaire et plus) → table
 *    de jonction : clé primaire composée des clés des entités reliées,
 *    plus les attributs portés. En réflexif, le rôle préfixe la colonne.
 *    Une CIF retire sa cible de la clé : la colonne reste une clé
 *    étrangère NOT NULL, hors de la clé primaire.
 *
 * 4. Spécialisation, selon la stratégie du document (inheritance.ts) :
 *    - table par sous-type : chaque fille garde sa table, et sa clé
 *      primaire est la clé de sa mère, qui est aussi une clé étrangère ;
 *    - table unique : les filles se fondent dans la table de la mère
 *      racine, avec un discriminant ;
 *    - poussée vers les filles : la mère n'a plus de table, chaque fille
 *      reçoit ses attributs, et ses associations sont dupliquées.
 *
 * 5. Identification relative : l'entité faible reçoit la clé de chaque
 *    entité forte, en tête de sa clé primaire, comme clé étrangère NOT
 *    NULL. Son identifiant propre complète la clé. L'association qui
 *    porte la patte relative n'ajoute pas d'autre clé étrangère.
 *
 * À appeler sur un modèle valide (validate.ts) : les pattes vers des
 * entités inexistantes sont ignorées silencieusement ici, comme les
 * spécialisations incohérentes.
 */
export function mcdToMld(mcd: Mcd, strategy: InheritanceStrategy = 'subtype-tables'): MldTable[] {
  // Les noms de table choisis ou mis au pluriel s'appliquent à la fin,
  // une fois toutes les clés étrangères posées.
  return applyTableNames(deriveForStrategy(mcd, strategy), mcd)
}

function deriveForStrategy(mcd: Mcd, strategy: InheritanceStrategy): MldTable[] {
  const hierarchy = buildHierarchy(mcd)
  if (hierarchy.ordered.length === 0) {
    return deriveTables(mcd, [])
  }
  switch (strategy) {
    case 'subtype-tables':
      return deriveTables(mcd, hierarchy.ordered)
    case 'single-table': {
      const rewrite = singleTableMcd(mcd, hierarchy)
      const tables = deriveTables(rewrite.mcd, [])
      rewrite.finish(tables)
      return tables
    }
    case 'push-down':
      return deriveTables(pushDownMcd(mcd, hierarchy), [])
  }
}

/**
 * Règles 1 à 3 et 5, plus la clé héritée de la table par sous-type pour
 * les spécialisations listées.
 */
function deriveTables(mcd: Mcd, inheritance: Specialization[]): MldTable[] {
  // Tables d'entités, et index de leurs clés primaires.
  const tables = new Map<string, MldTable>()
  const primaryKeys = new Map<string, MldColumn[]>()

  for (const entity of mcd.entities) {
    const usedColumnNames = new Set<string>()
    const columns: MldColumn[] = resolveAttributes(mcd, entity.attributes).map((attribute) => ({
      id: attribute.propertyId,
      name: uniqueName(attribute.name, usedColumnNames),
      type: attribute.type,
      size: attribute.size,
      isPrimaryKey: attribute.isIdentifier,
      nullable: false,
    }))
    const table: MldTable = { id: entity.id, name: entity.name, columns }
    tables.set(entity.id, table)
    primaryKeys.set(
      entity.id,
      columns.filter((c) => c.isPrimaryKey),
    )
  }

  // Règles 4 et 5 : clés reçues d'une autre entité. Une fille (table par
  // sous-type) prend la clé de sa mère ; une entité faible ajoute à son
  // identifiant la clé de chaque entité forte. Ces clés se résolvent dans
  // l'ordre des dépendances, avant toute clé étrangère ordinaire, pour
  // qu'une table qui référence une entité faible reçoive sa clé complète.
  const relativeAssociations = resolveBorrowedKeys(mcd, inheritance, tables, primaryKeys)

  const junctionTables: MldTable[] = []

  for (const association of mcd.associations) {
    const legs = association.legs.filter((leg) => tables.has(leg.entityId))
    if (legs.length < 2) {
      continue
    }

    const attributes = resolveAttributes(mcd, association.attributes)

    // Règle 2 : binaire avec une patte à max = 1 → clé étrangère.
    if (legs.length === 2 && legs.some((leg) => leg.cardinality.max === 1)) {
      const [a, b] = legs as [typeof legs[0], typeof legs[0]]
      // Convention un à un : la clé va du côté à minimum 1 (pas de
      // valeur nulle) ; à minima égaux, la première patte la reçoit
      // (choix déterministe, signalé par un avertissement).
      const maxOneLegs = legs.filter((leg) => leg.cardinality.max === 1)
      // Identification relative : la clé va chez l'entité faible, et elle
      // y est déjà posée (règle 5). Seuls les attributs portés migrent.
      const identifying = relativeAssociations.has(association.id)
      const fkLeg = identifying
        ? legs.find((leg) => leg.relative)!
        : maxOneLegs.length === 2
          ? (maxOneLegs.find((leg) => leg.cardinality.min === 1) ?? maxOneLegs[0]!)
          : maxOneLegs[0]!
      const targetLeg = fkLeg === a ? b : a
      const holder = tables.get(fkLeg.entityId)!
      const target = tables.get(targetLeg.entityId)!
      const targetPk = primaryKeys.get(targetLeg.entityId) ?? []
      const usedNames = new Set(holder.columns.map((c) => c.name.toLowerCase()))
      const nullable = fkLeg.cardinality.min === 0

      for (const pk of identifying ? [] : targetPk) {
        // La colonne pointe vers l'entité de la patte visée : c'est
        // son rôle qui la nomme (réflexif : « tuteur_numeroEtudiant »).
        // En collision avec une colonne existante, le nom de l'entité
        // visée préfixe la colonne avant tout suffixe numérique.
        const rolePrefix = targetLeg.role?.trim() || fkLeg.role?.trim()
        let base = rolePrefix ? `${rolePrefix}_${pk.name}` : pk.name
        if (!rolePrefix && usedNames.has(base.toLowerCase())) {
          base = `${target.name}_${pk.name}`
        }
        // Un format de clé choisi (conventions) remplace ce nommage.
        base = foreignKeyName(mcd, { entityId: target.id, entityName: target.name, keyName: pk.name, role: rolePrefix }) ?? base
        holder.columns.push({
          id: `${fkLeg.id}:${pk.id}`,
          name: uniqueName(base, usedNames),
          type: pk.type,
          size: pk.size,
          isPrimaryKey: false,
          nullable,
          references: {
            tableId: target.id,
            tableName: target.name,
            columnName: pk.name,
            group: fkLeg.id,
          },
        })
      }
      // Les attributs portés par l'association migrent avec la clé.
      for (const attribute of attributes) {
        holder.columns.push({
          id: attribute.propertyId,
          name: uniqueName(attribute.name, usedNames),
          type: attribute.type,
          size: attribute.size,
          isPrimaryKey: false,
          nullable,
        })
      }
      continue
    }

    // Règle 3 : table de jonction à clé primaire composée.
    junctionTables.push(buildJunctionTable(mcd, association, legs, attributes, tables, primaryKeys))
  }

  return [...tables.values(), ...junctionTables]
}

/** Une clé reçue : de quelle entité, sous quel groupe de clé étrangère. */
interface BorrowedKey {
  from: string
  group: string
  /** Une fille remplace son identifiant, une entité faible le complète. */
  replaces: boolean
  role?: string
}

/**
 * Pose les clés reçues (règles 4 et 5) et renvoie les associations
 * d'identification relative traitées. Une entité attend que ses sources
 * soient résolues ; un cycle laisse ses entités telles quelles, la
 * validation le signale.
 */
function resolveBorrowedKeys(
  mcd: Mcd,
  inheritance: Specialization[],
  tables: Map<string, MldTable>,
  primaryKeys: Map<string, MldColumn[]>,
): Set<string> {
  const borrowed = new Map<string, BorrowedKey[]>()
  const add = (entityId: string, key: BorrowedKey) => borrowed.set(entityId, [...(borrowed.get(entityId) ?? []), key])
  const legOwner = new Map<string, string>()

  for (const specialization of inheritance) {
    for (const childId of specialization.childIds) {
      add(childId, { from: specialization.parentId, group: `${specialization.id}:${childId}`, replaces: true })
    }
  }
  for (const association of mcd.associations) {
    const legs = association.legs.filter((leg) => tables.has(leg.entityId))
    const weak = legs.find((leg) => leg.relative)
    const strong = legs.find((leg) => leg !== weak)
    // Seule une patte relative valide compte : binaire et (1,1).
    if (legs.length !== 2 || !weak || !strong || weak.cardinality.min !== 1 || weak.cardinality.max !== 1) continue
    add(weak.entityId, { from: strong.entityId, group: weak.id, replaces: false, role: strong.role?.trim() || weak.role?.trim() })
    legOwner.set(weak.id, association.id)
  }

  const handled = new Set<string>()
  const pending = new Set(borrowed.keys())
  let progress = true
  while (progress) {
    progress = false
    for (const entityId of pending) {
      const keys = borrowed.get(entityId)!
      if (keys.some((key) => pending.has(key.from))) continue
      pending.delete(entityId)
      progress = true
      const table = tables.get(entityId)!
      if (keys.some((key) => key.replaces)) {
        for (const column of table.columns) column.isPrimaryKey = false
      }
      const used = new Set(table.columns.map((c) => c.name.toLowerCase()))
      const received: MldColumn[] = keys.flatMap((key) => {
        const source = tables.get(key.from)!
        return (primaryKeys.get(key.from) ?? []).map((pk) => {
          let base = key.role ? `${key.role}_${pk.name}` : pk.name
          // Même convention que la règle 2 : en collision, le nom de
          // l'entité forte préfixe la colonne. Une fille garde le nom de sa mère.
          if (!key.replaces && !key.role && used.has(base.toLowerCase())) base = `${source.name}_${pk.name}`
          if (!key.replaces) base = foreignKeyName(mcd, { entityId: source.id, entityName: source.name, keyName: pk.name, role: key.role }) ?? base
          return {
            id: `${key.group}:${pk.id}`,
            name: uniqueName(base, used),
            type: pk.type,
            size: pk.size,
            isPrimaryKey: true,
            nullable: false,
            references: { tableId: source.id, tableName: source.name, columnName: pk.name, group: key.group },
          }
        })
      })
      table.columns.unshift(...received)
      primaryKeys.set(entityId, table.columns.filter((c) => c.isPrimaryKey))
      for (const key of keys) {
        const associationId = legOwner.get(key.group)
        if (associationId) handled.add(associationId)
      }
    }
  }
  return handled
}

function buildJunctionTable(
  mcd: Mcd,
  association: Association,
  legs: Association['legs'],
  attributes: ReturnType<typeof resolveAttributes>,
  tables: Map<string, MldTable>,
  primaryKeys: Map<string, MldColumn[]>,
): MldTable {
  const sharedAttributeNames = conventionsOf(mcd).sharedAttributeNames === true
  const usedNames = new Set<string>()
  const columns: MldColumn[] = []
  const { key } = junctionKey(association, legs)

  // Noms d'attributs partagés : deux entités reliées peuvent avoir chacune
  // une clé `id`. Chaque colonne prend alors le nom de son entité
  // (`Commande_id`, `Produit_id`) plutôt que `id` et `id2`.
  const keyNameCount = new Map<string, number>()
  if (sharedAttributeNames) {
    for (const leg of legs) {
      if (leg.role?.trim()) continue
      for (const pk of primaryKeys.get(leg.entityId) ?? []) {
        keyNameCount.set(pk.name.toLowerCase(), (keyNameCount.get(pk.name.toLowerCase()) ?? 0) + 1)
      }
    }
  }

  for (const leg of legs) {
    const target = tables.get(leg.entityId)!
    const targetPk = primaryKeys.get(leg.entityId) ?? []
    for (const pk of targetPk) {
      // En réflexif, le rôle distingue les colonnes des deux pattes.
      const base = foreignKeyName(mcd, { entityId: target.id, entityName: target.name, keyName: pk.name, role: leg.role })
        ?? (leg.role?.trim()
          ? `${leg.role.trim()}_${pk.name}`
          : (keyNameCount.get(pk.name.toLowerCase()) ?? 0) > 1
            ? `${target.name}_${pk.name}`
            : pk.name)
      columns.push({
        id: `${leg.id}:${pk.id}`,
        name: uniqueName(base, usedNames),
        type: pk.type,
        size: pk.size,
        isPrimaryKey: key.has(leg.id),
        nullable: false,
        references: {
          tableId: target.id,
          tableName: target.name,
          columnName: pk.name,
          group: leg.id,
        },
      })
    }
  }

  for (const attribute of attributes) {
    columns.push({
      id: attribute.propertyId,
      name: uniqueName(attribute.name, usedNames),
      type: attribute.type,
      size: attribute.size,
      isPrimaryKey: false,
      nullable: false,
    })
  }

  return { id: association.id, name: association.name, columns }
}

/** Retrouve la propriété d'origine d'une FK, sans découper les identifiants importés. */
export function sourcePropertyId(column: MldColumn, tables: MldTable[], seen = new Set<string>()): string {
  if (!column.references || seen.has(column.id)) return column.id
  seen.add(column.id)
  const target = tables.find(table => table.id === column.references?.tableId)?.columns.find(c => c.name === column.references?.columnName)
  return target ? sourcePropertyId(target, tables, seen) : column.id
}
