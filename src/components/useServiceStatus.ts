import { useEffect, useState } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import { createApiClient } from '../lib/apiClient'
import { getApiBaseUrl } from '../lib/apiConfig'
import { createPoller } from '../lib/poller'
import { APP_BUILD, parseServerStatus, parseVersionFile, serviceStore } from '../lib/serviceStatus'
import type { ServiceState } from '../lib/serviceStatus'

/** L'état du service, l'annonce de maintenance : toutes les 5 minutes. */
const STATUS_MS = 5 * 60_000

/** Pendant une maintenance : assez vif pour reprendre vite les envois. */
const MAINTENANCE_MS = 15_000

/**
 * Tient `serviceStore` à jour : lit `/api/status` (public, sans jeton) et,
 * sur le web, `version.json` pour savoir qu'un autre build est en ligne.
 * Le poller relit aussi au retour sur l'onglet. Un échec ne change rien :
 * hors ligne, on garde le dernier état connu.
 */
export function useServiceStatus(): ServiceState {
  const [state, setState] = useState(serviceStore.get)

  useEffect(() => serviceStore.subscribe(setState), [])

  useEffect(() => {
    const baseUrl = getApiBaseUrl()
    if (baseUrl === null) return
    // Pas de signal ici : c'est cette lecture qui tranche.
    const client = createApiClient({ baseUrl, getToken: () => null, onServiceSignal: () => {} })
    const poller = createPoller({
      delayMs: state.maintenance ? MAINTENANCE_MS : STATUS_MS,
      run: async (stillWanted) => {
        const result = await client.request('GET', '/status')
        if (!stillWanted() || !result.ok) return
        const status = parseServerStatus(result.data)
        if (status) serviceStore.applyStatus(status)
      },
    })
    poller.start()
    return () => poller.stop()
  }, [state.maintenance])

  useEffect(() => {
    // Le logiciel de bureau a sa propre vérification (DesktopUpdates).
    if (isTauri() || import.meta.env.DEV) return
    const poller = createPoller({
      delayMs: STATUS_MS,
      run: async (stillWanted) => {
        try {
          const response = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' })
          if (!response.ok) return
          const file = parseVersionFile(await response.json())
          if (stillWanted() && file && file.build !== APP_BUILD) serviceStore.markNewBuild()
        } catch {
          // Hors ligne ou fichier absent : on réessaiera au prochain tour.
        }
      },
    })
    poller.start()
    return () => poller.stop()
  }, [])

  return state
}
