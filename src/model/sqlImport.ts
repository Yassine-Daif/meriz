import type { SqlDialect } from './mpd'
import { parseSqlType } from './sqlTypes'
import type { SqlTypeSpec } from './sqlTypes'

/**
 * Lecteur de script SQL de création de base (MySQL et PostgreSQL), pour
 * la rétro-ingénierie vers un MCD. Il ne garde que la structure : tables,
 * colonnes, types, clés primaires, clés étrangères et unicités. Tout le
 * reste est ignoré et compté. Il ne lève jamais d'exception : une
 * instruction illisible devient une note, et la lecture continue.
 */

export interface SqlColumn {
  name: string
  /** Type tel qu'écrit dans le script. */
  rawType: string
  /** Type reconnu, ou null s'il n'a pas d'équivalent dans Meriz. */
  spec: SqlTypeSpec | null
  notNull: boolean
  autoIncrement: boolean
}

export interface SqlForeignKey {
  columns: string[]
  table: string
  /** Colonnes visées. Vide : la clé primaire de la table visée. */
  refColumns: string[]
}

export interface SqlTable {
  name: string
  columns: SqlColumn[]
  primaryKey: string[]
  foreignKeys: SqlForeignKey[]
  uniques: string[][]
}

export type SqlNote =
  | { kind: 'ignored'; statements: string[] }
  | { kind: 'unreadable'; excerpt: string }
  | { kind: 'unknown-alter'; table: string }

export interface SqlSchema {
  dialect: SqlDialect
  tables: SqlTable[]
  notes: SqlNote[]
}

/* ------------------------------------------------------------------ */
/* Découpage en jetons                                                 */

type Token =
  | { kind: 'word'; value: string; quoted: boolean }
  | { kind: 'string'; value: string }
  | { kind: 'symbol'; value: string }

function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  const closing: Record<string, string> = { '`': '`', '"': '"', '[': ']' }
  while (i < text.length) {
    const char = text[i]!
    const next = text[i + 1]
    if (/\s/.test(char)) {
      i++
    } else if ((char === '-' && next === '-') || char === '#') {
      while (i < text.length && text[i] !== '\n') i++
    } else if (char === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2)
      i = end === -1 ? text.length : end + 2
    } else if (char === "'") {
      let value = ''
      i++
      while (i < text.length) {
        if (text[i] === "'" && text[i + 1] === "'") { value += "'"; i += 2; continue }
        if (text[i] === '\\' && i + 1 < text.length) { value += text[i + 1]; i += 2; continue }
        if (text[i] === "'") break
        value += text[i]
        i++
      }
      i++
      tokens.push({ kind: 'string', value })
    } else if (char in closing) {
      const end = text.indexOf(closing[char]!, i + 1)
      const stop = end === -1 ? text.length : end
      tokens.push({ kind: 'word', value: text.slice(i + 1, stop), quoted: true })
      i = stop + 1
    } else if (/[\w$]/.test(char)) {
      let j = i
      while (j < text.length && /[\w$]/.test(text[j]!)) j++
      tokens.push({ kind: 'word', value: text.slice(i, j), quoted: false })
      i = j
    } else {
      // `::` reste un seul symbole : c'est une conversion PostgreSQL.
      const value = char === ':' && next === ':' ? '::' : char
      tokens.push({ kind: 'symbol', value })
      i += value.length
    }
  }
  return tokens
}

const isWord = (token: Token | undefined, ...words: string[]): boolean =>
  token?.kind === 'word' && !token.quoted && words.includes(token.value.toUpperCase())
const isSymbol = (token: Token | undefined, value: string): boolean => token?.kind === 'symbol' && token.value === value

/** Coupe une liste de jetons sur un symbole, hors parenthèses. */
function splitTopLevel(tokens: Token[], separator: string): Token[][] {
  const parts: Token[][] = [[]]
  let depth = 0
  for (const token of tokens) {
    if (isSymbol(token, '(')) depth++
    if (isSymbol(token, ')')) depth--
    if (depth === 0 && isSymbol(token, separator)) {
      parts.push([])
      continue
    }
    parts[parts.length - 1]!.push(token)
  }
  return parts.filter((part) => part.length > 0)
}

/** Le contenu de la parenthèse qui ouvre en `start`, et l'indice après elle. */
function parenthesized(tokens: Token[], start: number): { inner: Token[]; end: number } | null {
  if (!isSymbol(tokens[start], '(')) return null
  let depth = 0
  for (let i = start; i < tokens.length; i++) {
    if (isSymbol(tokens[i], '(')) depth++
    if (isSymbol(tokens[i], ')')) depth--
    if (depth === 0) return { inner: tokens.slice(start + 1, i), end: i + 1 }
  }
  return null
}

/** Nom éventuellement qualifié (`schema.table`) : on garde le dernier. */
function readName(tokens: Token[], start: number): { name: string; end: number } | null {
  let i = start
  let name: string | null = null
  while (tokens[i]?.kind === 'word') {
    name = tokens[i]!.value
    if (isSymbol(tokens[i + 1], '.')) i += 2
    else { i++; break }
  }
  return name === null ? null : { name, end: i }
}

function nameList(tokens: Token[]): string[] {
  return splitTopLevel(tokens, ',')
    .map((part) => part[0])
    .filter((token): token is Token & { kind: 'word' } => token?.kind === 'word')
    .map((token) => token.value)
}

/* ------------------------------------------------------------------ */
/* Types                                                               */

const TYPE_ALIASES: Record<string, string> = {
  SERIAL: 'INTEGER', SMALLSERIAL: 'SMALLINT', BIGSERIAL: 'BIGINT',
  INT2: 'SMALLINT', INT4: 'INTEGER', INT8: 'BIGINT', MEDIUMINT: 'INT',
  VARCHAR2: 'VARCHAR', NVARCHAR: 'VARCHAR', NVARCHAR2: 'VARCHAR', NCHAR: 'CHAR',
  TINYTEXT: 'TEXT', MEDIUMTEXT: 'TEXT', LONGTEXT: 'TEXT', CLOB: 'TEXT',
  TIMESTAMPTZ: 'TIMESTAMP WITH TIME ZONE', FLOAT4: 'REAL', FLOAT8: 'DOUBLE PRECISION',
  DEC: 'DECIMAL', FIXED: 'DECIMAL', TINYBLOB: 'BLOB', MEDIUMBLOB: 'BLOB', LONGBLOB: 'BLOB',
}
const SERIAL_TYPES = ['SERIAL', 'SMALLSERIAL', 'BIGSERIAL']

/** Reconnaît un type écrit librement, avec les alias usuels des deux bases. */
export function readSqlType(raw: string): SqlTypeSpec | null {
  const match = raw.trim().match(/^([a-z][\w ]*?)\s*(\(.*\))?(\s+unsigned)?(\s+zerofill)?$/i)
  if (!match) return null
  const word = match[1]!.replace(/\s+/g, ' ').toUpperCase()
  let name = TYPE_ALIASES[word] ?? word
  let args = match[2] ?? ''
  if (/^TIMESTAMP(\(\d+\))? WITH TIME ZONE$/.test(word)) name = 'TIMESTAMP WITH TIME ZONE'
  if (/^TIMESTAMP(\(\d+\))? WITHOUT TIME ZONE$/.test(word)) name = 'TIMESTAMP'
  // Largeur d'affichage d'un entier, précision des secondes : sans effet ici.
  if (/^(INT|INTEGER|BIGINT|SMALLINT|MEDIUMINT)$/.test(name) && /^\(\d+\)$/.test(args)) args = ''
  if (/^(DATETIME|TIMESTAMP|TIME)/.test(name) && /^\(\d+\)$/.test(args)) args = ''
  return parseSqlType(`${name}${args}${match[3] ?? ''}`)
}

/* ------------------------------------------------------------------ */
/* Instructions                                                        */

const COLUMN_STOPS = ['NOT', 'NULL', 'DEFAULT', 'PRIMARY', 'REFERENCES', 'UNIQUE', 'AUTO_INCREMENT', 'AUTOINCREMENT',
  'GENERATED', 'CHECK', 'COLLATE', 'COMMENT', 'CONSTRAINT', 'ON', 'IDENTITY', 'KEY']

/** Le type brut, recollé à partir de ses jetons. */
function typeText(tokens: Token[]): string {
  return tokens
    .map((token) => (token.kind === 'string' ? `'${token.value.replaceAll("'", "''")}'` : token.value))
    .join(' ')
    .replace(/\s*\(\s*/g, '(')
    .replace(/\s*\)/g, ')')
    .replace(/\s*,\s*/g, ',')
}

function readReferences(tokens: Token[], start: number): { fk: Omit<SqlForeignKey, 'columns'>; end: number } | null {
  const target = readName(tokens, start)
  if (!target) return null
  const columns = parenthesized(tokens, target.end)
  return {
    fk: { table: target.name, refColumns: columns ? nameList(columns.inner) : [] },
    end: columns?.end ?? target.end,
  }
}

function readColumn(item: Token[], table: SqlTable): void {
  const name = item[0]!.value
  let i = 1
  const typeTokens: Token[] = []
  let depth = 0
  while (i < item.length) {
    const token = item[i]!
    if (depth === 0 && token.kind === 'word' && !token.quoted && COLUMN_STOPS.includes(token.value.toUpperCase())) break
    if (depth === 0 && isWord(token, 'CHARACTER') && isWord(item[i + 1], 'SET')) break
    if (isSymbol(token, '(')) depth++
    if (isSymbol(token, ')')) depth--
    typeTokens.push(token)
    i++
  }
  const rawType = typeText(typeTokens)
  const serial = SERIAL_TYPES.includes(rawType.toUpperCase())
  const column: SqlColumn = { name, rawType, spec: readSqlType(rawType), notNull: serial, autoIncrement: serial }
  for (; i < item.length; i++) {
    if (isWord(item[i], 'NOT') && isWord(item[i + 1], 'NULL')) column.notNull = true
    if (isWord(item[i], 'AUTO_INCREMENT', 'AUTOINCREMENT', 'IDENTITY')) column.autoIncrement = true
    if (isWord(item[i], 'PRIMARY') && isWord(item[i + 1], 'KEY')) {
      table.primaryKey = [name]
      column.notNull = true
    }
    if (isWord(item[i], 'UNIQUE')) table.uniques.push([name])
    if (isWord(item[i], 'REFERENCES')) {
      const reference = readReferences(item, i + 1)
      if (reference) table.foreignKeys.push({ columns: [name], ...reference.fk })
    }
  }
  table.columns.push(column)
}

/** Contrainte de table (avec ou sans `CONSTRAINT nom`), ou false si ce n'en est pas une. */
function readTableConstraint(item: Token[], table: SqlTable): boolean {
  let i = 0
  if (isWord(item[0], 'CONSTRAINT')) i = item[1]?.kind === 'word' && !isWord(item[1], 'PRIMARY', 'FOREIGN', 'UNIQUE', 'CHECK') ? 2 : 1
  const head = item[i]
  if (isWord(head, 'PRIMARY') && isWord(item[i + 1], 'KEY')) {
    const columns = parenthesized(item, item.findIndex((token, index) => index > i && isSymbol(token, '(')))
    if (columns) table.primaryKey = nameList(columns.inner)
    return true
  }
  if (isWord(head, 'FOREIGN') && isWord(item[i + 1], 'KEY')) {
    const open = item.findIndex((token, index) => index > i && isSymbol(token, '('))
    const columns = parenthesized(item, open)
    const referencesAt = item.findIndex((token, index) => index > open && isWord(token, 'REFERENCES'))
    const reference = referencesAt === -1 ? null : readReferences(item, referencesAt + 1)
    if (columns && reference) table.foreignKeys.push({ columns: nameList(columns.inner), ...reference.fk })
    return true
  }
  if (isWord(head, 'UNIQUE')) {
    const columns = parenthesized(item, item.findIndex((token, index) => index > i && isSymbol(token, '(')))
    if (columns) table.uniques.push(nameList(columns.inner))
    return true
  }
  // Index, vérifications, exclusions : rien à reconstruire au MCD.
  return isWord(head, 'KEY', 'INDEX', 'FULLTEXT', 'SPATIAL', 'CHECK', 'EXCLUDE', 'PERIOD') || i > 0
}

function readCreateTable(tokens: Token[]): SqlTable | null {
  let i = 1
  while (isWord(tokens[i], 'TEMPORARY', 'TEMP', 'UNLOGGED', 'GLOBAL', 'LOCAL')) i++
  if (!isWord(tokens[i], 'TABLE')) return null
  i++
  if (isWord(tokens[i], 'IF')) i += isWord(tokens[i + 1], 'NOT') ? 3 : 2
  const name = readName(tokens, i)
  if (!name) return null
  const body = parenthesized(tokens, name.end)
  if (!body) return null
  const table: SqlTable = { name: name.name, columns: [], primaryKey: [], foreignKeys: [], uniques: [] }
  for (const item of splitTopLevel(body.inner, ',')) {
    if (readTableConstraint(item, table)) continue
    if (item[0]?.kind === 'word' && item.length >= 2) readColumn(item, table)
  }
  return table
}

/** `ALTER TABLE … ADD …` : colonnes, clés primaires, clés étrangères et unicités. */
function readAlterTable(tokens: Token[], tables: Map<string, SqlTable>, notes: SqlNote[]): void {
  let i = 2
  while (isWord(tokens[i], 'ONLY', 'IF', 'EXISTS')) i++
  const name = readName(tokens, i)
  if (!name) return
  const table = tables.get(name.name.toLowerCase())
  for (const action of splitTopLevel(tokens.slice(name.end), ',')) {
    if (!isWord(action[0], 'ADD')) continue
    const rest = action.slice(1)
    if (!table) {
      notes.push({ kind: 'unknown-alter', table: name.name })
      return
    }
    if (readTableConstraint(rest, table)) continue
    const column = isWord(rest[0], 'COLUMN') ? rest.slice(1) : rest
    if (isWord(column[0], 'IF')) column.splice(0, 3)
    if (column[0]?.kind === 'word' && column.length >= 2) readColumn(column, table)
  }
}

/** Indices de dialecte : la syntaxe propre à chaque base. */
function guessDialect(text: string): SqlDialect {
  const mysql = /`|\bAUTO_INCREMENT\b|\bENGINE\s*=|\bUNSIGNED\b|\bTINYINT\b|\bDATETIME\b/i.test(text)
  const postgres = /\b(BIG|SMALL)?SERIAL\b|::|\bTIMESTAMPTZ\b|\bGENERATED\b.*\bIDENTITY\b|\bBYTEA\b|\bJSONB\b/i.test(text)
  const sqlite = /\bAUTOINCREMENT\b|\bPRAGMA\b|\bWITHOUT\s+ROWID\b/i.test(text)
  if (sqlite && !mysql && !postgres) return 'sqlite'
  return postgres && !mysql ? 'postgresql' : 'mysql'
}

export function parseSqlSchema(text: string): SqlSchema {
  const tables = new Map<string, SqlTable>()
  const notes: SqlNote[] = []
  const ignored = new Set<string>()
  for (const statement of splitTopLevel(tokenize(text), ';')) {
    try {
      const head = statement[0]
      if (isWord(head, 'CREATE') && statement.some((token, index) => index < 4 && isWord(token, 'TABLE'))) {
        const table = readCreateTable(statement)
        if (table) tables.set(table.name.toLowerCase(), table)
        else notes.push({ kind: 'unreadable', excerpt: typeText(statement.slice(0, 8)) })
      } else if (isWord(head, 'ALTER') && isWord(statement[1], 'TABLE')) {
        readAlterTable(statement, tables, notes)
      } else if (head?.kind === 'word') {
        // `CREATE INDEX`, `DROP TABLE` : le second mot dit de quoi il s'agit.
        const second = isWord(head, 'CREATE', 'ALTER', 'DROP') && statement[1]?.kind === 'word' ? ` ${statement[1].value.toUpperCase()}` : ''
        ignored.add(head.value.toUpperCase() + second)
      }
    } catch {
      notes.push({ kind: 'unreadable', excerpt: typeText(statement.slice(0, 8)) })
    }
  }
  if (ignored.size > 0) notes.unshift({ kind: 'ignored', statements: [...ignored] })
  return { dialect: guessDialect(text), tables: [...tables.values()], notes }
}
