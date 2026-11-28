import { createContext, useContext } from 'react'

export interface UpdateControl { checking: boolean; message: string; version: string; check: () => void }

/** Fourni par DesktopUpdates, dans le logiciel de bureau seulement. */
export const DesktopUpdateContext = createContext<UpdateControl | null>(null)

/** Lance la vérification du logiciel de bureau, ou null sur le web. */
export function useDesktopUpdateCheck(): (() => void) | null {
  return useContext(DesktopUpdateContext)?.check ?? null
}
