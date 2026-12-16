import { useEffect } from 'react'
import { registerUpdateGuard } from '../lib/updateSafety'

/**
 * Un texte en cours de saisie retient la fermeture de l'onglet et la
 * mise à jour de l'application : rien ne se perd sans le dire.
 */
export function useDraftGuard(dirty: boolean): void {
  useEffect(() => registerUpdateGuard(async () => !dirty), [dirty])
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
}
