/**
 * Lance une tâche quand le navigateur n'a plus rien d'urgent à faire.
 * Sert à précharger les écrans chargés à la demande : le premier
 * affichage reste léger, et ils sont en cache avant une coupure réseau.
 */
export function whenIdle(task: () => void): void {
  if (typeof window === 'undefined') return
  if ('requestIdleCallback' in window) window.requestIdleCallback(task, { timeout: 5000 })
  else setTimeout(task, 2000)
}

/** Précharge un module ; un échec ne gêne rien, l'écran le redemandera. */
export function preload(load: () => Promise<unknown>): void {
  whenIdle(() => { load().catch(() => { /* Hors ligne : l'écran retentera à l'ouverture. */ }) })
}
