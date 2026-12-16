import type { ModelConventions } from '../model/mcd'
import { parsePreset, presetOf, samePreset } from './conventionsPreset'

/**
 * Conventions d'un devoir ou d'un examen : le réglage choisi par le prof,
 * et s'il est imposé aux élèves. Elles s'appliquent quand l'élève ouvre
 * son travail ; le devoir gagne sur le fichier de base.
 */
export interface AssignmentConventions {
  conventions: ModelConventions
  imposed: boolean
}

/** Lecture tolérante : null sans réglage, ou si la forme est inconnue. */
export function parseAssignmentConventions(raw: unknown): AssignmentConventions | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const record = raw as Record<string, unknown>
  const conventions = parsePreset(record.conventions)
  return conventions ? { conventions, imposed: record.imposed !== false } : null
}

/** Les règles du travail diffèrent-elles de celles du devoir ? Les noms propres au modèle ne comptent pas. */
export function conventionsDiffer(work: ModelConventions | undefined, settings: AssignmentConventions): boolean {
  return !samePreset(presetOf(work), settings.conventions)
}

/** Les conventions du devoir, en gardant les noms de tables et de clés choisis dans le travail. */
export function withAssignmentConventions(work: ModelConventions | undefined, settings: AssignmentConventions): ModelConventions {
  return {
    ...settings.conventions,
    ...(work?.tableNames ? { tableNames: work.tableNames } : {}),
    ...(work?.keyNames ? { keyNames: work.keyNames } : {}),
  }
}
