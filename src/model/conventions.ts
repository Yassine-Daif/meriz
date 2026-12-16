import type { Association, ColumnCase, ForeignKeyFormat, Mcd, ModelConventions, PluralLanguage, TableCase } from './mcd'
import type { MldTable } from './mld'
import { pluralizeName, singularizeName, uniqueName, words } from './names'

/**
 * Conventions du modèle : les habitudes de modélisation choisies pour un
 * document.
 *
 * Meriz part de Merise. Mais un prof qui passe d'UML au relationnel met
 * `id` dans chaque table et nomme ses tables au pluriel, et c'est une
 * façon d'enseigner aussi juste qu'une autre. Chaque habitude est une
 * règle à part, éteinte par défaut : un document sans conventions se
 * comporte exactement comme avant.
 *
 * Deux styles sont proposés à l'écran, « Merise classique » (aucune
 * règle) et « Souple ». Le style se déduit des règles, il n'est jamais
 * stocké : le code teste les règles, pas un nom de style.
 *
 * Règles de nommage (révision 2) : format des clés étrangères (place_id,
 * id_place, placeId, PlaceId), entité au singulier dans les clés,
 * écriture et préfixe des tables, nom des tables de jonction, écriture
 * des colonnes. Elles ne touchent qu'au passage du MCD au MLD : le MCD de
 * l'élève ne change jamais.
 */

export type ConventionStyle = 'classic' | 'flexible' | 'custom'

const NO_CONVENTIONS: ModelConventions = {}

export function conventionsOf(mcd: Mcd): ModelConventions {
  return mcd.conventions ?? NO_CONVENTIONS
}

/** Les règles du style Souple, en plus des noms et réglages déjà choisis. */
export function flexibleConventions(language: PluralLanguage, current: ModelConventions = NO_CONVENTIONS): ModelConventions {
  return {
    ...current,
    sharedAttributeNames: true,
    customTableNames: true,
    pluralTables: language,
    foreignKeyFormat: 'entity_key',
    singularKeys: true,
    tableCase: 'snake',
    revision: 2,
  }
}

/** Aucune règle. Les noms choisis sont gardés, pour un retour arrière sans perte. */
export function classicConventions(current: ModelConventions = NO_CONVENTIONS): ModelConventions {
  return {
    ...(current.tableNames ? { tableNames: current.tableNames } : {}),
    ...(current.keyNames ? { keyNames: current.keyNames } : {}),
  }
}

/** Les règles réglables, sans les noms choisis ni la révision. */
function activeRules(conventions: ModelConventions): unknown[] {
  return [
    conventions.sharedAttributeNames, conventions.customTableNames, conventions.pluralTables,
    conventions.foreignKeyFormat, conventions.singularKeys, conventions.tableCase,
    conventions.tablePrefix, conventions.junctionNames, conventions.columnCase, conventions.mldNotation,
  ]
}

/**
 * Souple : toutes les règles du style Souple, avec ou sans réglage en
 * plus (préfixe, jonctions, colonnes). Classique : aucune règle.
 */
export function conventionStyle(conventions: ModelConventions): ConventionStyle {
  if (activeRules(conventions).every((rule) => rule === undefined)) return 'classic'
  const flexible = [
    conventions.sharedAttributeNames, conventions.customTableNames, conventions.pluralTables,
    conventions.foreignKeyFormat, conventions.singularKeys, conventions.tableCase,
  ]
  return flexible.every((rule) => rule !== undefined) ? 'flexible' : 'custom'
}

function nonEmptyNames(names: Record<string, string> | undefined): Record<string, string> {
  // Le nom se garde tel que saisi (une espace en cours de frappe reste),
  // seul un nom vide disparaît.
  return Object.fromEntries(Object.entries(names ?? {}).filter(([, name]) => name.trim() !== ''))
}

/**
 * Un réglage vide disparaît : le fichier d'un document classique ne
 * change pas. Dès qu'une règle est active, la révision 2 est posée.
 */
export function normalizeConventions(conventions: ModelConventions): ModelConventions | undefined {
  const tableNames = nonEmptyNames(conventions.tableNames)
  const keyNames = nonEmptyNames(conventions.keyNames)
  const rules: ModelConventions = {
    ...(conventions.sharedAttributeNames ? { sharedAttributeNames: true } : {}),
    ...(conventions.customTableNames ? { customTableNames: true } : {}),
    ...(conventions.pluralTables ? { pluralTables: conventions.pluralTables } : {}),
    ...(conventions.foreignKeyFormat ? { foreignKeyFormat: conventions.foreignKeyFormat } : {}),
    ...(conventions.singularKeys ? { singularKeys: true } : {}),
    ...(conventions.tableCase ? { tableCase: conventions.tableCase } : {}),
    ...(conventions.tablePrefix && conventions.tablePrefix.trim() !== '' ? { tablePrefix: conventions.tablePrefix } : {}),
    ...(conventions.junctionNames ? { junctionNames: conventions.junctionNames } : {}),
    ...(conventions.columnCase ? { columnCase: conventions.columnCase } : {}),
    ...(conventions.mldNotation ? { mldNotation: conventions.mldNotation } : {}),
  }
  const result: ModelConventions = {
    ...rules,
    ...(Object.keys(rules).length > 0 ? { revision: 2 } : {}),
    ...(Object.keys(tableNames).length > 0 ? { tableNames } : {}),
    ...(Object.keys(keyNames).length > 0 ? { keyNames } : {}),
  }
  return Object.keys(result).length > 0 ? result : undefined
}

/**
 * Un document Souple d'avant la révision 2 (les trois premières règles,
 * sans révision) reçoit les nouveaux défauts du style Souple : sa clé
 * vers Places devient place_id sans que le prof touche à rien.
 */
export function upgradeConventions(conventions: ModelConventions): ModelConventions {
  if (conventions.revision === 2 || !conventions.sharedAttributeNames || !conventions.customTableNames || !conventions.pluralTables) {
    return conventions
  }
  return flexibleConventions(conventions.pluralTables, conventions)
}

/* ------------------------------------------------------------------ */
/* Écriture des noms                                                   */

function capitalized(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

/** Écrit un nom dans un style : snake_case, MAJUSCULES, PascalCase ou camelCase. */
export function writeName(name: string, style: TableCase | ColumnCase): string {
  const parts = words(name)
  if (parts.length === 0) return name
  switch (style) {
    case 'snake': return parts.join('_').toLowerCase()
    case 'upper': return parts.join('_').toUpperCase()
    case 'pascal': return parts.map(capitalized).join('')
    case 'camel': return parts.map((word, index) => (index === 0 ? word.toLowerCase() : capitalized(word))).join('')
  }
}

/** Langue du singulier des clés : celle du pluriel des tables, sinon le français. */
function keyLanguage(conventions: ModelConventions): PluralLanguage {
  return conventions.pluralTables ?? 'fr'
}

/**
 * Nom d'une entité dans ses clés étrangères : le nom choisi, sinon le nom
 * de l'entité, au singulier si la règle est active.
 */
export function keyNameFor(mcd: Mcd, entityId: string, entityName: string): string {
  const conventions = conventionsOf(mcd)
  const chosen = conventions.keyNames?.[entityId]?.trim()
  if (chosen) return chosen
  return computedKeyName(mcd, entityName)
}

/** Nom calculé d'une entité dans ses clés, sans le nom choisi. */
export function computedKeyName(mcd: Mcd, entityName: string): string {
  const conventions = conventionsOf(mcd)
  const name = entityName.trim()
  return conventions.singularKeys && name !== '' ? singularizeName(name, keyLanguage(conventions)) : name
}

/** Assemble le nom d'une clé selon le format : place_id, id_place, placeId, PlaceId. */
export function formatForeignKey(format: ForeignKeyFormat, entity: string, key: string): string {
  switch (format) {
    case 'entity_key': return writeName(`${entity} ${key}`, 'snake')
    case 'key_entity': return writeName(`${key} ${entity}`, 'snake')
    case 'camel': return writeName(`${entity} ${key}`, 'camel')
    case 'pascal': return writeName(`${entity} ${key}`, 'pascal')
  }
}

/**
 * Nom d'une colonne de clé étrangère quand un format est choisi, ou null
 * pour garder le nommage d'avant. Un rôle sur la patte passe avant le nom
 * de l'entité : un rôle « birth_place » donne birth_place_id.
 */
export function foreignKeyName(mcd: Mcd, target: { entityId: string; entityName: string; keyName: string; role?: string }): string | null {
  const format = conventionsOf(mcd).foreignKeyFormat
  if (!format) return null
  const base = target.role?.trim() || keyNameFor(mcd, target.entityId, target.entityName)
  return formatForeignKey(format, base, target.keyName)
}

/* ------------------------------------------------------------------ */
/* Noms de table                                                       */

/** Une association devient une table, sauf la binaire à une patte de max 1 (règle 2). */
export function becomesTable(association: Association): boolean {
  return association.legs.length >= 2 && !(association.legs.length === 2 && association.legs.some((leg) => leg.cardinality.max === 1))
}

/** Une règle touche-t-elle aux noms de table ? */
export function hasTableNaming(conventions: ModelConventions): boolean {
  return Boolean(conventions.customTableNames || conventions.pluralTables || conventions.tableCase || conventions.tablePrefix || conventions.junctionNames)
}

/** Le nom choisi pour la table d'un porteur, s'il y en a un et que la règle est active. */
export function chosenTableName(mcd: Mcd, ownerId: string): string | null {
  const conventions = conventionsOf(mcd)
  if (!conventions.customTableNames) return null
  const name = conventions.tableNames?.[ownerId]?.trim() ?? ''
  return name === '' ? null : name
}

/** Nom de table avant le préfixe : pluriel d'une entité, puis écriture choisie. */
function baseTableName(mcd: Mcd, ownerId: string, ownerName: string): string {
  const conventions = conventionsOf(mcd)
  const isEntity = mcd.entities.some((entity) => entity.id === ownerId)
  const trimmed = ownerName.trim()
  if (trimmed === '') return ownerName
  const plural = conventions.pluralTables && isEntity ? pluralizeName(trimmed, conventions.pluralTables) : ownerName
  return conventions.tableCase ? writeName(plural, conventions.tableCase) : plural
}

/**
 * Nom d'une table de jonction tiré de ses entités : leurs tables
 * (people_places), ou leurs noms au singulier par ordre alphabétique
 * (place_person, l'habitude de Laravel).
 */
function junctionTableName(mcd: Mcd, association: Association): string | null {
  const conventions = conventionsOf(mcd)
  const entities = association.legs
    .map((leg) => mcd.entities.find((entity) => entity.id === leg.entityId))
    .filter((entity) => entity !== undefined)
  if (entities.length < 2) return null
  if (conventions.junctionNames === 'tables') {
    return entities.map((entity) => chosenTableName(mcd, entity.id) ?? baseTableName(mcd, entity.id, entity.name)).join('_')
  }
  return entities
    .map((entity) => writeName(singularizeName(entity.name.trim(), keyLanguage(conventions)), 'snake'))
    .sort()
    .join('_')
}

/**
 * Nom calculé d'une table, sans le nom choisi : le pluriel pour une
 * entité si la règle est active, le nom du porteur sinon (un verbe ne se
 * met pas au pluriel), ou le nom tiré des entités pour une jonction.
 * Puis l'écriture choisie et le préfixe.
 */
export function computedTableName(mcd: Mcd, ownerId: string, ownerName: string): string {
  const conventions = conventionsOf(mcd)
  const association = conventions.junctionNames ? mcd.associations.find((candidate) => candidate.id === ownerId) : undefined
  const name = (association && becomesTable(association) ? junctionTableName(mcd, association) : null) ?? baseTableName(mcd, ownerId, ownerName)
  return conventions.tablePrefix && name.trim() !== '' ? conventions.tablePrefix.trim() + name : name
}

export function tableNameFor(mcd: Mcd, ownerId: string, ownerName: string): string {
  return chosenTableName(mcd, ownerId) ?? computedTableName(mcd, ownerId, ownerName)
}

/**
 * Donne aux tables du MLD leur nom final, aux colonnes l'écriture
 * choisie, et aux clés étrangères le nom de la table et de la colonne
 * qu'elles visent. Sans règle de nom, les tables ressortent telles
 * quelles.
 */
export function applyTableNames(tables: MldTable[], mcd: Mcd): MldTable[] {
  const conventions = conventionsOf(mcd)
  const columnCase = conventions.columnCase
  if (!hasTableNaming(conventions) && !columnCase) return tables
  const names = new Map(tables.map((table) => [table.id, hasTableNaming(conventions) ? tableNameFor(mcd, table.id, table.name) : table.name]))
  // Écriture des colonnes : une clé déjà mise au format choisi garde son nom.
  const columnNames = new Map(tables.map((table) => {
    const used = new Set<string>()
    const renamed = new Map<string, string>()
    for (const column of table.columns) {
      const keep = !columnCase || (column.references && conventions.foreignKeyFormat)
      renamed.set(column.name, uniqueName(keep ? column.name : writeName(column.name, columnCase), used))
    }
    return [table.id, renamed]
  }))
  return tables.map((table) => ({
    ...table,
    name: names.get(table.id) ?? table.name,
    columns: table.columns.map((column) => ({
      ...column,
      name: columnNames.get(table.id)?.get(column.name) ?? column.name,
      ...(column.references
        ? {
            references: {
              ...column.references,
              tableName: names.get(column.references.tableId) ?? column.references.tableName,
              columnName: columnNames.get(column.references.tableId)?.get(column.references.columnName) ?? column.references.columnName,
            },
          }
        : {}),
    })),
  }))
}
