import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import { useEffect, useId, useState } from 'react'
import type { ApiClient } from '../lib/apiClient'
import { displayName } from '../lib/authApi'
import { acceptInvitation, declineInvitation, listClassroomInvitations } from '../lib/classroomsApi'
import type { ClassroomDetail, ClassroomInvitation } from '../lib/classroomsApi'
import { Avatar } from './ui/Avatar'
import { Button } from './ui/Button'

interface CoTeacherInvitationsProps {
  client: ApiClient
  /** Invitation acceptée : la classe s'ouvre. */
  onAccepted: (classroom: ClassroomDetail) => void
}

/**
 * Les invitations de co-prof reçues, en tête de « Mes classes ». Rien ne
 * s'affiche quand il n'y en a pas, ni sur un ancien serveur.
 */
export function CoTeacherInvitations({ client, onAccepted }: CoTeacherInvitationsProps) {
  useLanguage()
  const titleId = useId()
  const [invitations, setInvitations] = useState<ClassroomInvitation[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [status, setStatus] = useState('')

  useEffect(() => {
    let alive = true
    void listClassroomInvitations(client).then((result) => {
      if (alive && result.ok) setInvitations(result.value)
    })
    return () => {
      alive = false
    }
  }, [client])

  const answer = async (invitation: ClassroomInvitation, accept: boolean) => {
    if (busyId !== null) return
    setBusyId(invitation.id)
    if (accept) {
      const result = await acceptInvitation(client, invitation.id)
      setBusyId(null)
      if (result.ok) onAccepted(result.value)
      else setStatus(result.error.fieldErrors.invitation?.[0] ?? result.error.message)
      return
    }
    const result = await declineInvitation(client, invitation.id)
    setBusyId(null)
    if (result.ok) {
      setInvitations((current) => current.filter((item) => item.id !== invitation.id))
      setStatus(t("Invitation pour « {0} » refusée.", [invitation.classroom.name]))
    } else {
      setStatus(result.error.message)
    }
  }

  if (invitations.length === 0) {
    return status ? <p role="status" className="text-sm text-ink-soft">{status}</p> : null
  }

  return (
    <section aria-labelledby={titleId} className="max-w-3xl rounded-card border border-accent bg-accent-soft p-4 sm:p-5">
      <h2 id={titleId} className="text-base font-semibold text-ink">
        {t("Invitations comme co-prof")}</h2>
      <ul className="mt-3 flex flex-col gap-3">
        {invitations.map((invitation) => (
          <li key={invitation.id} className="flex flex-wrap items-center gap-3 rounded-control bg-surface p-3">
            <Avatar person={invitation.teacher} size="md" />
            <p className="min-w-48 flex-1 text-sm text-ink [overflow-wrap:anywhere]">
              {t("{0} vous invite comme co-prof dans « {1} ».", [displayName(invitation.teacher), invitation.classroom.name])}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="primary"
                loading={busyId === invitation.id}
                loadingLabel={t("Envoi…")}
                aria-label={t("Accepter l’invitation pour « {0} »", [invitation.classroom.name])}
                onClick={() => void answer(invitation, true)}
              >
                {t("Accepter")}</Button>
              <Button
                size="sm"
                disabled={busyId !== null}
                aria-label={t("Refuser l’invitation pour « {0} »", [invitation.classroom.name])}
                onClick={() => void answer(invitation, false)}
              >
                {t("Refuser")}</Button>
            </div>
          </li>
        ))}
      </ul>
      <p role="status" aria-live="polite" className="mt-2 text-sm text-ink empty:mt-0">{status}</p>
    </section>
  )
}
