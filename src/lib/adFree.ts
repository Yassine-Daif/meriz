import type { ApiClient, Outcome } from './apiClient'
import { unexpectedResponse } from './apiClient'

/**
 * Annonces sponsorisées et masquage des publicités.
 *
 * L'annonce du moment vient de GET /sponsor, sans compte : image servie
 * par le serveur Meriz, clic compté par /sponsor/{id}/go. Rien ne piste.
 * Masquer les publicités est réservé aux comptes qui ont fait un don d'au
 * moins 3 € depuis la page de soutien, pendant 30 jours (le serveur
 * tranche, l'application lit). Sur meriz.fr, le cookie `meriz_sans_pub`
 * transmet ce choix au site, qui n'a pas de connexion.
 */

export const AD_FREE_MINIMUM = 3
export const AD_FREE_DAYS = 30
export const AD_FREE_COOKIE = 'meriz_sans_pub'

/** Ce que /me dit du soutien du compte. Absent d'un ancien serveur. */
export interface SupportStatus {
  /** Code à coller dans le message du don, créé au premier besoin. */
  code: string | null
  /** Fin du droit au masquage, ou null sans don récent. */
  adsFreeUntil: string | null
  /** Masquage actif : droit en cours et option choisie. */
  hideAds: boolean
}

export interface Sponsor {
  id: number
  title: string
  text: string
  imageUrl: string | null
  clickUrl: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseSupport(raw: unknown): SupportStatus | null {
  if (!isRecord(raw)) return null
  const code = typeof raw.code === 'string' ? raw.code : null
  const until = typeof raw.ads_free_until === 'string' ? raw.ads_free_until : null
  return { code, adsFreeUntil: until, hideAds: raw.hide_ads === true && until !== null }
}

export function parseSponsor(raw: unknown): Sponsor | null {
  if (!isRecord(raw)) return null
  const { id, title, text, image_url: imageUrl, click_url: clickUrl } = raw
  if (typeof id !== 'number' || typeof title !== 'string' || typeof text !== 'string' || typeof clickUrl !== 'string') return null
  if (!/^https?:\/\//.test(clickUrl)) return null
  const image = typeof imageUrl === 'string' && /^https?:\/\//.test(imageUrl) ? imageUrl : null
  return { id, title, text, imageUrl: image, clickUrl }
}

/** L'annonce du moment, ou null s'il n'y en a pas. */
export async function fetchSponsor(client: ApiClient): Promise<Outcome<Sponsor | null>> {
  const result = await client.request('GET', '/sponsor')
  if (!result.ok) return result
  const body = isRecord(result.body) ? result.body : null
  if (!body || !('sponsor' in body)) return { ok: false, error: unexpectedResponse(result.status) }
  return { ok: true, value: body.sponsor === null ? null : parseSponsor(body.sponsor) }
}

/** Active ou coupe le masquage. Refusé (422) sans don récent. */
export async function updateHideAds(client: ApiClient, hideAds: boolean): Promise<Outcome<SupportStatus>> {
  const result = await client.request('PATCH', '/me/support', { hide_ads: hideAds })
  if (!result.ok) return result
  const body = isRecord(result.body) ? result.body : null
  const support = parseSupport(body?.support)
  return support ? { ok: true, value: support } : { ok: false, error: unexpectedResponse(result.status) }
}

/**
 * Le cookie lu par meriz.fr : la date de fin du masquage, ou rien. Posé
 * seulement depuis un sous-domaine de meriz.fr (pas en local, pas dans le
 * logiciel de bureau).
 */
export function adFreeCookie(hostname: string, until: string | null, now: Date = new Date()): string | null {
  if (hostname !== 'meriz.fr' && !hostname.endsWith('.meriz.fr')) return null
  const end = until ? new Date(until) : null
  if (end && !Number.isNaN(end.getTime()) && end > now) {
    return `${AD_FREE_COOKIE}=${end.getTime()}; Domain=.meriz.fr; Path=/; Expires=${end.toUTCString()}; Secure; SameSite=Lax`
  }
  return `${AD_FREE_COOKIE}=; Domain=.meriz.fr; Path=/; Max-Age=0; Secure; SameSite=Lax`
}

export function syncAdFreeCookie(support: SupportStatus | null): void {
  if (typeof document === 'undefined') return
  const cookie = adFreeCookie(window.location.hostname, support?.hideAds ? support.adsFreeUntil : null)
  if (cookie) document.cookie = cookie
}
