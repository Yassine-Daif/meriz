import { displayName } from '../lib/authApi'
import { t } from '../i18n/runtime'
import type { CollabCursor, CollabUser, CollabView, RemotePresence } from '../model/collabProvider'

/** Où se trouve quelqu'un, en toutes lettres. */
export const VIEW_LABELS: Record<CollabView, string> = {
  get dictionnaire() { return t("dans le Dictionnaire") }, get mcd() { return t("sur le MCD") }, get uml() { return t("sur l'UML") }, get mld() { return t("sur le MLD") },
  get mpd() { return t("sur le MPD") }, get sql() { return t("sur le SQL") }, get code() { return t("sur le Code") },
}

/** Une personne présente, telle que la pile et la liste la montrent. */
export interface RosterEntry {
  person: CollabUser
  /** Badge « Prof » : seulement hors d'un groupe de pairs. */
  teacher: boolean
  /** Vues ouvertes par ses onglets, sans doublon. */
  views: CollabView[]
  /** Elle publie une présence : elle modifie. Sinon, elle regarde. */
  editing: boolean
  /** Son curseur sur le MCD, si elle en a un. */
  cursor: CollabCursor | null
  /** La vue où la rejoindre : celle de son onglet le plus actif. */
  view: CollabView | null
}

/**
 * Présents dans l'ordre d'arrivée, profs en tête quand ils sont profs
 * pour moi. L'ordre reste stable : une pastille ne change pas de place
 * parce qu'un autre a bougé.
 */
export function rosterOf(participants: CollabUser[], others: RemotePresence[], teacherFirst: boolean): RosterEntry[] {
  const entries = participants.map((person): RosterEntry => {
    const tabs = others.filter((other) => other.user.id === person.id)
    const views = [...new Set(tabs.flatMap((tab) => (tab.view ? [tab.view] : [])))]
    const pointing = tabs.find((tab) => tab.cursor !== null && (!tab.view || tab.view === 'mcd'))
    return {
      person,
      teacher: teacherFirst && person.role === 'teacher',
      views,
      editing: tabs.length > 0,
      cursor: pointing?.cursor ?? null,
      view: pointing ? 'mcd' : (views[0] ?? null),
    }
  })
  if (!teacherFirst) return entries
  return [...entries.filter((entry) => entry.teacher), ...entries.filter((entry) => !entry.teacher)]
}

export interface RosterChanges {
  joined: CollabUser[]
  left: CollabUser[]
}

/** Arrivées et départs entre deux listes de présents. */
export function rosterChanges(previous: CollabUser[], next: CollabUser[]): RosterChanges {
  const before = new Set(previous.map((person) => person.id))
  const after = new Set(next.map((person) => person.id))
  return {
    joined: next.filter((person) => !before.has(person.id)),
    left: previous.filter((person) => !after.has(person.id)),
  }
}

function joinedText(people: CollabUser[]): string {
  const first = people[0]
  if (people.length === 1 && first) return t('{0} a rejoint le document.', [displayName(first) || t('Participant')])
  return t('{0} personnes ont rejoint le document.', [people.length])
}

function leftText(people: CollabUser[]): string {
  const first = people[0]
  if (people.length === 1 && first) return t('{0} a quitté le document.', [displayName(first) || t('Participant')])
  return t('{0} personnes ont quitté le document.', [people.length])
}

/**
 * Une seule annonce pour un lot d'arrivées et de départs : à trente,
 * un message par personne couvrirait tout le reste.
 */
export function presenceAnnouncement({ joined, left }: RosterChanges): string | null {
  const parts = [joined.length > 0 ? joinedText(joined) : null, left.length > 0 ? leftText(left) : null]
  const text = parts.filter((part): part is string => part !== null).join(' ')
  return text === '' ? null : text
}
