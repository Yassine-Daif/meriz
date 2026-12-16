import type { StorageLike } from './documentStore'
import type { Language } from '../i18n/runtime'

/** Page Soutenir du site, dans la langue de l'interface. */
export function supportUrl(language: Language): string {
  return language === 'en' ? 'https://meriz.fr/en/support.html' : 'https://meriz.fr/soutenir.html'
}

export const SUPPORT_NUDGE_KEY = 'meriz-support-nudge'
/** Au plus une invitation tous les 30 jours. */
export const SUPPORT_NUDGE_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000

interface NudgeState {
  lastShown: number | null
  dismissed: boolean
}

function readState(storage: StorageLike): NudgeState {
  try {
    const raw: unknown = JSON.parse(storage.getItem(SUPPORT_NUDGE_KEY) ?? 'null')
    if (typeof raw === 'object' && raw !== null) {
      const lastShown = 'lastShown' in raw && typeof raw.lastShown === 'number' ? raw.lastShown : null
      const dismissed = 'dismissed' in raw && raw.dismissed === true
      return { lastShown, dismissed }
    }
  } catch {
    // Valeur illisible : on repart de zéro.
  }
  return { lastShown: null, dismissed: false }
}

function writeState(storage: StorageLike, state: NudgeState): void {
  try {
    storage.setItem(SUPPORT_NUDGE_KEY, JSON.stringify(state))
  } catch {
    // Stockage plein ou refusé : l'invitation reviendra, sans gêner l'export.
  }
}

/**
 * Après un export réussi, l'invitation à soutenir Meriz s'affiche-t-elle ?
 * Jamais si la personne l'a masquée, et au plus une fois par période.
 * Le contexte (examen, devoir, application de bureau) est filtré par l'appelant.
 */
export function shouldShowSupportNudge(storage: StorageLike, now: number): boolean {
  const state = readState(storage)
  if (state.dismissed) return false
  return state.lastShown === null || now - state.lastShown >= SUPPORT_NUDGE_INTERVAL_MS
}

export function recordSupportNudgeShown(storage: StorageLike, now: number): void {
  writeState(storage, { ...readState(storage), lastShown: now })
}

export function dismissSupportNudge(storage: StorageLike): void {
  writeState(storage, { ...readState(storage), dismissed: true })
}
