import { useCallback, useContext, useEffect, useState } from 'react'
import { createApiClient } from '../lib/apiClient'
import type { ApiClient } from '../lib/apiClient'
import { getApiBaseUrl } from '../lib/apiConfig'
import { readToken } from '../lib/tokenStorage'
import { fetchCurrentUser } from '../lib/authApi'
import type { ApiUser } from '../lib/authApi'
import { syncAdFreeCookie, updateHideAds } from '../lib/adFree'
import type { SupportStatus } from '../lib/adFree'
import { SessionContext } from './sessionContext'

export interface HideAdsState {
  /** Compte connecté, ou null. */
  user: ApiUser | null
  support: SupportStatus | null
  /** Un don récent ouvre le droit au masquage. */
  eligible: boolean
  /** Publicités masquées en ce moment. */
  hidden: boolean
  client: ApiClient
  /** Active ou coupe le masquage. false : refusé, il faut expliquer la règle. */
  setHidden: (hidden: boolean) => Promise<boolean>
  /** Relit le compte, après un don. */
  refresh: () => Promise<ApiUser | null>
}

export function isEligible(support: SupportStatus | null | undefined, now: Date = new Date()): boolean {
  if (!support?.adsFreeUntil) return false
  const end = new Date(support.adsFreeUntil)
  return !Number.isNaN(end.getTime()) && end > now
}

/**
 * Masquer les publicités, pour le compte connecté. Garde aussi le cookie
 * de meriz.fr à jour : retiré dès que la session se ferme.
 */
export function useHideAds(): HideAdsState {
  // Hors SessionProvider (tests, écrans isolés) : aucun compte, rien à faire.
  const context = useContext(SessionContext)
  const status = context?.session.status ?? null
  const user = context?.session.status === 'signed-in' ? context.session.user : null
  const updateUser = context?.updateUser
  const support = user?.support ?? null
  const [client] = useState(() => createApiClient({ baseUrl: getApiBaseUrl(), getToken: readToken }))

  useEffect(() => {
    if (status === 'signed-in') syncAdFreeCookie(support)
    else if (status === 'signed-out') syncAdFreeCookie(null)
  }, [status, support])

  const setHidden = useCallback(async (hidden: boolean) => {
    if (!user || !updateUser || (hidden && !isEligible(support))) return false
    const outcome = await updateHideAds(client, hidden)
    if (!outcome.ok) return false
    updateUser({ ...user, support: outcome.value })
    return true
  }, [client, support, updateUser, user])

  const refresh = useCallback(async () => {
    if (!user || !updateUser) return null
    const outcome = await fetchCurrentUser(client)
    if (!outcome.ok) return null
    updateUser(outcome.value)
    return outcome.value
  }, [client, updateUser, user])

  return { user, support, eligible: isEligible(support), hidden: support?.hideAds === true && isEligible(support), client, setHidden, refresh }
}
