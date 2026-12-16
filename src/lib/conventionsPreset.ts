import { parseConventions } from './persistence'
import type { ModelConventions } from '../model/mcd'

/**
 * « Mon réglage » : des conventions à réutiliser d'un document à
 * l'autre. Gardé dans le compte, sinon dans ce navigateur. Sans les noms
 * propres à un modèle (tables et clés choisies) ni la révision.
 */

const LOCAL_KEY = 'meriz-conventions-preset'
const AUTO_KEY = 'meriz-conventions-preset-auto'

/** Les règles seules, sans les noms propres au modèle. Vide : null. */
export function presetOf(conventions: ModelConventions | undefined): ModelConventions | null {
  if (!conventions) return null
  const { tableNames: _tables, keyNames: _keys, revision: _revision, ...rules } = conventions
  void _tables; void _keys; void _revision
  return Object.keys(rules).length > 0 ? rules : null
}

/** Lecture tolérante d'un réglage venu du serveur ou du navigateur. */
export function parsePreset(raw: unknown): ModelConventions | null {
  return presetOf(parseConventions(raw))
}

/** Le même réglage, quelle que soit l'ordre des clés. */
export function samePreset(a: ModelConventions | null, b: ModelConventions | null): boolean {
  const sorted = (value: ModelConventions | null) => JSON.stringify(Object.entries(value ?? {}).sort(([x], [y]) => x.localeCompare(y)))
  return sorted(a) === sorted(b)
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function readLocalPreset(): ModelConventions | null {
  const raw = storage()?.getItem(LOCAL_KEY)
  if (!raw) return null
  try {
    return parsePreset(JSON.parse(raw))
  } catch {
    return null
  }
}

export function writeLocalPreset(preset: ModelConventions | null): void {
  if (preset) storage()?.setItem(LOCAL_KEY, JSON.stringify(preset))
  else storage()?.removeItem(LOCAL_KEY)
}

/** Appliquer mon réglage à chaque nouveau document : un choix de cet appareil. */
export function readAutoApply(): boolean {
  return storage()?.getItem(AUTO_KEY) === '1'
}

export function writeAutoApply(on: boolean): void {
  if (on) storage()?.setItem(AUTO_KEY, '1')
  else storage()?.removeItem(AUTO_KEY)
}
