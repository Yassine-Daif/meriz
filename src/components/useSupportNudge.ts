import { useCallback, useState } from 'react'
import { browserStorage } from '../lib/browserStorage'
import { dismissSupportNudge, recordSupportNudgeShown, shouldShowSupportNudge } from '../lib/supportNudge'

/** Application de bureau : le lien ne s'ouvrirait pas forcément, on n'invite pas. */
function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/**
 * Invitation discrète après un export réussi. `enabled` vaut faux en
 * examen et pendant un devoir : rien ne s'affiche alors.
 */
export function useSupportNudge(enabled: boolean) {
  const [visible, setVisible] = useState(false)

  const afterSuccess = useCallback(() => {
    if (!enabled || isDesktopApp()) return
    const { storage } = browserStorage()
    const now = Date.now()
    if (!shouldShowSupportNudge(storage, now)) return
    recordSupportNudgeShown(storage, now)
    setVisible(true)
  }, [enabled])

  const dismiss = useCallback(() => {
    dismissSupportNudge(browserStorage().storage)
    setVisible(false)
  }, [])

  return { visible: enabled && visible, afterSuccess, dismiss }
}
