import type { ApiClient, Outcome } from './apiClient'
import { unexpectedResponse } from './apiClient'
import { optionalText } from './authApi'
import { DEFAULT_AVATAR_BG, DEFAULT_AVATAR_FG, parseAvatarColor } from './color'

/**
 * Classes : rejoindre par code côté élève, créer et gérer côté prof.
 * Les personnes arrivent toujours en profil public, sans email de
 * connexion. Le code et les dates d'arrivée ne sont renvoyés qu'aux profs
 * de la classe : l'application ne les affiche que s'ils sont présents.
 *
 * Une classe a un prof responsable et des co-profs éventuels. Les champs
 * de l'équipe (`my_rights`, `co_teachers`, `pending_teachers`) manquent sur
 * un ancien serveur : un prof y garde alors tous les droits.
 */

export interface PublicProfile {
  id: number
  name: string
  firstName: string | null
  /** Présentation, seulement si la personne la partage. */
  bio: string | null
  /** Contact, seulement si la personne le partage. */
  contact: string | null
  /** Couleurs de la pastille d'initiales : toujours visibles. */
  avatarBg: string
  avatarFg: string
}

export interface ClassroomMember extends PublicProfile {
  /** Date d'arrivée, visible par le prof de la classe seulement. */
  joinedAt: string | null
}

export type ClassroomRole = 'teacher' | 'student'

/** Droits qu'un responsable accorde à un co-prof. Lire la classe est acquis. */
export type TeachingRight = 'grade' | 'assign' | 'students' | 'library'

export const TEACHING_RIGHTS: readonly TeachingRight[] = ['grade', 'assign', 'students', 'library']

export type TeachingRights = Record<TeachingRight, boolean>

/** Mes droits de prof dans la classe. Le responsable les a tous. */
export interface MyTeachingRights extends TeachingRights {
  owner: boolean
}

export interface CoTeacher extends PublicProfile {
  /** Place dans l'équipe, et droits : visibles par les profs seulement. */
  seatId: string | null
  rights: TeachingRights | null
}

/** Invitation envoyée, en attente de réponse : vue du responsable. */
export interface PendingTeacher {
  id: string
  email: string
  name: string
  firstName: string | null
  invitedAt: string | null
}

const ALL_RIGHTS: MyTeachingRights = { owner: true, grade: true, assign: true, students: true, library: true }
const NO_RIGHTS: MyTeachingRights = { owner: false, grade: false, assign: false, students: false, library: false }

export interface ClassroomSummary {
  id: string
  name: string
  /** Mon rôle dans cette classe. */
  myRole: ClassroomRole
  /** Code pour rejoindre, visible par le prof de la classe seulement. */
  joinCode: string | null
  membersCount: number | null
  teacher: PublicProfile | null
  /** Co-profs qui ont accepté, du plus ancien au plus récent. */
  coTeachers: CoTeacher[]
  /** Mes droits. Un élève n'en a aucun. */
  myRights: MyTeachingRights
  createdAt: string | null
}

export interface ClassroomDetail extends ClassroomSummary {
  members: ClassroomMember[]
  /** Invitations en attente, pour le responsable seulement. */
  pendingTeachers: PendingTeacher[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parsePublicProfile(raw: unknown): PublicProfile | null {
  if (!isRecord(raw) || typeof raw.id !== 'number' || typeof raw.name !== 'string') {
    return null
  }
  const firstName = optionalText(raw.first_name)
  const bio = optionalText(raw.bio)
  const contact = optionalText(raw.contact)
  if (firstName === undefined || bio === undefined || contact === undefined) {
    return null
  }
  return {
    id: raw.id,
    name: raw.name,
    firstName,
    bio,
    contact,
    avatarBg: parseAvatarColor(raw.avatar_bg, DEFAULT_AVATAR_BG),
    avatarFg: parseAvatarColor(raw.avatar_fg, DEFAULT_AVATAR_FG),
  }
}

function parseRights(raw: unknown): TeachingRights | null {
  if (!isRecord(raw)) return null
  const { grade, assign, students, library } = raw
  if (typeof grade !== 'boolean' || typeof assign !== 'boolean' || typeof students !== 'boolean' || typeof library !== 'boolean') return null
  return { grade, assign, students, library }
}

function parseMyRights(raw: unknown, role: ClassroomRole): MyTeachingRights | null {
  if (role === 'student') return NO_RIGHTS
  // Ancien serveur : un seul prof par classe, qui a tout.
  if (raw === undefined) return ALL_RIGHTS
  const rights = parseRights(raw)
  if (!rights || !isRecord(raw) || typeof raw.owner !== 'boolean') return null
  return { owner: raw.owner, ...rights }
}

function parseCoTeacher(raw: unknown): CoTeacher | null {
  const profile = parsePublicProfile(raw)
  if (!profile || !isRecord(raw)) return null
  const seatId = optionalText(raw.seat_id)
  if (seatId === undefined) return null
  let rights: TeachingRights | null = null
  if (raw.rights !== undefined) {
    rights = parseRights(raw.rights)
    if (!rights) return null
  }
  return { ...profile, seatId, rights }
}

function parsePendingTeacher(raw: unknown): PendingTeacher | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.email !== 'string' || typeof raw.name !== 'string') return null
  const firstName = optionalText(raw.first_name)
  const invitedAt = optionalText(raw.invited_at)
  if (firstName === undefined || invitedAt === undefined) return null
  return { id: raw.id, email: raw.email, name: raw.name, firstName, invitedAt }
}

function parseList<T>(raw: unknown, parse: (item: unknown) => T | null): T[] | null {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) return null
  const items: T[] = []
  for (const item of raw) {
    const parsed = parse(item)
    if (!parsed) return null
    items.push(parsed)
  }
  return items
}

export function parseClassroomSummary(raw: unknown): ClassroomSummary | null {
  if (
    !isRecord(raw) ||
    typeof raw.id !== 'string' ||
    raw.id === '' ||
    typeof raw.name !== 'string' ||
    (raw.my_role !== 'teacher' && raw.my_role !== 'student')
  ) {
    return null
  }
  const joinCode = optionalText(raw.join_code)
  const createdAt = optionalText(raw.created_at)
  if (joinCode === undefined || createdAt === undefined) {
    return null
  }
  if (raw.members_count !== undefined && typeof raw.members_count !== 'number') {
    return null
  }
  let teacher: PublicProfile | null = null
  if (raw.teacher !== undefined && raw.teacher !== null) {
    teacher = parsePublicProfile(raw.teacher)
    if (!teacher) return null
  }
  const coTeachers = parseList(raw.co_teachers, parseCoTeacher)
  const myRights = parseMyRights(raw.my_rights, raw.my_role)
  if (!coTeachers || !myRights) return null
  return {
    id: raw.id,
    name: raw.name,
    myRole: raw.my_role,
    joinCode,
    membersCount: typeof raw.members_count === 'number' ? raw.members_count : null,
    teacher,
    coTeachers,
    myRights,
    createdAt,
  }
}

export function parseClassroomDetail(raw: unknown): ClassroomDetail | null {
  const summary = parseClassroomSummary(raw)
  if (!summary || !isRecord(raw) || !Array.isArray(raw.members)) {
    return null
  }
  const members: ClassroomMember[] = []
  for (const item of raw.members) {
    const profile = parsePublicProfile(item)
    const joinedAt = isRecord(item) ? optionalText(item.joined_at) : undefined
    if (!profile || joinedAt === undefined) {
      return null
    }
    members.push({ ...profile, joinedAt })
  }
  const pendingTeachers = parseList(raw.pending_teachers, parsePendingTeacher)
  if (!pendingTeachers) return null
  return { ...summary, members, pendingTeachers }
}

/* ------------------------------------------------------------------ */
/* Code de classe                                                      */

/** Règle du serveur : majuscules, sans espaces ni tirets. */
export function normalizeJoinCode(input: string): string {
  return input.replace(/[\s-]+/g, '').toUpperCase()
}

/** Affichage lisible : « ABCD-EFGH ». La saisie accepte cette forme. */
export function formatJoinCode(code: string): string {
  const normalized = normalizeJoinCode(code)
  return normalized.length === 8 ? `${normalized.slice(0, 4)}-${normalized.slice(4)}` : normalized
}

/* ------------------------------------------------------------------ */
/* Appels                                                              */

function classroomPath(id: string): string {
  return `/classrooms/${encodeURIComponent(id)}`
}

async function detailRequest(
  client: ApiClient,
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  body?: Record<string, string | boolean>,
): Promise<Outcome<ClassroomDetail>> {
  const result = await client.request(method, path, body)
  if (!result.ok) return result
  const classroom = parseClassroomDetail(result.data)
  return classroom ? { ok: true, value: classroom } : { ok: false, error: unexpectedResponse(result.status) }
}

async function emptyRequest(client: ApiClient, path: string): Promise<Outcome<void>> {
  const result = await client.request('DELETE', path)
  return result.ok ? { ok: true, value: undefined } : result
}

export async function listClassrooms(client: ApiClient): Promise<Outcome<ClassroomSummary[]>> {
  const result = await client.request('GET', '/classrooms')
  if (!result.ok) return result
  if (!Array.isArray(result.data)) {
    return { ok: false, error: unexpectedResponse(result.status) }
  }
  const classrooms: ClassroomSummary[] = []
  for (const raw of result.data) {
    const classroom = parseClassroomSummary(raw)
    if (!classroom) return { ok: false, error: unexpectedResponse(result.status) }
    classrooms.push(classroom)
  }
  return { ok: true, value: classrooms }
}

export function getClassroom(client: ApiClient, id: string): Promise<Outcome<ClassroomDetail>> {
  return detailRequest(client, 'GET', classroomPath(id))
}

/** Rejoindre par code (élève). Le code est normalisé avant l'envoi. */
export function joinClassroom(client: ApiClient, code: string): Promise<Outcome<ClassroomDetail>> {
  return detailRequest(client, 'POST', '/classrooms/join', { code: normalizeJoinCode(code) })
}

export function leaveClassroom(client: ApiClient, id: string): Promise<Outcome<void>> {
  return emptyRequest(client, `${classroomPath(id)}/membership`)
}

/** Créer une classe (compte prof). */
export function createClassroom(client: ApiClient, name: string): Promise<Outcome<ClassroomDetail>> {
  return detailRequest(client, 'POST', '/classrooms', { name })
}

export function renameClassroom(client: ApiClient, id: string, name: string): Promise<Outcome<ClassroomDetail>> {
  return detailRequest(client, 'PATCH', classroomPath(id), { name })
}

/** Nouveau code : l'ancien cesse de fonctionner. */
export function regenerateJoinCode(client: ApiClient, id: string): Promise<Outcome<ClassroomDetail>> {
  return detailRequest(client, 'POST', `${classroomPath(id)}/code`)
}

export function deleteClassroom(client: ApiClient, id: string): Promise<Outcome<void>> {
  return emptyRequest(client, classroomPath(id))
}

export function removeMember(client: ApiClient, id: string, memberId: number): Promise<Outcome<void>> {
  return emptyRequest(client, `${classroomPath(id)}/members/${memberId}`)
}

/* ------------------------------------------------------------------ */
/* Équipe enseignante                                                  */

/** Inviter un co-prof par l'adresse de son compte prof (responsable). */
export function inviteTeacher(client: ApiClient, id: string, email: string): Promise<Outcome<ClassroomDetail>> {
  return detailRequest(client, 'POST', `${classroomPath(id)}/teachers`, { email: email.trim() })
}

export function updateTeacherRights(client: ApiClient, id: string, seatId: string, rights: Partial<TeachingRights>): Promise<Outcome<ClassroomDetail>> {
  return detailRequest(client, 'PATCH', `${classroomPath(id)}/teachers/${encodeURIComponent(seatId)}`, rights)
}

/** Retirer un co-prof, annuler une invitation, ou quitter l'équipe soi-même. */
export function removeTeacher(client: ApiClient, id: string, seatId: string): Promise<Outcome<void>> {
  return emptyRequest(client, `${classroomPath(id)}/teachers/${encodeURIComponent(seatId)}`)
}

/** Invitation reçue, à accepter ou refuser. */
export interface ClassroomInvitation {
  id: string
  classroom: { id: string; name: string }
  teacher: PublicProfile
  invitedAt: string | null
}

export function parseClassroomInvitation(raw: unknown): ClassroomInvitation | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !isRecord(raw.classroom)) return null
  const { id: classroomId, name } = raw.classroom
  const teacher = parsePublicProfile(raw.teacher)
  const invitedAt = optionalText(raw.invited_at)
  if (typeof classroomId !== 'string' || typeof name !== 'string' || !teacher || invitedAt === undefined) return null
  return { id: raw.id, classroom: { id: classroomId, name }, teacher, invitedAt }
}

export async function listClassroomInvitations(client: ApiClient): Promise<Outcome<ClassroomInvitation[]>> {
  const result = await client.request('GET', '/me/classroom-invitations')
  if (!result.ok) return result
  const invitations = parseList(result.data, parseClassroomInvitation)
  return invitations && Array.isArray(result.data) ? { ok: true, value: invitations } : { ok: false, error: unexpectedResponse(result.status) }
}

export function acceptInvitation(client: ApiClient, invitationId: string): Promise<Outcome<ClassroomDetail>> {
  return detailRequest(client, 'POST', `/classroom-invitations/${encodeURIComponent(invitationId)}/accept`)
}

export function declineInvitation(client: ApiClient, invitationId: string): Promise<Outcome<void>> {
  return emptyRequest(client, `/classroom-invitations/${encodeURIComponent(invitationId)}`)
}
