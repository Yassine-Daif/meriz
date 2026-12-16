import { useCallback, useState } from 'react'
import type { ConventionLogEntry } from '../model/conventionsLog'

/** Changements pas encore vus, faits par un autre que moi. */
export function unseenEntries(log: readonly ConventionLogEntry[] | undefined, seen: ReadonlySet<string>, meId: number | null): ConventionLogEntry[] {
  return (log ?? []).filter((entry) => !seen.has(entry.id) && !(meId !== null && entry.by.id === meId))
}

/**
 * Les changements de conventions faits par d'autres et pas encore vus.
 * Ce qui était dans l'historique à l'ouverture compte comme vu, et mes
 * propres changements ne me sont jamais signalés.
 */
export function useConventionsNotice(log: readonly ConventionLogEntry[] | undefined, meId: number | null) {
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set((log ?? []).map((entry) => entry.id)))
  const unseen = unseenEntries(log, seen, meId)
  const markSeen = useCallback(() => setSeen(new Set((log ?? []).map((entry) => entry.id))), [log])
  return { unseen, markSeen }
}
