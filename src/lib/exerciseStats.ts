import { getApiBaseUrl } from './apiConfig'

/**
 * Compte l'ouverture d'un exercice de la banque, pour l'administration.
 *
 * Anonyme : ni jeton, ni identifiant, seulement l'exercice et le mode. Le
 * serveur ne garde qu'un total par jour. Sans serveur configuré, hors ligne
 * ou en cas d'erreur, rien ne se passe : l'exercice s'ouvre de toute façon.
 */
export function reportExerciseOpened(exercise: string, mode: 'start' | 'solution'): void {
  const base = getApiBaseUrl()
  if (base === null) return
  try {
    void fetch(`${base}/api/stats/exercise-opened`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ exercise, mode }),
    }).catch(() => undefined)
  } catch {
    // fetch absent ou refusé d'emblée : le compteur se tait.
  }
}
