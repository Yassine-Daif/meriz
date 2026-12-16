import { useCallback, useEffect, useRef, useState } from 'react'
import type { ApiClient } from '../lib/apiClient'
import { getMyExam } from '../lib/examApi'
import type { ActiveExam } from '../lib/examApi'
import { createPoller } from '../lib/poller'

/** Assez vif pour qu'un examen lancé ou arrêté se voie vite. */
const REFRESH_MS = 10_000

/**
 * L'examen en cours pour l'élève connecté, lu sur `/me/exam`. Le serveur
 * seul décide : ce hook ne fait que lire, et un échec réseau garde le
 * dernier état connu. Sans client (prof, invité), rien ne part.
 */
export function useActiveExam(client: ApiClient | null, accountKey: string) {
  const [snapshot, setSnapshot] = useState<{ key: string; exam: ActiveExam | null } | null>(null)
  const pollRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (!client) return
    const poller = createPoller({
      delayMs: REFRESH_MS,
      run: async (stillWanted) => {
        const result = await getMyExam(client)
        if (stillWanted() && result.ok) setSnapshot({ key: accountKey, exam: result.value })
      },
    })
    poller.start()
    // Relire tout de suite, après un rendu par exemple.
    pollRef.current = () => {
      void getMyExam(client).then((result) => {
        if (result.ok) setSnapshot({ key: accountKey, exam: result.value })
      })
    }
    return () => {
      poller.stop()
      pollRef.current = null
    }
  }, [client, accountKey])

  const refresh = useCallback(() => pollRef.current?.(), [])
  return { exam: client && snapshot?.key === accountKey ? snapshot.exam : null, refresh }
}
