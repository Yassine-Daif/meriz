import { t } from "../i18n/runtime"
type Guard = () => Promise<boolean>
const guards = new Set<Guard>()

/** L'éditeur actif doit confirmer la sauvegarde avant de quitter le logiciel. */
export function registerUpdateGuard(guard: Guard): () => void {
  guards.add(guard)
  return () => { guards.delete(guard) }
}

export async function prepareDesktopUpdate(): Promise<void> {
  for (const guard of guards) {
    if (!await guard()) throw new Error(t("La sauvegarde du document n’est pas terminée. Réessayez avant de mettre à jour."))
  }
}

/**
 * Avant de recharger la page vers une nouvelle version : les mêmes gardes.
 * false si un travail serait perdu.
 */
export async function prepareReload(): Promise<boolean> {
  for (const guard of guards) {
    if (!await guard()) return false
  }
  reloading = true
  return true
}

let reloading = false

/** Rechargement validé par les gardes : la confirmation de sortie est inutile. */
export function isSafeReload(): boolean {
  return reloading
}
