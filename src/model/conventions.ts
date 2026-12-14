import type { Mcd, ModelConventions, PluralLanguage } from './mcd'
import type { MldTable } from './mld'
import { pluralizeName } from './names'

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
 * règle) et « Souple » (toutes). Le style se déduit des règles, il n'est
 * jamais stocké : le code teste les règles, pas un nom de style.
 */

export type ConventionStyle = 'classic' | 'flexible' | 'custom'

const NO_CONVENTIONS: ModelConventions = {}

export function conventionsOf(mcd: Mcd): ModelConventions {
  return mcd.conventions ?? NO_CONVENTIONS
}

/** Toutes les règles, avec la langue du pluriel. Les noms déjà choisis restent. */
export function flexibleConventions(language: PluralLanguage, current: ModelConventions = NO_CONVENTIONS): ModelConventions {
  return {
    sharedAttributeNames: true,
    customTableNames: true,
    pluralTables: language,
    ...(current.tableNames ? { tableNames: current.tableNames } : {}),
  }
}

/** Aucune règle. Les noms de table choisis sont gardés, pour un retour arrière sans perte. */
export function classicConventions(current: ModelConventions = NO_CONVENTIONS): ModelConventions {
  return current.tableNames ? { tableNames: current.tableNames } : {}
}

export function conventionStyle(conventions: ModelConventions): ConventionStyle {
  const rules = [conventions.sharedAttributeNames, conventions.customTableNames, conventions.pluralTables]
  if (rules.every((rule) => rule === undefined)) return 'classic'
  if (rules.every((rule) => rule !== undefined)) return 'flexible'
  return 'custom'
}

/** Un réglage vide disparaît : le fichier d'un document classique ne change pas. */
export function normalizeConventions(conventions: ModelConventions): ModelConventions | undefined {
  // Le nom se garde tel que saisi (une espace en cours de frappe reste),
  // seul un nom vide disparaît.
  const tableNames = Object.fromEntries(
    Object.entries(conventions.tableNames ?? {}).filter(([, name]) => name.trim() !== ''),
  )
  const result: ModelConventions = {
    ...(conventions.sharedAttributeNames ? { sharedAttributeNames: true } : {}),
    ...(conventions.customTableNames ? { customTableNames: true } : {}),
    ...(conventions.pluralTables ? { pluralTables: conventions.pluralTables } : {}),
    ...(Object.keys(tableNames).length > 0 ? { tableNames } : {}),
  }
  return Object.keys(result).length > 0 ? result : undefined
}

/** Le nom choisi pour la table d'un porteur, s'il y en a un et que la règle est active. */
export function chosenTableName(mcd: Mcd, ownerId: string): string | null {
  const conventions = conventionsOf(mcd)
  if (!conventions.customTableNames) return null
  const name = conventions.tableNames?.[ownerId]?.trim() ?? ''
  return name === '' ? null : name
}

/**
 * Nom calculé d'une table, sans le nom choisi : le pluriel pour une
 * entité si la règle est active, le nom du porteur sinon. Une
 * association garde son nom : un verbe ne se met pas au pluriel.
 */
export function computedTableName(mcd: Mcd, ownerId: string, ownerName: string): string {
  const language = conventionsOf(mcd).pluralTables
  const isEntity = mcd.entities.some((entity) => entity.id === ownerId)
  return language && isEntity && ownerName.trim() !== '' ? pluralizeName(ownerName.trim(), language) : ownerName
}

export function tableNameFor(mcd: Mcd, ownerId: string, ownerName: string): string {
  return chosenTableName(mcd, ownerId) ?? computedTableName(mcd, ownerId, ownerName)
}

/**
 * Donne aux tables du MLD leur nom final, et aux clés étrangères le nom
 * de la table qu'elles visent. Sans règle de nom, les tables ressortent
 * telles quelles.
 */
export function applyTableNames(tables: MldTable[], mcd: Mcd): MldTable[] {
  const conventions = conventionsOf(mcd)
  if (!conventions.customTableNames && !conventions.pluralTables) return tables
  const names = new Map(tables.map((table) => [table.id, tableNameFor(mcd, table.id, table.name)]))
  return tables.map((table) => ({
    ...table,
    name: names.get(table.id) ?? table.name,
    columns: table.columns.map((column) =>
      column.references
        ? { ...column, references: { ...column.references, tableName: names.get(column.references.tableId) ?? column.references.tableName } }
        : column,
    ),
  }))
}
