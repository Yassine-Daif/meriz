import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import type { ApiClient, ApiError } from '../lib/apiClient'
import { displayName } from '../lib/authApi'
import { formatDay } from '../lib/formatDate'
import { TEACHING_RIGHTS, inviteTeacher, removeTeacher, updateTeacherRights } from '../lib/classroomsApi'
import type { ClassroomDetail, CoTeacher, PendingTeacher, TeachingRight } from '../lib/classroomsApi'
import { ConfirmDialog } from './ConfirmDialog'
import { FormField } from './FormField'
import { MemberCard } from './MemberCard'
import { useSession } from './sessionContext'
import { Badge } from './ui/Badge'
import { Button } from './ui/Button'

interface TeachingTeamSectionProps {
  client: ApiClient
  classroom: ClassroomDetail
  onChange: (classroom: ClassroomDetail) => void
  /** Message à annoncer dans la zone d'état de la classe. */
  onReport: (error: ApiError | null, success: string) => void
  /** Le co-prof a quitté l'équipe : la classe ne lui est plus visible. */
  onLeft: (message: string) => void
}

const RIGHT_LABELS: Record<TeachingRight, string> = {
  grade: "Corriger et noter",
  assign: "Créer et modifier les devoirs",
  students: "Gérer les élèves et le code",
  library: "Gérer les cours et la bibliothèque",
}

type Pending =
  | { kind: 'remove'; teacher: CoTeacher }
  | { kind: 'cancel'; invitation: PendingTeacher }
  | { kind: 'leave'; seatId: string }

/**
 * L'équipe enseignante : le prof responsable, puis les co-profs. Le
 * responsable invite par email, règle les droits case par case et retire.
 * Un co-prof peut quitter l'équipe. Un élève voit seulement qui enseigne.
 */
export function TeachingTeamSection({ client, classroom, onChange, onReport, onLeft }: TeachingTeamSectionProps) {
  useLanguage()
  const titleId = useId()
  const { session } = useSession()
  const meId = session.status === 'signed-in' ? session.user.id : null
  const isOwner = classroom.myRights.owner
  const mySeat = classroom.coTeachers.find((teacher) => teacher.id === meId && teacher.seatId !== null)
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)

  const invite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setEmailError(undefined)
    const result = await inviteTeacher(client, classroom.id, email)
    setBusy(false)
    if (result.ok) {
      onChange(result.value)
      onReport(null, t("Invitation envoyée à {0}. Votre collègue l’accepte depuis « Mes classes ».", [email.trim()]))
      setEmail('')
    } else {
      setEmailError(result.error.fieldErrors.email?.[0] ?? result.error.message)
    }
  }

  const toggle = async (teacher: CoTeacher, right: TeachingRight, value: boolean) => {
    if (teacher.seatId === null || busy) return
    setBusy(true)
    const result = await updateTeacherRights(client, classroom.id, teacher.seatId, { [right]: value })
    setBusy(false)
    if (result.ok) onChange(result.value)
    onReport(
      result.ok ? null : result.error,
      value
        ? t("{0} peut maintenant : {1}.", [displayName(teacher), t(RIGHT_LABELS[right]).toLowerCase()])
        : t("{0} ne peut plus : {1}.", [displayName(teacher), t(RIGHT_LABELS[right]).toLowerCase()]),
    )
  }

  const confirm = async () => {
    const action = pending
    setPending(null)
    if (!action || busy) return
    setBusy(true)
    const seatId = action.kind === 'remove' ? action.teacher.seatId : action.kind === 'cancel' ? action.invitation.id : action.seatId
    const result = seatId === null ? null : await removeTeacher(client, classroom.id, seatId)
    setBusy(false)
    if (result === null) return
    if (!result.ok) {
      onReport(result.error, '')
      return
    }
    if (action.kind === 'leave') {
      onLeft(t("Vous avez quitté l’équipe de « {0} ».", [classroom.name]))
      return
    }
    if (action.kind === 'remove') {
      onChange({ ...classroom, coTeachers: classroom.coTeachers.filter((teacher) => teacher.seatId !== action.teacher.seatId) })
      onReport(null, t("{0} ne fait plus partie de l’équipe.", [displayName(action.teacher)]))
    } else {
      onChange({ ...classroom, pendingTeachers: classroom.pendingTeachers.filter((item) => item.id !== action.invitation.id) })
      onReport(null, t("Invitation de {0} annulée.", [action.invitation.email]))
    }
  }

  const dialog = pending === null
    ? null
    : pending.kind === 'remove'
      ? {
          title: t("Retirer un co-prof"),
          message: t("Retirer {0} de l’équipe ? Ses notes déjà données restent signées de son nom.", [displayName(pending.teacher)]),
          confirm: t("Retirer"),
        }
      : pending.kind === 'cancel'
        ? { title: t("Annuler l’invitation"), message: t("Annuler l’invitation envoyée à {0} ?", [pending.invitation.email]), confirm: t("Annuler l’invitation") }
        : {
            title: t("Quitter l’équipe"),
            message: t("Quitter l’équipe de « {0} » ? Vous ne verrez plus cette classe. Le prof responsable pourra vous réinviter.", [classroom.name]),
            confirm: t("Quitter l’équipe"),
          }

  return (
    <section aria-labelledby={titleId} className="rounded-card border border-line bg-surface p-5 shadow-soft">
      <h3 id={titleId} className="text-base font-semibold text-ink">
        {t("Équipe enseignante")}</h3>

      {/* Les cases de droits allongent les cartes des co-profs : chaque carte garde sa hauteur. */}
      <ul className="mt-3 grid items-start gap-3 sm:grid-cols-2 [&>li]:h-auto">
        {classroom.teacher ? (
          <MemberCard person={classroom.teacher} joined={null} badge={<Badge tone="accent">{t("Responsable")}</Badge>} />
        ) : (
          <li className="text-sm text-ink-soft">{t("Inconnu")}</li>
        )}
        {classroom.coTeachers.map((teacher) => (
          <MemberCard
            key={teacher.id}
            person={teacher}
            joined={null}
            badge={<Badge>{t("Co-prof")}</Badge>}
            action={
              isOwner && teacher.seatId !== null ? (
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busy}
                  aria-label={t("Retirer {0} de l’équipe", [displayName(teacher)])}
                  onClick={() => setPending({ kind: 'remove', teacher })}
                >
                  {t("Retirer")}</Button>
              ) : undefined
            }
            footer={teacher.rights && (
              <fieldset className="mt-3 border-t border-line pt-3">
                <legend className="text-xs font-semibold text-ink">
                  {isOwner ? t("Droits de {0}", [displayName(teacher)]) : t("Droits")}</legend>
                <div className="mt-1 flex flex-col">
                  {TEACHING_RIGHTS.map((right) => (
                    <label key={right} className="flex min-h-8 min-w-0 items-center gap-2 text-sm text-ink">
                      <input
                        type="checkbox"
                        checked={teacher.rights?.[right] ?? false}
                        disabled={!isOwner || busy}
                        onChange={(event) => void toggle(teacher, right, event.target.checked)}
                      />
                      {t(RIGHT_LABELS[right])}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          />
        ))}
      </ul>

      {isOwner && classroom.pendingTeachers.length > 0 && (
        <div className="mt-4">
          <h4 className="text-sm font-semibold text-ink">{t("Invitations en attente")}</h4>
          <ul className="mt-2 flex flex-col gap-2">
            {classroom.pendingTeachers.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-dashed border-line-strong px-3 py-2 text-sm">
                <span className="min-w-0 text-ink [overflow-wrap:anywhere]">
                  {displayName(invitation)} <span className="text-ink-soft">({invitation.email})</span>
                  {invitation.invitedAt && <span className="block text-xs text-ink-soft">{t("Invitation du {0}", [formatDay(invitation.invitedAt) ?? ''])}</span>}
                </span>
                <Button size="sm" disabled={busy} onClick={() => setPending({ kind: 'cancel', invitation })}>
                  {t("Annuler l’invitation")}</Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {isOwner && (
        <form onSubmit={(event) => void invite(event)} className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4">
          <div className="min-w-60 flex-1">
            <FormField
              label={t("Inviter un co-prof")}
              type="email"
              value={email}
              onChange={setEmail}
              autoComplete="off"
              maxLength={255}
              hint={t("L’adresse de son compte prof Meriz. Par défaut, un co-prof a tous les droits sauf supprimer la classe.")}
              error={emailError}
            />
          </div>
          <Button type="submit" variant="primary" loading={busy} loadingLabel={t("Envoi…")}>
            {t("Inviter")}</Button>
        </form>
      )}

      {mySeat?.seatId && (
        <div className="mt-4 border-t border-line pt-4">
          <Button size="sm" variant="danger" disabled={busy} onClick={() => setPending({ kind: 'leave', seatId: mySeat.seatId ?? '' })}>
            {t("Quitter l’équipe")}</Button>
        </div>
      )}

      <ConfirmDialog
        open={dialog !== null}
        title={dialog?.title ?? ''}
        message={dialog?.message ?? ''}
        confirmLabel={dialog?.confirm ?? ''}
        onConfirm={() => void confirm()}
        onCancel={() => setPending(null)}
      />
    </section>
  )
}
