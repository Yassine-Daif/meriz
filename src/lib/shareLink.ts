import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import { t } from '../i18n/runtime'
import type { McdEditorState } from '../model/mcdReducer'
import type { MpdSettings } from '../model/mpd'
import { parseModelFile, serializeModel } from './persistence'
import type { ParseResult } from './persistence'

/**
 * Partage d'un modèle par lien, sans serveur.
 *
 * Le lien porte le fichier `.meriz.json` complet, compressé en LZ-string,
 * dans le fragment de l'adresse (`#partage=v1.…`). Un fragment n'est
 * jamais envoyé au serveur : le modèle reste entre les deux navigateurs.
 * À l'ouverture, il passe par `parseModelFile`, le même contrôle de forme
 * qu'un fichier ouvert.
 */

const SHARE_KEY = 'partage'
/** Version de l'encodage du lien, distincte de celle du fichier. */
const SHARE_PREFIX = 'v1.'

/** Au-delà, le lien est refusé : un fichier se partage mieux. */
export const SHARE_LINK_LIMIT = 32_000
/** Au-delà, certaines messageries et boîtes mail coupent les liens. */
export const SHARE_LINK_WARNING = 8_000

export type ShareLinkResult =
  | { ok: true; url: string; long: boolean }
  | { ok: false; length: number }

export function buildShareLink(
  base: string,
  state: McdEditorState,
  mpdSettings: MpdSettings,
  name: string,
): ShareLinkResult {
  // Le fichier est indenté pour la lecture humaine : inutile dans un lien.
  const compact = JSON.stringify(JSON.parse(serializeModel(state, mpdSettings, name)))
  const url = `${base.split('#')[0]}#${SHARE_KEY}=${SHARE_PREFIX}${compressToEncodedURIComponent(compact)}`
  if (url.length > SHARE_LINK_LIMIT) {
    return { ok: false, length: url.length }
  }
  return { ok: true, url, long: url.length > SHARE_LINK_WARNING }
}

/**
 * Adresse de base des liens : l'adresse publique configurée, sinon celle
 * de la page. Null dans l'application native sans adresse publique, dont
 * l'adresse locale ne s'ouvre sur aucun autre appareil.
 */
export function shareBase(): string | null {
  const configured = import.meta.env.VITE_PUBLIC_URL?.trim()
  if (configured) return configured
  if ('__TAURI_INTERNALS__' in window) return null
  return window.location.origin + window.location.pathname
}

/** Le contenu du fragment de partage, ou null si l'adresse n'en porte pas. */
function sharePayload(url: string): string | null {
  const hash = url.indexOf('#')
  if (hash === -1) return null
  const fragment = url.slice(hash + 1)
  return fragment.startsWith(`${SHARE_KEY}=`) ? fragment.slice(SHARE_KEY.length + 1) : null
}

/**
 * Lit un lien de partage : null si l'adresse n'en est pas un, sinon le
 * modèle relu ou une erreur claire. Ne lève jamais d'exception.
 */
export function readShareLink(url: string): ParseResult | null {
  const payload = sharePayload(url)
  if (payload === null) return null
  if (!payload.startsWith(SHARE_PREFIX)) {
    return { ok: false, error: t("Ce lien de partage vient d'une version plus récente de Meriz, ou il est mal formé.") }
  }
  let text: string | null
  try {
    text = decompressFromEncodedURIComponent(payload.slice(SHARE_PREFIX.length))
  } catch {
    text = null
  }
  if (!text) {
    return { ok: false, error: t("Ce lien de partage est incomplet ou abîmé. Demandez à son auteur de le copier à nouveau.") }
  }
  return parseModelFile(text)
}

/** L'adresse sans le fragment de partage, pour l'historique et les favoris. */
export function urlWithoutShare(url: string): string {
  return sharePayload(url) === null ? url : url.slice(0, url.indexOf('#'))
}
