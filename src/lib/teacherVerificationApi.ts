import { t } from '../i18n/runtime'
import type { ApiClient, Outcome } from './apiClient'
import { unexpectedResponse } from './apiClient'

/**
 * Demande de vérification prof, pour une adresse que la liste des
 * domaines scolaires ne reconnaît pas. Un administrateur décide.
 * Un ancien serveur n'a pas la route : la demande n'est alors pas
 * proposée.
 */

export type TeacherVerificationStatus = 'pending' | 'approved' | 'rejected'

export interface TeacherVerification {
  id: number
  status: TeacherVerificationStatus
  institution: string
  /** Motif du refus, seulement pour une demande refusée. */
  decisionNote: string | null
  createdAt: string | null
  decidedAt: string | null
}

export interface TeacherVerificationState {
  /** Faux quand le serveur ne connaît pas encore la demande. */
  available: boolean
  /** La dernière demande, ou null s'il n'y en a pas. */
  request: TeacherVerification | null
}

export interface TeacherVerificationInput {
  institution: string
  message: string
}

/** Refus du serveur à l'inscription prof avec une adresse non reconnue. */
const UNRECOGNISED_EMAIL =
  'Pour vous inscrire comme professeur, utilisez votre adresse email scolaire ou universitaire.'

/** Vrai quand l'erreur du champ email est le refus d'adresse non reconnue. */
export function isUnrecognisedTeacherEmail(message: string | undefined): boolean {
  return message !== undefined && (message === UNRECOGNISED_EMAIL || message === t(UNRECOGNISED_EMAIL))
}

const STATUSES: readonly TeacherVerificationStatus[] = ['pending', 'approved', 'rejected']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

export function parseTeacherVerification(raw: unknown): TeacherVerification | null {
  if (!isRecord(raw)) return null
  const status = STATUSES.find((candidate) => candidate === raw.status)
  if (typeof raw.id !== 'number' || status === undefined || typeof raw.institution !== 'string') return null
  return {
    id: raw.id,
    status,
    institution: raw.institution,
    decisionNote: textOrNull(raw.decision_note),
    createdAt: textOrNull(raw.created_at),
    decidedAt: textOrNull(raw.decided_at),
  }
}

export async function fetchTeacherVerification(client: ApiClient): Promise<Outcome<TeacherVerificationState>> {
  const result = await client.request('GET', '/me/teacher-verification')
  if (!result.ok) {
    return result.error.kind === 'not_found'
      ? { ok: true, value: { available: false, request: null } }
      : result
  }
  if (result.data === null) return { ok: true, value: { available: true, request: null } }
  const request = parseTeacherVerification(result.data)
  return request
    ? { ok: true, value: { available: true, request } }
    : { ok: false, error: unexpectedResponse(result.status) }
}

export async function requestTeacherVerification(
  client: ApiClient,
  input: TeacherVerificationInput,
): Promise<Outcome<TeacherVerification>> {
  const message = input.message.trim()
  const result = await client.request('POST', '/me/teacher-verification', {
    institution: input.institution.trim(),
    ...(message !== '' ? { message } : {}),
  })
  if (!result.ok) return result
  const request = parseTeacherVerification(result.data)
  return request ? { ok: true, value: request } : { ok: false, error: unexpectedResponse(result.status) }
}
