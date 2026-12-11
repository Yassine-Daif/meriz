import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { ApiClient } from '../lib/apiClient'
import type { ApiUser } from '../lib/authApi'
import { formatDay } from '../lib/formatDate'
import { fetchTeacherVerification, requestTeacherVerification } from '../lib/teacherVerificationApi'
import type { TeacherVerification } from '../lib/teacherVerificationApi'
import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { FormAlert } from './FormAlert'
import { FormField } from './FormField'
import { Button } from './ui/Button'

type Load =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'ready'; request: TeacherVerification | null }

/**
 * Demande de vérification prof pour une adresse non reconnue : l'état de
 * la dernière demande, et le formulaire quand il n'y en a pas en attente.
 * Rien ne s'affiche tant que l'état n'est pas lu, ni avec un ancien
 * serveur qui ne connaît pas la demande : `fallback` prend alors la place.
 */
export function TeacherVerificationPanel({
  user,
  client,
  fallback = null,
  framed = false,
}: {
  user: ApiUser
  client: ApiClient
  fallback?: ReactNode
  /** Dans sa propre carte, avec un titre : pour un compte qui n'a pas choisi Professeur. */
  framed?: boolean
}) {
  useLanguage()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let active = true
    void fetchTeacherVerification(client).then((outcome) => {
      if (!active) return
      setLoad(
        outcome.ok && outcome.value.available
          ? { status: 'ready', request: outcome.value.request }
          : { status: 'unavailable' },
      )
    })
    return () => {
      active = false
    }
  }, [client])

  if (load.status === 'loading') return null
  if (load.status === 'unavailable') return <>{fallback}</>
  const content = panelContent(load.request)
  if (!framed) return content
  return (
    <section
      className="mt-6 space-y-4 rounded-card border border-line bg-surface p-5 sm:p-6"
      aria-labelledby="teacher-verification-title"
    >
      <h2 id="teacher-verification-title" className="text-lg font-semibold">
        {t('Vous êtes professeur ?')}
      </h2>
      <p className="text-sm text-ink-soft">
        {t('Votre adresse n’est pas reconnue comme une adresse d’établissement. Vous pouvez demander une vérification pour ouvrir l’espace professeur.')}
      </p>
      {content}
    </section>
  )

  function panelContent(request: TeacherVerification | null): ReactNode {
  if (request?.status === 'pending') {
    return (
      <p role="status" className="rounded-control bg-surface-soft px-4 py-3 text-sm">
        {t('Demande de vérification envoyée le {0} pour « {1} ». Vous recevrez la réponse par email.', [
          formatDay(request.createdAt) ?? '',
          request.institution,
        ])}
      </p>
    )
  }
  if (request?.status === 'approved') {
    return (
      <p role="status" className="rounded-control bg-surface-soft px-4 py-3 text-sm">
        {t(
          user.emailVerifiedAt
            ? 'Votre demande de vérification est validée.'
            : 'Votre demande de vérification est validée. Confirmez votre adresse email pour ouvrir votre espace professeur.',
        )}
      </p>
    )
  }

  const rejected = request?.status === 'rejected' ? request : null
  return (
    <div className="space-y-3">
      {rejected && (
        <div className="rounded-control bg-surface-soft px-4 py-3 text-sm">
          <p>{t('Votre demande de vérification a été refusée.')}</p>
          {rejected.decisionNote && (
            <p className="mt-1 break-words text-ink-soft">
              {t('Motif : {0}', [rejected.decisionNote])}
            </p>
          )}
        </div>
      )}
      {!user.emailVerifiedAt ? (
        <p className="text-sm text-ink-soft">
          {t('Confirmez d’abord votre adresse email pour demander une vérification.')}
        </p>
      ) : open ? (
        <VerificationForm
          client={client}
          onCancel={() => setOpen(false)}
          onSent={(sent) => setLoad({ status: 'ready', request: sent })}
        />
      ) : (
        <Button onClick={() => setOpen(true)}>
          {t(rejected ? 'Faire une nouvelle demande' : 'Je suis professeur : demander la vérification')}
        </Button>
      )}
    </div>
  )
  }
}

function VerificationForm({
  client,
  onCancel,
  onSent,
}: {
  client: ApiClient
  onCancel: () => void
  onSent: (request: TeacherVerification) => void
}) {
  useLanguage()
  const [institution, setInstitution] = useState('')
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [institutionError, setInstitutionError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const institutionRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    institutionRef.current?.focus()
  }, [])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setFormError(null)
    setInstitutionError(undefined)
    const outcome = await requestTeacherVerification(client, { institution, message })
    setPending(false)
    if (outcome.ok) {
      onSent(outcome.value)
      return
    }
    const fieldError = outcome.error.fieldErrors.institution?.[0]
    if (fieldError) {
      setInstitutionError(fieldError)
      institutionRef.current?.focus()
    } else {
      setFormError(outcome.error.message)
      setAttempt((count) => count + 1)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-3">
      <FormAlert message={formError} attempt={attempt} />
      <p className="text-sm text-ink-soft">
        {t('Nous vérifions la demande à la main, puis nous vous répondons par email.')}
      </p>
      <FormField
        label={t('Établissement')}
        type="text"
        value={institution}
        onChange={setInstitution}
        autoComplete="organization"
        maxLength={200}
        hint={t('Nom et ville, par exemple : Lycée Victor Hugo, Paris.')}
        error={institutionError}
        inputRef={institutionRef}
      />
      <FormField
        label={t('Message')}
        type="text"
        multiline
        required={false}
        value={message}
        onChange={setMessage}
        maxLength={1000}
        hint={t('Matière, classe, lien vers une page de l’établissement : tout ce qui aide à vérifier.')}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" loading={pending}>
          {t('Envoyer la demande')}
        </Button>
        <Button onClick={onCancel} disabled={pending}>
          {t('Annuler')}
        </Button>
      </div>
    </form>
  )
}
