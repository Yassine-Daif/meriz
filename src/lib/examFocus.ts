/**
 * Sorties d'onglet pendant un examen. Le navigateur prévient plusieurs
 * fois pour un même geste (perte du focus, puis page cachée) : on ne
 * signale qu'un changement d'état, jamais deux fois le même.
 *
 * C'est un indice pour le prof, pas une preuve : un autre logiciel au
 * premier plan ne se voit pas toujours, et un signal peut se perdre.
 */

export type FocusSignal = 'focus_lost' | 'focus_back'

export interface FocusTracker {
  /** away vaut vrai quand l'élève a quitté l'onglet ou la fenêtre. */
  update: (away: boolean) => void
}

export function createFocusTracker(report: (signal: FocusSignal) => void): FocusTracker {
  let away = false
  return {
    update: (next) => {
      if (next === away) return
      away = next
      report(next ? 'focus_lost' : 'focus_back')
    },
  }
}

/** Branche le suivi sur la fenêtre. Rend le débranchement. */
export function watchBrowserFocus(tracker: FocusTracker): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {}
  const onVisibility = () => tracker.update(document.visibilityState === 'hidden')
  const onBlur = () => tracker.update(true)
  const onFocus = () => tracker.update(false)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('blur', onBlur)
  window.addEventListener('focus', onFocus)
  return () => {
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('blur', onBlur)
    window.removeEventListener('focus', onFocus)
  }
}
