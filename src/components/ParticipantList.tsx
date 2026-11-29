import { PersonName } from './ui/PersonName'
import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import type { CollabUser, RemotePresence } from '../model/collabProvider'
import { VIEW_LABELS } from './presenceList'
import { Avatar } from './ui/Avatar'

export function ParticipantList({ participants, others }: { participants: CollabUser[]; others: RemotePresence[] }) {
  useLanguage()
  return <div aria-label={t("Participants")} className="flex items-center gap-3">
    {participants.map((person) => {
      const views = [...new Set(others.filter((other) => other.user.id === person.id).flatMap((other) => other.view ? [VIEW_LABELS[other.view]] : []))]
      return <span key={person.id} className="inline-flex max-w-64 shrink-0 items-center gap-1.5 text-xs">
        <Avatar person={person} size="sm" />
        <span className="min-w-0"><PersonName className="font-semibold" person={person} />
          {views.length > 0 && <span className="block truncate text-ink-soft">{' '}{views.join(', ')}</span>}
        </span>
      </span>
    })}
  </div>
}
