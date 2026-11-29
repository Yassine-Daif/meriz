import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import type { CollabUser, RemotePresence } from '../model/collabProvider'
import type { ChannelState } from '../lib/echoClient'
import type { CollabRole } from './useCollaboration'
import { ParticipantList } from './ParticipantList'
import { Button } from './ui/Button'

/**
 * Bande de co-édition, sous la barre d'outils du MCD. Elle dit ce que
 * la situation change : lien coupé, attente, suivi possible. Qui est là
 * se lit dans la pile des présents de l'en-tête (`PresenceRoster`).
 * Seule la correction annonce le prof : l'observation ne publie ni
 * présence ni modification.
 */
interface CollaborationBannerProps {
  state: ChannelState | 'off'
  synced?: boolean
  onStop?: () => void
  /** « observe » : réception en direct, sans publier sa présence. */
  mode: 'observe' | 'edit'
  /** Les autres présents, sans moi. */
  participants: CollabUser[]
  /** Ceux qui éditent vraiment : ils publient un curseur. */
  others: RemotePresence[]
  /** Ma place sur ce document. */
  role: CollabRole
  /** Passer de l'observation à la correction à deux. */
  onStart?: () => void
}

export function CollaborationBanner({ synced = true, onStop,
  state,
  mode,
  participants,
  others,
  role,
  onStart,
}: CollaborationBannerProps) {
  useLanguage()
  const live = state === 'live'
  const guest = role === 'guest'
  const member = role === 'member'

  /* -------- Le prof lit : on lui propose de corriger à deux -------- */
  const back = guest && onStop ? <Button size="sm" onClick={onStop}>{t("Revenir en observation")}</Button> : null
  if (mode === 'observe') {
    // Rien d'annoncé : la bande est là dès l'ouverture de la vue, elle
    // informe le prof de sa propre position, elle ne prévient de rien.
    return (
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-soft px-4 py-2 text-sm text-ink-soft">
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {t("Vous lisez ce travail en lecture seule. Votre élève voit que ce devoir peut être suivi, et la date de votre dernière lecture.")}</span>
        <ParticipantList participants={participants} others={others} />
        {!live && <span className="min-w-0 [overflow-wrap:anywhere]">{t("Connexion au direct en cours.")}</span>}
        {live && participants.length === 0 && <span className="min-w-0 [overflow-wrap:anywhere]">{t("L’élève doit ouvrir son travail pour corriger à deux.")}</span>}
        {onStart && (
          <Button size="sm" variant="primary" onClick={onStart} disabled={!live || !synced || participants.length === 0} aria-label={t("Corriger en direct ce travail")}>
            {t("Corriger en direct")}</Button>
        )}
      </div>
    )
  }

  /* -------- Document d'un groupe, entre pairs -------- */
  if (member) {
    if (!live) {
      /*
       * Le membre n'est pas bloqué : ce document est aussi le sien, il
       * continue d'écrire et la fusion se fera au retour du lien.
       */
      return (
        <p role="status" className="border-b border-line bg-surface-soft px-4 py-2 text-sm text-ink-soft">
          {t("Lien avec le groupe interrompu. Continuez à travailler : vos modifications rejoindront celles du groupe au retour de la connexion.")}</p>
      )
    }
    if (participants.length === 0) {
      return (
        <p className="border-b border-line bg-surface-soft px-4 py-2 text-sm text-ink-soft">
          {t("Vous êtes seul sur ce document du groupe. Les autres membres peuvent l’ouvrir en même temps que vous.")}</p>
      )
    }
    // Qui est là se lit dans la pile des présents, en haut.
    return null
  }

  /* -------- Correction à deux, prof et élève -------- */

  // L'invité a besoin de savoir si son lien tient : sans lui, ses
  // modifications n'iraient nulle part.
  if (guest && (state === 'connecting' || (live && !synced))) {
    return <p role="status" className="border-b border-line bg-surface-soft px-4 py-2 text-sm text-ink-soft">
      {t("Synchronisation de la correction en direct… Le modèle reste protégé jusqu’à la connexion. ")}{back}
    </p>
  }
  if (guest && !live) {
    return (
      <p role="status" className="border-b border-line bg-warning-soft px-4 py-2 text-sm text-ink">
        {t("Lien de co-édition interrompu. Vous suivez le travail sans pouvoir le modifier, le temps que la connexion revienne. ")}{back}
      </p>
    )
  }

  if (guest && participants.length === 0) {
    return (
      <p role="status" className="border-b border-line bg-surface-soft px-4 py-2 text-sm text-ink-soft">
        {t("En attente de l’élève. Il faut qu’il soit sur son travail pour corriger à deux, puisque c’est lui qui l’enregistre. ")}{back}
      </p>
    )
  }

  const teacher = participants.find((person) => person.role === 'teacher')

  /*
   * L'élève sur son travail suivi, personne avec lui. Discret mais
   * jamais secret : la ligne reste là tout du long, sans annonce ni
   * couleur d'alerte. Un prof qui publie sa présence corrige,
   * et cela se lit alors en toutes lettres.
   */
  if (role === 'owner' && teacher === undefined) {
    return (
      <p className="border-b border-line bg-surface-soft px-4 py-2 text-sm text-ink-soft">
        {t("Votre prof peut suivre cet exercice. Il voit votre modèle évoluer en direct, et la date de sa lecture vous est donnée dans le devoir.")}</p>
    )
  }

  if (!live || participants.length === 0 || !guest) {
    // Le prof et les autres se lisent dans la pile des présents, en haut.
    return null
  }

  // Le prof invité garde un rappel : il écrit dans le travail d'un autre.
  return (
    <p className="flex flex-wrap items-center gap-2 border-b border-line bg-accent-soft px-4 py-2 text-sm text-accent-ink">
      <span className="min-w-0 [overflow-wrap:anywhere]">{t("Correction en direct : c’est le travail de l’élève qui s’enregistre.")}</span>
      {back}
    </p>
  )
}
