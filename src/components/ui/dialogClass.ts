/**
 * Allure d'une fenêtre modale : le `<dialog>` natif, centré, posé sur un
 * voile sombre. Le voile reprend `--c-shadow`, la teinte des ombres, donc
 * il se réchauffe en clair et reste noir en sombre.
 *
 * Les dialogues l'emploient, avec trois largeurs. Le reste est commun, et
 * tenu ici pour qu'une retouche de forme ne se fasse pas à deux endroits.
 */
const DIALOG_BASE =
  'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-card border border-line bg-surface p-0 text-ink shadow-lift [overflow-wrap:anywhere] backdrop:bg-[rgb(var(--c-shadow)/0.45)]'

/** Classes du `<dialog>`, pour une largeur maximale donnée. */
export function dialogClass(width: 'sm' | 'md' | 'lg'): string {
  return `${DIALOG_BASE} ${{ sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-3xl' }[width]}`
}
