import type { ModelConventions } from './mcd'
import { COLUMN_CASES, FOREIGN_KEY_FORMATS, JUNCTION_NAMES, MLD_NOTATIONS, PLURAL_LANGUAGES, TABLE_CASES } from './mcd'
import { normalizeConventions } from './conventions'

/**
 * Historique des conventions d'un document.
 *
 * Les conventions vivent dans le fichier : en co-édition, un changement
 * vaut pour tous. Chaque changement est donc gardé, avec son auteur et
 * son heure, pour prévenir les autres et revenir sur un réglage précis.
 * L'historique est à côté du MCD, comme la disposition : il ne fait pas
 * partie du modèle.
 */

export type ConventionValue = string | boolean | null

/** Un réglage changé : `foreignKeyFormat`, ou `tableName:<id>` et `keyName:<id>` pour les noms. */
export interface ConventionChange {
  rule: string
  before: ConventionValue
  after: ConventionValue
}

export interface ConventionAuthor {
  /** Id du compte, ou null hors compte. */
  id: number | null
  name: string | null
}

/** Qui change, et quand : posé par l'éditeur, jamais par le reducer. */
export interface ConventionStamp {
  id: string
  at: string
  by: ConventionAuthor
}

export interface ConventionLogEntry extends ConventionStamp {
  changes: ConventionChange[]
}

/** L'historique garde ses dernières entrées seulement. */
export const CONVENTIONS_LOG_LIMIT = 100
/** La frappe d'un nom se regroupe dans une seule entrée pendant ce délai. */
const MERGE_WINDOW_MS = 60_000

const BOOLEAN_RULES = ['sharedAttributeNames', 'customTableNames', 'singularKeys'] as const
const TEXT_RULES = ['pluralTables', 'foreignKeyFormat', 'tableCase', 'tablePrefix', 'junctionNames', 'columnCase', 'mldNotation'] as const

/** Les conventions à plat : une valeur par réglage, sans la révision. */
export function conventionValues(conventions: ModelConventions | undefined): Record<string, ConventionValue> {
  const values: Record<string, ConventionValue> = {}
  if (!conventions) return values
  for (const rule of BOOLEAN_RULES) if (conventions[rule]) values[rule] = true
  for (const rule of TEXT_RULES) {
    const value = conventions[rule]
    if (value) values[rule] = value
  }
  for (const [id, name] of Object.entries(conventions.tableNames ?? {})) if (name.trim() !== '') values[`tableName:${id}`] = name
  for (const [id, name] of Object.entries(conventions.keyNames ?? {})) if (name.trim() !== '') values[`keyName:${id}`] = name
  return values
}

/** Ce qui a changé entre deux états des conventions. */
export function diffConventions(before: ModelConventions | undefined, after: ModelConventions | undefined): ConventionChange[] {
  const from = conventionValues(before)
  const to = conventionValues(after)
  const rules = [...new Set([...Object.keys(from), ...Object.keys(to)])]
  return rules
    .map((rule) => ({ rule, before: from[rule] ?? null, after: to[rule] ?? null }))
    .filter((change) => change.before !== change.after)
}

const isNameRule = (rule: string) => rule.startsWith('tableName:') || rule.startsWith('keyName:')

/**
 * Ajoute une entrée. Un nom tapé lettre à lettre par la même personne
 * reste une seule entrée pendant une minute ; une frappe qui revient à
 * la valeur de départ efface l'entrée.
 */
export function appendToLog(log: readonly ConventionLogEntry[], entry: ConventionLogEntry): ConventionLogEntry[] {
  const last = log[log.length - 1]
  const change = entry.changes[0]
  const merges =
    last !== undefined && change !== undefined && entry.changes.length === 1 && last.changes.length === 1 &&
    isNameRule(change.rule) && last.changes[0]!.rule === change.rule &&
    last.by.id === entry.by.id && last.by.name === entry.by.name &&
    Date.parse(entry.at) - Date.parse(last.at) < MERGE_WINDOW_MS
  if (merges) {
    const merged = { ...last, at: entry.at, changes: [{ ...last.changes[0]!, after: change.after }] }
    const rest = log.slice(0, -1)
    return merged.changes[0]!.before === merged.changes[0]!.after ? rest : [...rest, merged]
  }
  return [...log, entry].slice(-CONVENTIONS_LOG_LIMIT)
}

/** Remet un réglage précis à une valeur, sans toucher aux autres. */
export function restoreConvention(conventions: ModelConventions | undefined, rule: string, value: ConventionValue): ModelConventions {
  const next: ModelConventions = { ...conventions }
  const text = typeof value === 'string' ? value : ''
  if (rule.startsWith('tableName:')) {
    next.tableNames = { ...next.tableNames, [rule.slice(10)]: text }
  } else if (rule.startsWith('keyName:')) {
    next.keyNames = { ...next.keyNames, [rule.slice(8)]: text }
  } else if ((BOOLEAN_RULES as readonly string[]).includes(rule)) {
    const key = rule as (typeof BOOLEAN_RULES)[number]
    if (value === true) next[key] = true
    else delete next[key]
  } else {
    setTextRule(next, rule, text)
  }
  return normalizeConventions(next) ?? {}
}

/** Règle à valeur texte : une valeur inconnue (version plus récente) l'éteint. */
function setTextRule(next: ModelConventions, rule: string, text: string): void {
  const pick = <T extends string>(values: readonly T[]): T | undefined => values.find((candidate) => candidate === text)
  switch (rule) {
    case 'pluralTables': { const value = pick(PLURAL_LANGUAGES); if (value) next.pluralTables = value; else delete next.pluralTables; break }
    case 'foreignKeyFormat': { const value = pick(FOREIGN_KEY_FORMATS); if (value) next.foreignKeyFormat = value; else delete next.foreignKeyFormat; break }
    case 'tableCase': { const value = pick(TABLE_CASES); if (value) next.tableCase = value; else delete next.tableCase; break }
    case 'junctionNames': { const value = pick(JUNCTION_NAMES); if (value) next.junctionNames = value; else delete next.junctionNames; break }
    case 'columnCase': { const value = pick(COLUMN_CASES); if (value) next.columnCase = value; else delete next.columnCase; break }
    case 'tablePrefix': if (text !== '') next.tablePrefix = text.slice(0, 20); else delete next.tablePrefix; break
    case 'mldNotation': { const value = pick(MLD_NOTATIONS); if (value) next.mldNotation = value; else delete next.mldNotation; break }
  }
}

/** Lecture tolérante d'un historique venu d'un fichier ou d'un pair. */
export function parseConventionsLog(raw: unknown): ConventionLogEntry[] {
  if (!Array.isArray(raw)) return []
  const value = (item: unknown): item is ConventionValue => item === null || typeof item === 'string' || typeof item === 'boolean'
  const entries: ConventionLogEntry[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const record = item as Record<string, unknown>
    const by = typeof record.by === 'object' && record.by !== null ? (record.by as Record<string, unknown>) : {}
    if (typeof record.id !== 'string' || typeof record.at !== 'string' || !Array.isArray(record.changes)) continue
    const changes = record.changes.flatMap((change: unknown) => {
      if (typeof change !== 'object' || change === null) return []
      const c = change as Record<string, unknown>
      return typeof c.rule === 'string' && value(c.before) && value(c.after) ? [{ rule: c.rule, before: c.before, after: c.after }] : []
    })
    if (changes.length === 0) continue
    entries.push({
      id: record.id,
      at: record.at,
      by: { id: typeof by.id === 'number' ? by.id : null, name: typeof by.name === 'string' ? by.name : null },
      changes,
    })
  }
  return entries.slice(-CONVENTIONS_LOG_LIMIT)
}
