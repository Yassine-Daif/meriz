import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { ApiUser } from '../lib/authApi'
import type { UsageCategory } from '../lib/interfaceMode'
import { Select } from './ui/Select'
import { useSession } from './sessionContext'
import { FormField } from './FormField'
import { FormAlert } from './FormAlert'
import { Button } from './ui/Button'
import { isUnrecognisedTeacherEmail } from '../lib/teacherVerificationApi'

interface SignUpFormProps {
  onSuccess: (user: ApiUser) => void
  onSwitchToSignIn: () => void
}

type Field = 'firstName' | 'name' | 'email' | 'password'
const FIELDS: readonly Field[] = ['firstName', 'name', 'email', 'password']
/** Nom des champs côté serveur, pour relier ses erreurs au bon champ. */
const SERVER_FIELD: Record<Field, string> = {
  firstName: 'first_name',
  name: 'name',
  email: 'email',
  password: 'password',
}

/**
 * Inscription avec catégorie d’usage et confirmation de l’adresse email.
 * Le rôle et le statut scolaire sont décidés par le serveur.
 */
export function SignUpForm({ onSuccess, onSwitchToSignIn }: SignUpFormProps) {
  useLanguage()
  const { signUp } = useSession()
  const [usageCategory, setUsageCategory] = useState<UsageCategory>('student')
  const [values, setValues] = useState<Record<Field, string>>({
    firstName: '',
    name: '',
    email: '',
    password: '',
  })
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<Field, string>>
  >({})
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const firstNameRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const institutionRef = useRef<HTMLInputElement>(null)
  // Adresse prof non reconnue : on propose une vérification à la main.
  const [offerVerification, setOfferVerification] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [institution, setInstitution] = useState('')
  const [teacherMessage, setTeacherMessage] = useState('')
  const [institutionError, setInstitutionError] = useState<string | undefined>()
  const withVerification = usageCategory === 'teacher' && verifying

  // Après un refus du serveur, le focus va au premier champ en erreur.
  const firstInvalid = FIELDS.find((field) => fieldErrors[field])
  useEffect(() => {
    if (attempt === 0 || !firstInvalid) {
      return
    }
    const target = {
      firstName: firstNameRef,
      name: nameRef,
      email: emailRef,
      password: passwordRef,
    }[firstInvalid]
    target.current?.focus()
  }, [attempt, firstInvalid, firstNameRef, nameRef, emailRef, passwordRef])

  useEffect(() => {
    if (verifying) institutionRef.current?.focus()
  }, [verifying, attempt, institutionError])

  const startVerification = () => {
    setVerifying(true)
    setFieldErrors((previous) => ({ ...previous, email: undefined }))
  }

  const setValue = (field: Field) => (value: string) =>
    setValues((previous) => ({ ...previous, [field]: value }))

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) {
      return
    }
    setPending(true)
    setFormError(null)
    setFieldErrors({})
    const outcome = await signUp({
      firstName: values.firstName.trim(),
      name: values.name.trim(),
      email: values.email.trim(),
      password: values.password,
      usageCategory,
      ...(withVerification
        ? { teacherVerification: { institution, message: teacherMessage } }
        : {}),
    })
    setPending(false)
    if (outcome.ok) {
      onSuccess(outcome.value)
      return
    }
    const { error } = outcome
    const nextFieldErrors: Partial<Record<Field, string>> = {}
    for (const field of FIELDS) {
      const messages = error.fieldErrors[SERVER_FIELD[field]]
      if (messages?.[0]) {
        nextFieldErrors[field] = messages[0]
      }
    }
    setFieldErrors(nextFieldErrors)
    setInstitutionError(error.fieldErrors.teacher_institution?.[0])
    if (
      usageCategory === 'teacher' &&
      isUnrecognisedTeacherEmail(nextFieldErrors.email)
    ) {
      setOfferVerification(true)
    }
    // Une erreur sans champ connu (réseau, limite, serveur) va dans l'alerte générale.
    setFormError(
      Object.keys(nextFieldErrors).length > 0 ||
        error.fieldErrors.teacher_institution
        ? null
        : error.message,
    )
    setAttempt((count) => count + 1)
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="flex flex-col gap-4"
    >
      <FormAlert message={formError} attempt={attempt} />
      <label className="flex min-w-0 flex-col gap-2 text-sm font-medium">
        {t('Vous utilisez Meriz en tant que')}
        <Select
          value={usageCategory}
          onValueChange={(value) => setUsageCategory(value as UsageCategory)}
          disabled={pending}
        >
          <optgroup label={t('École')}>
            <option value="student">{t('Élève ou étudiant')}</option>
            <option value="teacher">{t('Professeur')}</option>
          </optgroup>
          <optgroup label={t('Autre')}>
            <option value="professional">{t('Professionnel')}</option>
            <option value="individual">{t('Particulier')}</option>
          </optgroup>
        </Select>
      </label>
      {usageCategory === 'teacher' && (
        <p className="text-sm text-ink-soft">
          {t(
            'Utilisez votre adresse scolaire ou universitaire. Un email vous permettra d’activer votre espace professeur dès l’inscription.',
          )}
        </p>
      )}
      <FormField
        label={t('Prénom')}
        type="text"
        value={values.firstName}
        onChange={setValue('firstName')}
        autoComplete="given-name"
        maxLength={100}
        error={fieldErrors.firstName}
        inputRef={firstNameRef}
      />
      <FormField
        label={t('Nom de famille')}
        type="text"
        value={values.name}
        onChange={setValue('name')}
        autoComplete="family-name"
        maxLength={100}
        error={fieldErrors.name}
        inputRef={nameRef}
      />
      <FormField
        label={t(
          usageCategory === 'teacher' ? 'Email de l’établissement' : 'Email',
        )}
        type="email"
        value={values.email}
        onChange={setValue('email')}
        autoComplete="email"
        maxLength={255}
        error={fieldErrors.email}
        inputRef={emailRef}
      />
      {usageCategory === 'teacher' && offerVerification && !verifying && (
        <div className="rounded-control border border-line bg-surface-soft px-4 py-3 text-sm">
          <p>
            {t(
              'Votre établissement utilise une autre adresse ? Créez votre compte et demandez une vérification. Nous la traitons à la main.',
            )}
          </p>
          <Button className="mt-3" onClick={startVerification}>
            {t('Demander une vérification')}
          </Button>
        </div>
      )}
      {withVerification && (
        <fieldset className="space-y-3 rounded-control border border-line px-4 py-3">
          <legend className="px-1 text-sm font-medium">
            {t('Demande de vérification prof')}
          </legend>
          <p className="text-sm text-ink-soft">
            {t(
              'Votre compte est créé tout de suite. L’espace professeur s’ouvre quand nous avons validé la demande et que vous avez confirmé votre adresse.',
            )}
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
            value={teacherMessage}
            onChange={setTeacherMessage}
            maxLength={1000}
            hint={t('Matière, classe, lien vers une page de l’établissement : tout ce qui aide à vérifier.')}
          />
          <button
            type="button"
            onClick={() => setVerifying(false)}
            className="text-sm font-medium text-accent-ink underline underline-offset-2 hover:text-ink"
          >
            {t('Utiliser une autre adresse')}
          </button>
        </fieldset>
      )}
      <FormField
        label={t('Mot de passe')}
        type="password"
        value={values.password}
        onChange={setValue('password')}
        autoComplete="new-password"
        hint={t('8 caractères minimum.')}
        minLength={8}
        maxLength={72}
        error={fieldErrors.password}
        inputRef={passwordRef}
      />
      <Button
        type="submit"
        variant="primary"
        block
        loading={pending}
        loadingLabel={t('Création du compte…')}
      >
        {t(
          withVerification
            ? 'Créer mon compte et demander la vérification'
            : 'Créer mon compte',
        )}
      </Button>
      <p className="text-center text-sm text-ink-soft">
        {t('Déjà un compte ?')}{' '}
        <button
          type="button"
          onClick={onSwitchToSignIn}
          className="font-medium text-accent-ink underline underline-offset-2 hover:text-ink"
        >
          {t('Se connecter')}
        </button>
      </p>
    </form>
  )
}
