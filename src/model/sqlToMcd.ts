import { t } from '../i18n/runtime'
import type { McdLayout, Position } from './layout'
import type { Association, Cardinality, Entity, Leg, Mcd, Property, PropertyRef, Specialization } from './mcd'
import type { McdEditorState } from './mcdReducer'
import { uniqueName } from './mld'
import { proposedSqlType } from './mpd'
import type { MpdSettings, SqlDialect } from './mpd'
import type { SqlColumn, SqlForeignKey, SqlNote, SqlSchema, SqlTable } from './sqlImport'
import { conceptualTypeFor, formatSqlType, parseSqlType, sqlTypeForDialect } from './sqlTypes'

/**
 * Remontée d'un schéma relationnel vers un MCD : les règles du MLD
 * appliquées à l'envers. Le résultat est une proposition. Le SQL dit la
 * structure, pas le sens : les cardinalités minimales, les noms
 * d'associations et les contraintes d'héritage restent à confirmer, et
 * le rapport le dit.
 */

export interface SqlImportReport {
  reconstructed: { entities: number; associations: number; specializations: number; relatives: number }
  /** Phrases à relire, une par sujet, chacune avec les éléments concernés. */
  toCheck: string[]
}

export interface SqlImportResult {
  state: McdEditorState
  mpdSettings: MpdSettings
  report: SqlImportReport
}

/** Sujets du rapport : chacun regroupe les éléments qu'il concerne. */
type Issue =
  | 'no-key' | 'unknown-type' | 'renamed' | 'missing-target' | 'not-key-target' | 'junction-target'
  | 'junction-extra' | 'mixed-key' | 'role' | 'minimum' | 'junction-minimum' | 'subtype' | 'naming' | 'cif'

function issueText(issue: Issue, items: string): string {
  switch (issue) {
    case 'no-key': return t("Tables sans clé primaire, devenues des entités sans identifiant : {0}.", [items])
    case 'unknown-type': return t("Types inconnus, lus comme du texte : {0}.", [items])
    case 'renamed': return t("Colonnes renommées, car le dictionnaire veut des noms uniques : {0}.", [items])
    case 'missing-target': return t("Clés étrangères vers une table absente du script, gardées en attributs : {0}.", [items])
    case 'not-key-target': return t("Clés étrangères qui ne visent pas une clé primaire, gardées en attributs : {0}.", [items])
    case 'junction-target': return t("Clés étrangères vers une table de jonction, gardées en attributs : {0}.", [items])
    case 'junction-extra': return t("Clés étrangères hors clé primaire dans une table de jonction, gardées en attributs : {0}.", [items])
    case 'cif': return t("CIF déduites d'une clé étrangère obligatoire hors clé primaire, à vérifier : {0}.", [items])
    case 'mixed-key': return t("Clés primaires qui mêlent plusieurs clés étrangères et des colonnes propres, lues comme des entités : {0}.", [items])
    case 'role': return t("Rôles inventés pour des liens réflexifs : {0}.", [items])
    case 'minimum': return t("Cardinalités minimales devinées côté table visée : {0}.", [items])
    case 'junction-minimum': return t("Cardinalités minimales des associations issues de tables de jonction, toutes à (0,n) : {0}.", [items])
    case 'subtype': return t("Spécialisations déduites d'une clé primaire qui est aussi une clé étrangère. Couverture et disjonction à fixer, ou lien 1-1 à la place : {0}.", [items])
    case 'naming': return t("Associations nommées d'après leurs tables, à renommer par un verbe : {0}.", [items])
  }
}

function noteText(note: SqlNote): string {
  switch (note.kind) {
    case 'ignored': return t("Instructions ignorées, sans effet sur le MCD : {0}.", [note.statements.join(', ')])
    case 'unreadable': return t("Instruction illisible, passée : « {0} ».", [note.excerpt])
    case 'unknown-alter': return t("Modification d'une table absente du script, passée : {0}.", [note.table])
  }
}

type Kind = 'entity' | 'junction' | 'subtype' | 'weak'

/** Clé étrangère qui vise bien la clé primaire d'une table connue. */
interface Link {
  fk: SqlForeignKey
  holder: SqlTable
  target: SqlTable
}

const lower = (name: string) => name.toLowerCase()
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.some((y) => lower(x) === lower(y)))
const within = (a: string[], b: string[]) => a.every((x) => b.some((y) => lower(x) === lower(y)))

/** Préfixe commun `role_colonneVisée` des colonnes d'une clé étrangère, s'il existe. */
function rolePrefix(link: Link): string | undefined {
  const targets = link.fk.refColumns.length ? link.fk.refColumns : link.target.primaryKey
  const prefixes = link.fk.columns.map((column, i) => {
    const suffix = `_${targets[i] ?? ''}`
    return lower(column).endsWith(lower(suffix)) && column.length > suffix.length ? column.slice(0, -suffix.length) : null
  })
  const first = prefixes[0]
  if (!first || prefixes.some((prefix) => prefix !== first)) return undefined
  // `Table_cle` : le repli du MLD sur un conflit de noms, pas un rôle.
  return lower(first) === lower(link.target.name) ? undefined : first
}

function placeNodes(mcd: Mcd): McdLayout {
  const layout: McdLayout = {}
  const COLUMNS = 4
  // Tailles approchées des nœuds, pour centrer une association entre ses entités.
  const ENTITY = { width: 180, height: 100 }
  const ASSOCIATION = { width: 140, height: 36 }
  mcd.entities.forEach((entity, i) => {
    layout[entity.id] = { x: 80 + (i % COLUMNS) * 420, y: 80 + Math.floor(i / COLUMNS) * 340 }
  })
  const taken = new Set<string>()
  for (const association of mcd.associations) {
    const centres = association.legs
      .map((leg) => layout[leg.entityId])
      .filter((p): p is Position => p !== undefined)
      .map((p) => ({ x: p.x + ENTITY.width / 2, y: p.y + ENTITY.height / 2 }))
    const x = centres.reduce((sum, p) => sum + p.x, 0) / Math.max(centres.length, 1)
    let y = centres.reduce((sum, p) => sum + p.y, 0) / Math.max(centres.length, 1)
    // Sur une entité (lien réflexif, ternaire alignée) : l'association passe dessous.
    const overlaps = () =>
      mcd.entities.some((entity) => {
        const p = layout[entity.id]!
        return Math.abs(p.x + ENTITY.width / 2 - x) < (ENTITY.width + ASSOCIATION.width) / 2 && Math.abs(p.y + ENTITY.height / 2 - y) < (ENTITY.height + ASSOCIATION.height) / 2
      })
    if (overlaps()) y += ENTITY.height + 60
    while (taken.has(`${Math.round(x)}:${Math.round(y)}`)) y += 60
    taken.add(`${Math.round(x)}:${Math.round(y)}`)
    layout[association.id] = { x: x - ASSOCIATION.width / 2, y: y - ASSOCIATION.height / 2 }
  }
  return layout
}

export function sqlToMcd(schema: SqlSchema): SqlImportResult {
  const dialect: SqlDialect = schema.dialect
  const tables = schema.tables
  const byName = new Map(tables.map((table) => [lower(table.name), table]))
  const issues = new Map<Issue, string[]>()
  const flag = (issue: Issue, item: string) => {
    const list = issues.get(issue) ?? []
    if (!list.includes(item)) list.push(item)
    issues.set(issue, list)
  }

  /* Clés étrangères utilisables : la table visée existe et la clé vise sa clé primaire. */
  const links = new Map<SqlTable, Link[]>()
  for (const holder of tables) {
    links.set(holder, [])
    for (const fk of holder.foreignKeys) {
      const target = byName.get(lower(fk.table))
      const label = `${holder.name}.${fk.columns.join(', ')}`
      if (!target) {
        flag('missing-target', label)
      } else if (target.primaryKey.length === 0 || !sameSet(fk.refColumns.length ? fk.refColumns : target.primaryKey, target.primaryKey)
        || fk.columns.length !== target.primaryKey.length) {
        flag('not-key-target', label)
      } else {
        links.get(holder)!.push({ fk, holder, target })
      }
    }
  }

  /* Classement des tables, du plus spécifique au plus général. */
  const kinds = new Map<SqlTable, Kind>()
  for (const table of tables) {
    const inKey = links.get(table)!.filter((link) => link.target !== table && within(link.fk.columns, table.primaryKey))
    const covered = new Set(inKey.flatMap((link) => link.fk.columns.map(lower)))
    if (table.primaryKey.length === 0) kinds.set(table, 'entity')
    else if (inKey.length >= 2 && table.primaryKey.every((column) => covered.has(lower(column)))) kinds.set(table, 'junction')
    else if (inKey.length === 1 && sameSet(inKey[0]!.fk.columns, table.primaryKey)) kinds.set(table, 'subtype')
    else if (inKey.length === 1) kinds.set(table, 'weak')
    else {
      if (inKey.length >= 2) flag('mixed-key', table.name)
      kinds.set(table, 'entity')
    }
  }
  const keyLink = (table: SqlTable) =>
    links.get(table)!.find((link) => link.target !== table && within(link.fk.columns, table.primaryKey))
  // Une mère ou une entité forte doit rester une entité. Un cycle de sous-types aussi.
  for (const table of tables) {
    const kind = kinds.get(table)
    if (kind !== 'subtype' && kind !== 'weak') continue
    const seen = new Set<SqlTable>([table])
    let parent = keyLink(table)?.target
    let broken = !parent || kinds.get(parent) === 'junction'
    while (!broken && parent && kinds.get(parent) === 'subtype') {
      if (seen.has(parent)) broken = true
      seen.add(parent)
      parent = keyLink(parent)?.target
    }
    if (broken) kinds.set(table, 'entity')
  }

  /* Dictionnaire et entités. */
  const mcd: Mcd = { properties: [], entities: [], associations: [], specializations: [] }
  const overrides: Record<string, string> = {}
  const propertyNames = new Set<string>()
  const carrierNames = new Set<string>()
  const entityIds = new Map<SqlTable, string>()
  let nextId = 1
  const id = (prefix: string) => `${prefix}-${nextId++}`

  const addProperty = (table: SqlTable, column: SqlColumn): string => {
    const spec = column.spec
    if (!spec) flag('unknown-type', `${table.name}.${column.name} (${column.rawType || '?'})`)
    const type = spec ? conceptualTypeFor(spec) : 'texte'
    const size = spec && (spec.name === 'VARCHAR' || spec.name === 'CHAR') ? spec.length : undefined
    const name = propertyNames.has(lower(column.name)) ? uniqueName(`${column.name}_${table.name}`, propertyNames) : uniqueName(column.name, propertyNames)
    if (name !== column.name) flag('renamed', `${table.name}.${column.name} → ${name}`)
    const property: Property = { id: id('prop'), name, type, ...(size !== undefined ? { size } : {}) }
    mcd.properties.push(property)
    if (spec) {
      const actual = formatSqlType(sqlTypeForDialect(spec, dialect) ?? spec)
      const proposedSpec = parseSqlType(proposedSqlType(type, size, dialect))
      if (!proposedSpec || formatSqlType(proposedSpec) !== actual) overrides[property.id] = actual
    }
    return property.id
  }

  /** Colonnes que porte un lien (association, héritage) : elles quittent les attributs. */
  const linkedColumns = new Map<SqlTable, Set<string>>()
  const carried = (table: SqlTable) => linkedColumns.get(table) ?? new Set<string>()
  const carry = (table: SqlTable, columns: string[]) => {
    const set = carried(table)
    for (const column of columns) set.add(lower(column))
    linkedColumns.set(table, set)
  }

  /* Liens retenus : chaque clé étrangère utilisable devient une patte, sauf vers une jonction. */
  const ordinary: Link[] = []
  /** Clé étrangère obligatoire hors clé primaire d'une jonction : la cible d'une CIF. */
  const cifTargets = new Map<SqlTable, Link[]>()
  const required = (table: SqlTable, columns: string[]) =>
    columns.every((name) => table.columns.some((column) => lower(column.name) === lower(name) && column.notNull))
  for (const table of tables) {
    const kind = kinds.get(table)!
    const key = kind === 'subtype' || kind === 'weak' ? keyLink(table) : undefined
    for (const link of links.get(table)!) {
      const label = `${table.name}.${link.fk.columns.join(', ')}`
      if (kind === 'junction') {
        if (within(link.fk.columns, table.primaryKey) && link.target !== table) carry(table, link.fk.columns)
        else if (link.target !== table && kinds.get(link.target) !== 'junction' && required(table, link.fk.columns)) {
          carry(table, link.fk.columns)
          cifTargets.set(table, [...(cifTargets.get(table) ?? []), link])
        } else flag('junction-extra', label)
      } else if (kinds.get(link.target) === 'junction') flag('junction-target', label)
      else {
        carry(table, link.fk.columns)
        if (link !== key) ordinary.push(link)
      }
    }
  }

  for (const table of tables) {
    if (kinds.get(table) === 'junction') continue
    const entityId = id('ent')
    entityIds.set(table, entityId)
    const attributes: PropertyRef[] = []
    const isChild = kinds.get(table) === 'subtype'
    for (const column of table.columns) {
      if (carried(table).has(lower(column.name))) continue
      const isIdentifier = !isChild && table.primaryKey.some((key) => lower(key) === lower(column.name))
      attributes.push({ propertyId: addProperty(table, column), isIdentifier })
    }
    if (!isChild && !attributes.some((attribute) => attribute.isIdentifier)) flag('no-key', table.name)
    const entity: Entity = { id: entityId, name: uniqueName(table.name, carrierNames), attributes }
    mcd.entities.push(entity)
  }

  /* Spécialisations : les filles d'une même mère, regroupées. */
  const children = new Map<SqlTable, SqlTable[]>()
  for (const table of tables) {
    if (kinds.get(table) !== 'subtype') continue
    const parent = keyLink(table)!.target
    children.set(parent, [...(children.get(parent) ?? []), table])
  }
  for (const [parent, list] of children) {
    const specialization: Specialization = {
      id: id('spec'),
      parentId: entityIds.get(parent)!,
      childIds: list.map((child) => entityIds.get(child)!),
      coverage: 'partielle',
      // Une seule fille : seule la spécialisation partielle avec recouvrement est permise.
      disjunction: list.length === 1 ? 'recouvrement' : 'exclusive',
    }
    mcd.specializations!.push(specialization)
    flag('subtype', `${parent.name} (${list.map((child) => child.name).join(', ')})`)
  }

  /* Associations. */
  const addAssociation = (name: string, legs: Leg[], attributes: PropertyRef[]) => {
    const association: Association = { id: id('asso'), name: uniqueName(name, carrierNames), attributes, legs }
    mcd.associations.push(association)
    flag('naming', association.name)
    return association
  }
  const leg = (entityId: string, cardinality: Cardinality, extra: Partial<Leg> = {}): Leg =>
    ({ id: id('leg'), entityId, cardinality, ...extra })

  let relatives = 0
  for (const table of tables) {
    const kind = kinds.get(table)
    if (kind === 'weak') {
      const link = keyLink(table)!
      const role = rolePrefix(link)
      addAssociation(`${table.name}_${link.target.name}`, [
        leg(entityIds.get(table)!, { min: 1, max: 1 }, { relative: true }),
        leg(entityIds.get(link.target)!, { min: 0, max: 'n' }, role ? { role } : {}),
      ], [])
      flag('minimum', `${link.target.name} → ${table.name}`)
      relatives++
    } else if (kind === 'junction') {
      const inKey = links.get(table)!.filter((link) => link.target !== table && within(link.fk.columns, table.primaryKey))
      const targets = cifTargets.get(table) ?? []
      const all = [...inKey, ...targets]
      const reflexive = new Set(all.map((link) => link.target)).size < all.length
      const legs = all.map((link, i) => {
        const role = rolePrefix(link) ?? (reflexive ? `${lower(link.target.name)}${i + 1}` : undefined)
        if (reflexive && !rolePrefix(link)) flag('role', `${table.name} (${role})`)
        return leg(entityIds.get(link.target)!, { min: 0, max: 'n' }, role ? { role } : {})
      })
      const attributes = table.columns
        .filter((column) => !carried(table).has(lower(column.name)))
        .map((column) => ({ propertyId: addProperty(table, column), isIdentifier: false }))
      const association = addAssociation(table.name, legs, attributes)
      // La clé détermine chaque cible : {pattes de la clé} → patte hors clé.
      if (targets.length > 0) {
        const sourceLegIds = legs.slice(0, inKey.length).map((l) => l.id)
        association.cifs = legs.slice(inKey.length).map((target) => ({ id: id('cif'), sourceLegIds, targetLegId: target.id }))
        flag('cif', table.name)
      }
      flag('junction-minimum', table.name)
    }
  }

  for (const link of ordinary) {
    const { fk, holder, target } = link
    const columns = holder.columns.filter((column) => fk.columns.some((name) => lower(name) === lower(column.name)))
    const required = columns.length === fk.columns.length && columns.every((column) => column.notNull)
    const unique = holder.uniques.some((set) => sameSet(set, fk.columns))
    let targetRole = rolePrefix(link)
    let holderRole: string | undefined
    if (holder === target) {
      // Règle 16 : deux pattes sur la même entité demandent deux rôles distincts.
      targetRole ??= fk.columns.length === 1 ? fk.columns[0] : 'cible'
      holderRole = lower(targetRole) === lower(holder.name) ? 'source' : lower(holder.name)
      flag('role', `${holder.name} (${holderRole})`)
    }
    addAssociation(`${holder.name}_${target.name}`, [
      leg(entityIds.get(holder)!, { min: required ? 1 : 0, max: 1 }, holderRole ? { role: holderRole } : {}),
      leg(entityIds.get(target)!, { min: 0, max: unique ? 1 : 'n' }, targetRole ? { role: targetRole } : {}),
    ], [])
    flag('minimum', `${target.name} → ${holder.name}`)
  }

  if (mcd.specializations!.length === 0) delete mcd.specializations

  const toCheck = [
    ...schema.notes.map(noteText),
    ...[...issues].map(([issue, items]) => issueText(issue, items.join(', '))),
  ]
  return {
    state: { mcd, layout: placeNodes(mcd) },
    mpdSettings: { dialect, overrides },
    report: {
      reconstructed: {
        entities: mcd.entities.length,
        associations: mcd.associations.length,
        specializations: mcd.specializations?.length ?? 0,
        relatives,
      },
      toCheck,
    },
  }
}
