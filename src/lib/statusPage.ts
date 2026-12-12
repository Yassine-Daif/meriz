import { normalizeApiUrl } from './apiConfig'

/**
 * Adresse de la page de statut publique (VITE_STATUS_URL), ou null.
 * Sans adresse, aucun lien « État du service » n'est affiché : une
 * installation sans page de statut reste propre.
 */
export function statusPageUrl(raw: unknown = import.meta.env.VITE_STATUS_URL): string | null {
  return normalizeApiUrl(raw)
}
