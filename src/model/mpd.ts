import { quoteSqlName } from './sqlIdentifiers'
import { sourcePropertyId } from './mld'
import { parseSqlType, sqlTypeForDialect, formatSqlType, isIntegerType } from './sqlTypes'
import { t } from "../i18n/runtime"
import type { AttributeType } from './mcd'
import type { MldColumn, MldTable } from './mld'
import { sanitizeSqlName, SQL_RESERVED_WORDS } from './sql'

/**
 * MPD : le modèle physique. Structure dérivée du MLD (jamais éditée),
 * plus une couche de mappage de types éditable et mémorisée : le
 * dialecte et les surcharges de type par colonne. C'est ici, et
 * seulement ici, que les types conceptuels deviennent des types SQL.
 */

export type SqlDialect = 'mysql' | 'postgresql' | 'sqlite'

export const SQL_DIALECTS: readonly { id: SqlDialect; label: string }[] = [
  { id: 'mysql', get label() { return t("MySQL") } },
  { id: 'postgresql', get label() { return t("PostgreSQL") } },
  // SQLite : une base dans un fichier, rien à installer. Pour débuter.
  { id: 'sqlite', get label() { return t("SQLite") } },
]

/**
 * Passage d'une spécialisation au MLD, choisi pour tout le document :
 * une table par sous-type (clé héritée de la mère), une table unique
 * avec discriminant, ou les attributs de la mère poussés dans chaque fille.
 */
export const INHERITANCE_STRATEGIES = ['subtype-tables', 'single-table', 'push-down'] as const
export type InheritanceStrategy = (typeof INHERITANCE_STRATEGIES)[number]
export const DEFAULT_INHERITANCE_STRATEGY: InheritanceStrategy = 'subtype-tables'

/** Réglages mémorisés : dialecte + surcharges par colonne (id stable). */
export interface MpdSettings {
  dialect: SqlDialect
  overrides: Record<string, string>
  identity?: Record<string, boolean>
  /** Absent : stratégie par défaut, la table par sous-type. */
  inheritance?: InheritanceStrategy
  /** ON DELETE et ON UPDATE, par clé étrangère (groupe de la patte). Absent : rien d'écrit. */
  foreignKeyActions?: Record<string, ForeignKeyActions>
  /** Habitudes d'écriture du script. Absent : comme avant. */
  sqlStyle?: SqlStyle
}

/** Actions d'une clé étrangère. NO ACTION, le défaut des bases, ne s'écrit pas. */
export const FOREIGN_KEY_ACTIONS = ['cascade', 'set-null', 'restrict'] as const
export type ForeignKeyAction = (typeof FOREIGN_KEY_ACTIONS)[number]
export interface ForeignKeyActions {
  onDelete?: ForeignKeyAction
  onUpdate?: ForeignKeyAction
}

/**
 * Écriture du script : guillemets seulement quand un nom en a besoin,
 * mots-clés en minuscules, noms de contraintes à la Laravel
 * (`table_colonne_foreign`). Chaque champ absent garde l'écriture d'avant.
 */
export interface SqlStyle {
  quoting?: 'needed'
  keywords?: 'lower'
  constraintNames?: 'laravel'
}

export const DEFAULT_MPD_SETTINGS: MpdSettings = { dialect: 'mysql', overrides: {} }

/** Type SQL proposé pour un type conceptuel, selon le dialecte. */
export function proposedSqlType(type: AttributeType, size: number | undefined, dialect: SqlDialect): string {
  if (dialect === 'sqlite') return proposedSqliteType(type)
  switch (type) {
    case 'texte':
      return `VARCHAR(${size ?? 255})`
    case 'entier':
      return dialect === 'mysql' ? 'INT' : 'INTEGER'
    case 'decimal':
      return dialect === 'mysql' ? 'DECIMAL(10,2)' : 'NUMERIC(10,2)'
    case 'booleen':
      // TINYINT(1) est l'alias BOOLEAN de MySQL.
      return dialect === 'mysql' ? 'TINYINT(1)' : 'BOOLEAN'
    case 'date':
      return 'DATE'
    case 'datetime':
      return dialect === 'mysql' ? 'DATETIME' : 'TIMESTAMP'
    case 'heure':
      return 'TIME'
  }
}

/**
 * SQLite range tout dans cinq affinités. Une date ou une heure s'écrit
 * en texte (AAAA-MM-JJ), un booléen en entier 0 ou 1 : le MCD garde son
 * type conceptuel, seul le type SQL change.
 */
function proposedSqliteType(type: AttributeType): string {
  switch (type) {
    case 'entier': case 'booleen': return 'INTEGER'
    case 'decimal': return 'NUMERIC(10,2)'
    case 'texte': case 'date': case 'datetime': case 'heure': return 'TEXT'
  }
}

export interface MpdColumn {
  id: string
  name: string
  conceptualType: AttributeType
  /** Type SQL proposé par le mappage du dialecte. */
  proposedType: string
  /** Type SQL final : la surcharge de l'utilisateur, sinon la proposition. */
  sqlType: string
  overridden: boolean
  isPrimaryKey: boolean
  nullable: boolean
  /** PK simple, entière, sans surcharge : auto-incrément pertinent. */
  autoIncrement: boolean
  references?: MldColumn['references']
  /** ON DELETE / ON UPDATE de la clé étrangère, d'après les réglages. */
  actions?: ForeignKeyActions
}

export interface MpdTable {
  id: string
  name: string
  columns: MpdColumn[]
}

/** Dérive le MPD : structure du MLD + types SQL selon les réglages. */
export function buildMpd(tables: MldTable[], settings: MpdSettings): MpdTable[] {
  return tables.map((table) => {
    const primaryKeys = table.columns.filter((c) => c.isPrimaryKey)
    return {
      id: table.id,
      name: table.name,
      columns: table.columns.map((column): MpdColumn => {
        const proposed = proposedSqlType(column.type, column.size, settings.dialect)
        // Une FK hérite du type physique de la colonne visée, même si celui-ci change en direct.
        const sourceId = sourcePropertyId(column, tables)
        const override = (settings.overrides[column.id] ?? settings.overrides[sourceId])?.trim()
        const overridden = override !== undefined && override !== ''
        const explicitIdentity = settings.identity?.[sourceId]
        const parsed = parseSqlType(overridden ? override : proposed)
        const translated = parsed && sqlTypeForDialect(parsed, settings.dialect)
        const finalType = translated ? formatSqlType(translated) : overridden ? override : proposed
        const autoIncrement =
          column.isPrimaryKey &&
          primaryKeys.length === 1 &&
          column.references === undefined &&
          (explicitIdentity === true ? !!parsed && isIntegerType(parsed.name) : explicitIdentity !== false && column.type === 'entier' && !overridden)
        return {
          id: column.id,
          name: column.name,
          conceptualType: column.type,
          proposedType: proposed,
          sqlType: finalType,
          overridden,
          isPrimaryKey: column.isPrimaryKey,
          nullable: column.nullable,
          autoIncrement,
          references: column.references,
          ...(column.references && settings.foreignKeyActions?.[column.references.group]
            ? { actions: settings.foreignKeyActions[column.references.group] }
            : {}),
        }
      }),
    }
  })
}

/**
 * Tri topologique : une table est créée après celles qu'elle
 * référence (auto-référence permise). En cas de cycle, l'ordre
 * d'origine est conservé pour le reste. Avec les clés étrangères en
 * ALTER TABLE l'ordre des CREATE importe moins, mais celui des DROP
 * reste sensible.
 */
export function sortForCreation(tables: MpdTable[]): MpdTable[] {
  const remaining = new Map(tables.map((table) => [table.id, table]))
  const dependencies = new Map<string, string[]>(
    tables.map((table) => [
      table.id,
      table.columns
        .filter((c) => c.references !== undefined && c.references.tableId !== table.id)
        .map((c) => c.references?.tableId ?? ''),
    ]),
  )
  const sorted: MpdTable[] = []
  while (remaining.size > 0) {
    let progressed = false
    for (const [id, table] of remaining) {
      const blocked = (dependencies.get(id) ?? []).some((dep) => remaining.has(dep))
      if (!blocked) {
        sorted.push(table)
        remaining.delete(id)
        progressed = true
      }
    }
    if (!progressed) {
      sorted.push(...remaining.values())
      break
    }
  }
  return sorted
}

export interface SqlOptions {
  includeDrops: boolean
  /** Écriture du script (`MpdSettings.sqlStyle`). Absente : comme avant. */
  style?: SqlStyle
}

const ACTION_SQL: Record<ForeignKeyAction, string> = { cascade: 'CASCADE', 'set-null': 'SET NULL', restrict: 'RESTRICT' }

/** Les deux outils d'écriture d'un script : mots-clés et noms. */
function writers(dialect: SqlDialect, style: SqlStyle | undefined) {
  const kw = (text: string) => (style?.keywords === 'lower' ? text.toLowerCase() : text)
  const q = (name: string) => {
    const clean = sanitizeSqlName(name)
    // Un nom sûr, qui n'est pas un mot réservé, peut se passer de guillemets.
    const bare = style?.quoting === 'needed' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(clean) && !SQL_RESERVED_WORDS.has(clean.toLowerCase())
    return bare ? clean : quoteSqlName(name, dialect)
  }
  const actions = (column: MpdColumn | undefined) => {
    const parts: string[] = []
    if (column?.actions?.onDelete) parts.push(kw(`ON DELETE ${ACTION_SQL[column.actions.onDelete]}`))
    if (column?.actions?.onUpdate) parts.push(kw(`ON UPDATE ${ACTION_SQL[column.actions.onUpdate]}`))
    return parts.length > 0 ? ' ' + parts.join(' ') : ''
  }
  return { kw, q, actions }
}

/**
 * Dérivation pure MPD → SQL. Les CREATE TABLE d'abord (types, NOT
 * NULL, clé primaire, auto-incrément adapté au dialecte), puis toutes
 * les clés étrangères en ALTER TABLE ADD CONSTRAINT, avec des noms
 * lisibles et déterministes. DROP TABLE IF EXISTS optionnels, en
 * ordre inverse des dépendances.
 */
export function mpdToSql(tables: MpdTable[], dialect: SqlDialect, options: SqlOptions): string {
  if (dialect === 'sqlite') return sqliteScript(tables, options)
  const { kw, q, actions } = writers(dialect, options.style)
  const ordered = sortForCreation(tables)
  const parts: string[] = []

  if (options.includeDrops) {
    parts.push([...ordered].reverse().map((table) => `${kw('DROP TABLE IF EXISTS')} ${q(table.name)};`).join('\n'))
  }

  for (const table of ordered) {
    const lines: string[] = []
    for (const column of table.columns) {
      let typePart = column.sqlType
      if (column.autoIncrement && dialect === 'postgresql') {
        // SERIAL remplace le type et porte l'auto-incrément.
        typePart = column.sqlType === 'BIGINT' ? 'BIGSERIAL' : column.sqlType === 'SMALLINT' ? 'SMALLSERIAL' : 'SERIAL'
      }
      const autoIncrementPart = column.autoIncrement && dialect === 'mysql' ? ' ' + kw('AUTO_INCREMENT') : ''
      const nullability = column.nullable ? '' : ' ' + kw('NOT NULL')
      lines.push(`  ${q(column.name)} ${kw(typePart)}${nullability}${autoIncrementPart}`)
    }
    const primaryKey = table.columns.filter((c) => c.isPrimaryKey)
    if (primaryKey.length > 0) {
      lines.push(`  ${kw('PRIMARY KEY')} (${primaryKey.map((c) => q(c.name)).join(', ')})`)
    }
    parts.push(`${kw('CREATE TABLE')} ${q(table.name)} (\n${lines.join(',\n')}\n);`)
  }

  // Clés étrangères après toutes les créations : plus de contrainte
  // d'ordre. Un groupe (une patte d'origine) = une contrainte.
  const alterStatements = foreignConstraints(tables, options.style).map(({ table, columns, targetName, name }) => {
    const local = columns.map((c) => q(c.name)).join(', ')
    const foreign = columns.map((c) => q(c.references?.columnName ?? '')).join(', ')
    return `${kw('ALTER TABLE')} ${q(table.name)}\n  ${kw('ADD CONSTRAINT')} ${q(name)} ${kw('FOREIGN KEY')} (${local}) ${kw('REFERENCES')} ${q(targetName)} (${foreign})${actions(columns[0])};`
  })
  if (alterStatements.length > 0) {
    parts.push(alterStatements.join('\n\n'))
  }

  return parts.join('\n\n')
}

/**
 * Script SQLite. SQLite ne sait pas ajouter une contrainte après coup :
 * les clés étrangères s'écrivent dans le CREATE TABLE, et `PRAGMA
 * foreign_keys = ON` les fait vérifier (SQLite les ignore sans lui). Un
 * identifiant entier auto-incrémenté devient `INTEGER PRIMARY KEY
 * AUTOINCREMENT`, sur la colonne elle-même.
 */
function sqliteScript(tables: MpdTable[], options: SqlOptions): string {
  const { kw, q, actions } = writers('sqlite', options.style)
  const ordered = sortForCreation(tables)
  const constraints = foreignConstraints(tables, options.style)
  const parts: string[] = [kw('PRAGMA foreign_keys = ON;')]
  if (options.includeDrops) {
    parts.push([...ordered].reverse().map((table) => `${kw('DROP TABLE IF EXISTS')} ${q(table.name)};`).join('\n'))
  }
  for (const table of ordered) {
    const inlineKey = table.columns.find((column) => column.autoIncrement && column.sqlType === 'INTEGER')
    const lines = table.columns.map((column) => column === inlineKey
      ? `  ${q(column.name)} ${kw('INTEGER PRIMARY KEY AUTOINCREMENT')}`
      : `  ${q(column.name)} ${kw(column.sqlType)}${column.nullable ? '' : ' ' + kw('NOT NULL')}`)
    const primaryKey = table.columns.filter((column) => column.isPrimaryKey)
    if (!inlineKey && primaryKey.length > 0) lines.push(`  ${kw('PRIMARY KEY')} (${primaryKey.map((column) => q(column.name)).join(', ')})`)
    for (const { columns, targetName, name } of constraints.filter((constraint) => constraint.table.id === table.id)) {
      const local = columns.map((column) => q(column.name)).join(', ')
      const foreign = columns.map((column) => q(column.references?.columnName ?? '')).join(', ')
      lines.push(`  ${kw('CONSTRAINT')} ${q(name)} ${kw('FOREIGN KEY')} (${local}) ${kw('REFERENCES')} ${q(targetName)} (${foreign})${actions(columns[0])}`)
    }
    parts.push(`${kw('CREATE TABLE')} ${q(table.name)} (\n${lines.join(',\n')}\n);`)
  }
  return parts.join('\n\n')
}

/** Les mêmes noms déterministes pour créer et retirer uniquement nos contraintes. */
export function foreignConstraints(tables: MpdTable[], style?: SqlStyle): { table: MpdTable; columns: MpdColumn[]; targetName: string; name: string }[] {
  const constraints: { table: MpdTable; columns: MpdColumn[]; targetName: string; name: string }[] = []
  const usedConstraintNames = new Set<string>()
  for (const table of sortForCreation(tables)) {
    const groups = new Map<string, MpdColumn[]>()
    for (const column of table.columns) {
      if (column.references) {
        const group = groups.get(column.references.group)
        if (group) {
          group.push(column)
        } else {
          groups.set(column.references.group, [column])
        }
      }
    }
    for (const columns of groups.values()) {
      const first = columns[0]!
      const targetName = first.references?.tableName ?? ''
      // fk_table_cible, ou table_colonne_foreign à la manière de Laravel.
      const base = style?.constraintNames === 'laravel'
        ? `${sanitizeSqlName(table.name)}_${sanitizeSqlName(first.name)}_foreign`
        : `fk_${sanitizeSqlName(table.name)}_${sanitizeSqlName(targetName)}`
      let constraintName = base.toLowerCase().slice(0, 60)
      let n = 2
      while (usedConstraintNames.has(constraintName)) {
        constraintName = base.toLowerCase().slice(0, 55) + `_${n}`
        n += 1
      }
      usedConstraintNames.add(constraintName)
      constraints.push({ table, columns, targetName, name: constraintName })
    }
  }
  return constraints
}
