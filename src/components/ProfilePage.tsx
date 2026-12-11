import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { ApiClient } from '../lib/apiClient'
import type { ApiUser } from '../lib/authApi'
import { displayName } from '../lib/authApi'
import { publicPreview, updateProfile } from '../lib/profileApi'
import { contrastRatio, READABLE_CONTRAST } from '../lib/color'
import { AvatarPicker } from './AvatarPicker'
import { Avatar } from './ui/Avatar'
import { useSession } from './sessionContext'
import { FormField } from './FormField'
import { FormAlert } from './FormAlert'
import { PageShell } from './PageShell'
import { ToggleSwitch } from './ToggleSwitch'
import { AccountDataSection } from './AccountDataSection'
import { EmailVerificationSection } from './EmailVerificationSection'
import { TeacherModeSection } from './TeacherModeSection'
import { Button } from './ui/Button'
import { UsageCategoryControl } from './UsageCategoryControl'
import { InterfaceModeControl } from './InterfaceModeControl'
import { SupportLink } from './SupportNudge'

interface ProfilePageProps {
  user: ApiUser
  /** Client lié au compte connecté. */
  client: ApiClient
  onShowClasses: () => void
  /** Compte supprimé : l'application repart de l'accueil public. */
  onAccountDeleted: () => void
}

type Field = 'firstName' | 'name' | 'bio' | 'contact' | 'avatar'
const SERVER_FIELD: Record<Field, string> = {
  firstName: 'first_name',
  name: 'name',
  bio: 'bio',
  contact: 'contact',
  avatar: 'avatar_bg',
}

/**
 * Mon profil : prénom, nom, présentation et contact, chacun partagé ou
 * non. L'email de connexion reste privé ; pour être contacté, on remplit
 * le champ Contact et on active son partage.
 */
export function ProfilePage({ user, client, onShowClasses, onAccountDeleted }: ProfilePageProps) {
  useLanguage()
  const { updateUser } = useSession()
  const [firstName, setFirstName] = useState(user.firstName ?? '')
  const [name, setName] = useState(user.name)
  const [bio, setBio] = useState(user.bio ?? '')
  const [bioShared, setBioShared] = useState(user.bioShared)
  const [contact, setContact] = useState(user.contact ?? '')
  const [contactShared, setContactShared] = useState(user.contactShared)
  const [avatarBg, setAvatarBg] = useState(user.avatarBg)
  const [avatarFg, setAvatarFg] = useState(user.avatarFg)
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState('')

  const preview = publicPreview({
    firstName: firstName.trim() === '' ? null : firstName.trim(),
    name: name.trim(),
    bio: bio.trim() === '' ? null : bio.trim(),
    bioShared,
    contact: contact.trim() === '' ? null : contact.trim(),
    contactShared,
    avatarBg,
    avatarFg,
  })

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) return
    // Garde de lisibilité : une pastille illisible ne part pas au serveur.
    if (contrastRatio(avatarBg, avatarFg) < READABLE_CONTRAST) {
      setFieldErrors({
        avatar: t("Les deux couleurs de la pastille sont trop proches : choisissez une paire plus contrastée."),
      })
      setFormError(t("Vérifiez les champs signalés."))
      setSaved('')
      // L'alerte du formulaire prend le focus, comme pour les autres champs.
      setAttempt((count) => count + 1)
      return
    }
    setPending(true)
    setSaved('')
    setFormError(null)
    setFieldErrors({})
    const outcome = await updateProfile(client, {
      firstName: firstName.trim(),
      name: name.trim(),
      bio: bio.trim() === '' ? null : bio.trim(),
      bioShared,
      contact: contact.trim() === '' ? null : contact.trim(),
      contactShared,
      avatarBg,
      avatarFg,
    })
    setPending(false)
    if (outcome.ok) {
      updateUser(outcome.value)
      setSaved(t("Profil enregistré."))
      return
    }
    const next: Partial<Record<Field, string>> = {}
    for (const [field, serverField] of Object.entries(SERVER_FIELD) as [Field, string][]) {
      const message = outcome.error.fieldErrors[serverField]?.[0]
      if (message) next[field] = message
    }
    setFieldErrors(next)
    setFormError(Object.keys(next).length > 0 ? t("Vérifiez les champs signalés.") : outcome.error.message)
    setAttempt((count) => count + 1)
  }

  return (
    <PageShell title={t("Mon profil")}>
      <div className="mb-6 rounded-card border border-line bg-surface p-5 sm:p-6"><InterfaceModeControl /></div>
      <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-6">
        <FormAlert message={formError} attempt={attempt} />

        <section aria-labelledby="identite-titre" className="rounded-card border border-line bg-surface p-5 shadow-soft sm:p-6">
          <h2 id="identite-titre" className="text-lg font-semibold tracking-tight text-ink">
            {t("Identité")}</h2>
          <p className="mt-1 text-xs text-ink-soft">{t("Votre prénom et votre nom sont visibles par les membres de vos classes.")}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <FormField
              label={t("Prénom")}
              type="text"
              value={firstName}
              onChange={setFirstName}
              autoComplete="given-name"
              maxLength={100}
              error={fieldErrors.firstName}
            />
            <FormField
              label={t("Nom")}
              type="text"
              value={name}
              onChange={setName}
              autoComplete="family-name"
              maxLength={100}
              error={fieldErrors.name}
            />
          </div>
        </section>

        <section aria-labelledby="partage-titre" className="rounded-card border border-line bg-surface p-5 shadow-soft sm:p-6">
          <h2 id="partage-titre" className="text-lg font-semibold tracking-tight text-ink">
            {t("Présentation et contact")}</h2>
          <p className="mt-2 rounded-control bg-accent-soft px-4 py-3 text-sm leading-6 text-ink">
            {t("Votre email de connexion (")}<span className="font-mono">{user.email}</span>{t(") reste privé : il n'est jamais montré aux autres. Pour qu'on puisse vous joindre, indiquez une adresse dans « Contact » et activez son partage. Rien n'est partagé tant que vous ne l'activez pas.")}</p>

          <div className="mt-4 flex flex-col gap-4">
            <FormField
              label={t("Présentation")}
              type="text"
              value={bio}
              onChange={setBio}
              autoComplete="off"
              multiline
              required={false}
              maxLength={280}
              hint={t("Quelques mots sur vous, visibles par vos classes si vous les partagez.")}
              error={fieldErrors.bio}
            />
            <ToggleSwitch
              label={t("Partager ma présentation")}
              description={t("Visible par le prof et les membres de vos classes.")}
              checked={bioShared}
              onChange={setBioShared}
            />

            <FormField
              label={t("Contact")}
              type="text"
              value={contact}
              onChange={setContact}
              autoComplete="off"
              required={false}
              maxLength={255}
              hint={t("Une adresse où l'on peut vous écrire, différente de votre email de connexion si vous le souhaitez.")}
              error={fieldErrors.contact}
            />
            <ToggleSwitch
              label={t("Partager mon contact")}
              description={t("Visible par le prof et les membres de vos classes.")}
              checked={contactShared}
              onChange={setContactShared}
            />
          </div>
        </section>

        <section aria-labelledby="pastille-titre" className="rounded-card border border-line bg-surface p-5 shadow-soft sm:p-6">
          <h2 id="pastille-titre" className="text-lg font-semibold tracking-tight text-ink">
            {t("Pastille")}</h2>
          <p className="mt-1 text-xs text-ink-soft">
            {t("Vos initiales, dans les couleurs de votre choix. Elles vous représentent partout dans Meriz.")}</p>
          <div className="mt-4">
            <AvatarPicker
              person={{ firstName: preview.firstName, name: preview.name, avatarBg, avatarFg }}
              onChange={(colors) => {
                setAvatarBg(colors.avatarBg)
                setAvatarFg(colors.avatarFg)
              }}
              error={fieldErrors.avatar}
            />
          </div>
        </section>

        <section aria-labelledby="apercu-titre" className="rounded-card border border-dashed border-line-strong bg-surface-soft p-5 sm:p-6">
          <h2 id="apercu-titre" className="text-lg font-semibold tracking-tight text-ink">
            {t("Ce que voient les autres")}</h2>
          <dl className="mt-3 grid gap-1 text-sm">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
              <dt className="text-ink-soft sm:w-28 sm:shrink-0">{t("Nom")}</dt>
              <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-2 [overflow-wrap:anywhere]">
                <Avatar person={preview} size="sm" />
                {displayName(preview) || t("(vide)")}
              </dd>
            </div>
            <div className="flex flex-col gap-1 sm:flex-row sm:gap-2">
              <dt className="text-ink-soft sm:w-28 sm:shrink-0">{t("Présentation")}</dt>
              <dd className="min-w-0 flex-1 [overflow-wrap:anywhere]">{preview.bio ?? <span className="text-ink-soft">{t("non partagée")}</span>}</dd>
            </div>
            <div className="flex flex-col gap-1 sm:flex-row sm:gap-2">
              <dt className="text-ink-soft sm:w-28 sm:shrink-0">{t("Contact")}</dt>
              <dd className="min-w-0 flex-1 [overflow-wrap:anywhere]">{preview.contact ?? <span className="text-ink-soft">{t("non partagé")}</span>}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-ink-soft">
            {t("Aperçu de vos réglages en cours. Ils s'appliquent une fois enregistrés.")}</p>
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="primary" loading={pending} loadingLabel={t("Enregistrement…")}>
            {t("Enregistrer")}</Button>
          <p role="status" aria-live="polite" className="text-sm text-ink-soft">
            {saved && (
              <>
                <span aria-hidden="true">✓ </span>
                {saved}
              </>
            )}
          </p>
        </div>
      </form>

      <UsageCategoryControl />
      {!(user.usageCategory === 'teacher' && user.role !== 'teacher' && user.isAcademic) && <EmailVerificationSection user={user} client={client} />}

      <TeacherModeSection user={user} client={client} onShowClasses={onShowClasses} />
      {user.role !== 'teacher' && user.usageCategory === 'student' && <p className="mt-6 text-sm text-ink-soft">{t('Vous pouvez utiliser votre adresse personnelle et rejoindre une classe avec son code. Le rattachement par connexion à votre établissement sera facultatif lorsqu’il sera disponible.')}</p>}

      <AccountDataSection user={user} client={client} onDeleted={onAccountDeleted} />
      <p className="mt-6 text-sm text-ink-soft">{t("Meriz est gratuit et le reste grâce aux dons.")} <SupportLink /></p>
    </PageShell>
  )
}
