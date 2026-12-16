import { useEffect } from 'react'
import type { ApiClient } from '../lib/apiClient'
import { reportExamEvent } from '../lib/examApi'
import { createFocusTracker, watchBrowserFocus } from '../lib/examFocus'

/**
 * Pendant un examen, signale au serveur quand l'élève quitte l'onglet et
 * quand il revient. Un échec réseau ne gêne jamais l'élève.
 */
export function useExamFocusReport(client: ApiClient | null, assignmentId: string | null) {
  useEffect(() => {
    if (!client || !assignmentId) return
    const tracker = createFocusTracker((signal) => void reportExamEvent(client, assignmentId, signal))
    return watchBrowserFocus(tracker)
  }, [client, assignmentId])
}
