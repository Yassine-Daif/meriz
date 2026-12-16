/**
 * Cadence d'envoi de la présence (curseur, liaison en cours, crayon).
 *
 * Chaque message part chez tous les autres : le trafic d'un document
 * croît comme le carré du nombre de présents. À quatre, on garde la
 * cadence d'origine, environ quinze envois par seconde. Au-delà,
 * l'intervalle grandit avec le nombre de présents, jusqu'à cinq envois
 * par seconde. Le lissage à l'arrivée (`presenceSmoothing.ts`) comble
 * l'écart : le curseur glisse au lieu de sauter.
 */

/** Intervalle à deux, trois ou quatre : la cadence d'origine. */
export const PRESENCE_FASTEST_MS = 66

/** Plafond, atteint vers douze présents : cinq envois par seconde. */
export const PRESENCE_SLOWEST_MS = 200

/** Intervalle entre deux envois, en ms. `present` compte aussi soi-même. */
export function presenceInterval(present: number): number {
  const scaled = Math.round(16.5 * present)
  return Math.min(PRESENCE_SLOWEST_MS, Math.max(PRESENCE_FASTEST_MS, scaled))
}
