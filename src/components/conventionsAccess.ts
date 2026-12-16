import type { McdAction } from '../model/mcdReducer'
import type { ConventionAuthor } from '../model/conventionsLog'
import type { CollaborationInfo } from './useCollaboration'
import type { SessionState } from '../lib/sessionState'
import { newId } from '../lib/id'

/**
 * Qui peut changer les conventions d'un document, et qui l'a fait.
 *
 * Les conventions valent pour tous ceux qui travaillent sur le fichier.
 * En co-édition, seul son propriétaire les change : l'élève sur son
 * travail, le prof qui le corrige avec lui, le créateur d'un groupe. Les
 * autres les lisent, et l'historique leur dit ce qui a changé.
 */

export function canEditConventions(collaboration: CollaborationInfo | undefined, readOnly: boolean): boolean {
  if (readOnly) return false
  if (!collaboration) return true
  switch (collaboration.role) {
    case 'owner': return true
    case 'guest': return collaboration.me.role === 'teacher'
    // Sans créateur connu (ancienne cible), le groupe reste ouvert à tous.
    case 'member': return collaboration.conventionsOwnerId === undefined || collaboration.conventionsOwnerId === collaboration.me.id
    case 'observer': return false
  }
}

/** L'auteur d'un changement : le compte en co-édition ou connecté, sinon personne. */
export function conventionAuthor(collaboration: CollaborationInfo | undefined, session: SessionState | null): ConventionAuthor {
  const user = collaboration?.me ?? (session?.status === 'signed-in' ? session.user : null)
  if (!user) return { id: null, name: null }
  return { id: user.id, name: [user.firstName, user.name].filter(Boolean).join(' ') || null }
}

const CONVENTION_ACTIONS = new Set(['SET_CONVENTIONS', 'SET_TABLE_NAME', 'SET_KEY_NAME', 'RESTORE_CONVENTION'])

export function isConventionAction(action: McdAction): boolean {
  return CONVENTION_ACTIONS.has(action.type)
}

/** Ajoute à un changement de conventions son auteur et son heure, pour l'historique. */
export function stampConventionAction(action: McdAction, author: ConventionAuthor, now: Date = new Date()): McdAction {
  switch (action.type) {
    case 'SET_CONVENTIONS': case 'SET_TABLE_NAME': case 'SET_KEY_NAME': case 'RESTORE_CONVENTION':
      return action.stamp ? action : { ...action, stamp: { id: newId(), at: now.toISOString(), by: author } }
    default:
      return action
  }
}
