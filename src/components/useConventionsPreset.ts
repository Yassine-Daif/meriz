import { useCallback, useContext, useState } from 'react'
import { createApiClient } from '../lib/apiClient'
import { getApiBaseUrl } from '../lib/apiConfig'
import { readToken } from '../lib/tokenStorage'
import { readAutoApply, readLocalPreset, writeAutoApply, writeLocalPreset } from '../lib/conventionsPreset'
import { updateConventionsPreset } from '../lib/profileApi'
import type { ModelConventions } from '../model/mcd'
import { SessionContext } from './sessionContext'

/** « Mon réglage » des conventions : celui du compte, sinon celui de ce navigateur. */
export function usePresetSource(): ModelConventions | null {
  const context = useContext(SessionContext)
  const user = context?.session.status === 'signed-in' ? context.session.user : null
  // Un ancien serveur ne renvoie pas le champ : on garde le réglage local.
  return user && user.conventionsPreset !== undefined ? user.conventionsPreset : readLocalPreset()
}

export function useConventionsPreset() {
  const context = useContext(SessionContext)
  const user = context?.session.status === 'signed-in' ? context.session.user : null
  const updateUser = context?.updateUser
  const [client] = useState(() => createApiClient({ baseUrl: getApiBaseUrl(), getToken: readToken }))
  const [local, setLocal] = useState(readLocalPreset)
  const [auto, setAutoState] = useState(readAutoApply)
  const inAccount = user !== null && user.conventionsPreset !== undefined
  const preset = inAccount ? user.conventionsPreset ?? null : local

  /** Enregistre le réglage. false : le compte ne l'a pas pris (réseau, refus). */
  const save = useCallback(async (next: ModelConventions | null): Promise<boolean> => {
    if (inAccount && user && updateUser) {
      const outcome = await updateConventionsPreset(client, next)
      if (!outcome.ok) return false
      updateUser(outcome.value)
      return true
    }
    writeLocalPreset(next)
    setLocal(next)
    return true
  }, [client, inAccount, updateUser, user])

  const setAuto = useCallback((on: boolean) => {
    writeAutoApply(on)
    setAutoState(on)
  }, [])

  return { preset, inAccount, save, auto, setAuto }
}
