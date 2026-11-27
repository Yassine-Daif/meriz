import { t } from "../i18n/runtime"
import type { ApiClient, ApiError, Outcome } from './apiClient'
import { unexpectedResponse } from './apiClient'
import { optionalText } from './authApi'
import { parseAssignment } from './assignmentsApi'
import type { Assignment } from './assignmentsApi'
import type { ExamTools } from './assignmentInterface'
import { parsePublicProfile } from './classroomsApi'
import type { PublicProfile } from './classroomsApi'

/**
 * Mode examen d'un devoir. Le prof le pose et le lève, le serveur ferme
 * tout le reste à l'élève et tient la trace de la séance. L'application
 * lit cet état et se réduit : elle ne décide jamais seule.
 *
 * Une page web ne verrouille pas le poste. Les sorties d'onglet sont
 * signalées par le navigateur, donc indicatives.
 */

/** Les outils que le prof rend pendant l'épreuve. Tous retirés par défaut. */
export type ExamSettings = ExamTools

export const EXAM_TOOLS = ['learn', 'copy', 'export_image', 'export_model'] as const satisfies readonly (keyof ExamSettings)[]

export const CLOSED_EXAM: ExamSettings = { learn: false, copy: false, export_image: false, export_model: false }

/** L'examen en cours pour moi, tel que `/me/exam` le décrit. */
export interface ActiveExam {
  assignmentId: string
  classroomId: string
  title: string
  startedAt: string | null
  settings: ExamSettings
  /** Mon document d'examen, null tant que je n'ai pas commencé. */
  documentId: string | null
  submitted: boolean
}

export type ExamEventType =
  | 'exam_started'
  | 'exam_updated'
  | 'exam_stopped'
  | 'work_opened'
  | 'work_saved'
  | 'submitted'
  | 'blocked'
  | 'focus_lost'
  | 'focus_back'

export type ExamEventSource = 'server' | 'client'

export interface ExamEvent {
  id: string
  type: string
  source: ExamEventSource
  /** Route refusée, pour un événement « blocked ». */
  route: string | null
  occurredAt: string
  user: PublicProfile
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Un champ absent ou illisible vaut « retiré » : on ne rend rien par erreur. */
export function parseExamSettings(raw: unknown): ExamSettings {
  if (!isRecord(raw)) {
    return { ...CLOSED_EXAM }
  }
  return {
    learn: raw.learn === true,
    copy: raw.copy === true,
    export_image: raw.export_image === true,
    export_model: raw.export_model === true,
  }
}

export function parseActiveExam(raw: unknown): ActiveExam | null | undefined {
  if (raw === null) {
    return null
  }
  if (
    !isRecord(raw) ||
    typeof raw.assignment_id !== 'string' ||
    raw.assignment_id === '' ||
    typeof raw.classroom_id !== 'string' ||
    typeof raw.title !== 'string'
  ) {
    return undefined
  }
  const startedAt = optionalText(raw.started_at)
  const documentId = optionalText(raw.document_id)
  if (startedAt === undefined || documentId === undefined) {
    return undefined
  }
  return {
    assignmentId: raw.assignment_id,
    classroomId: raw.classroom_id,
    title: raw.title,
    startedAt,
    settings: parseExamSettings(raw.settings),
    documentId,
    submitted: raw.submitted === true,
  }
}

export function parseExamEvent(raw: unknown): ExamEvent | null {
  if (
    !isRecord(raw) ||
    typeof raw.id !== 'string' ||
    typeof raw.type !== 'string' ||
    (raw.source !== 'server' && raw.source !== 'client') ||
    typeof raw.occurred_at !== 'string'
  ) {
    return null
  }
  const user = parsePublicProfile(raw.user)
  if (!user) {
    return null
  }
  const details = isRecord(raw.details) ? raw.details : null
  return {
    id: raw.id,
    type: raw.type,
    source: raw.source,
    route: details && typeof details.route === 'string' ? details.route : null,
    occurredAt: raw.occurred_at,
    user,
  }
}

function examPath(id: string, suffix: string): string {
  return `/assignments/${encodeURIComponent(id)}${suffix}`
}

async function assignmentRequest(
  client: ApiClient,
  method: 'POST' | 'DELETE',
  assignmentId: string,
  body?: unknown,
): Promise<Outcome<Assignment>> {
  const result = await client.request(method, examPath(assignmentId, '/exam-mode'), body)
  if (!result.ok) {
    return result
  }
  const assignment = parseAssignment(result.data)
  return assignment ? { ok: true, value: assignment } : { ok: false, error: unexpectedResponse(result.status) }
}

/** Lancer l'examen, ou changer ses outils s'il tourne déjà. */
export function startExam(client: ApiClient, assignmentId: string, settings: ExamSettings): Promise<Outcome<Assignment>> {
  return assignmentRequest(client, 'POST', assignmentId, { settings })
}

export function stopExam(client: ApiClient, assignmentId: string): Promise<Outcome<Assignment>> {
  return assignmentRequest(client, 'DELETE', assignmentId)
}

/** Le journal, du plus ancien au plus récent. Avec after, seulement la suite. */
export async function listExamEvents(
  client: ApiClient,
  assignmentId: string,
  after: string | null = null,
): Promise<Outcome<ExamEvent[]>> {
  const query = after === null ? '' : `?after=${encodeURIComponent(after)}`
  const result = await client.request('GET', examPath(assignmentId, `/exam-events${query}`))
  if (!result.ok) {
    return result
  }
  if (!Array.isArray(result.data)) {
    return { ok: false, error: unexpectedResponse(result.status) }
  }
  const events: ExamEvent[] = []
  for (const item of result.data) {
    const parsed = parseExamEvent(item)
    if (!parsed) {
      return { ok: false, error: unexpectedResponse(result.status) }
    }
    events.push(parsed)
  }
  return { ok: true, value: events }
}

/** Ce que le navigateur signale. Un échec ne gêne jamais l'élève. */
export async function reportExamEvent(
  client: ApiClient,
  assignmentId: string,
  type: 'focus_lost' | 'focus_back',
): Promise<void> {
  try {
    await client.request('POST', examPath(assignmentId, '/exam-events'), { type })
  } catch {
    // Signalement indicatif : perdu, il ne bloque rien.
  }
}

export async function getMyExam(client: ApiClient): Promise<Outcome<ActiveExam | null>> {
  const result = await client.request('GET', '/me/exam')
  if (!result.ok) {
    return result
  }
  const exam = parseActiveExam(result.data)
  return exam === undefined ? { ok: false, error: unexpectedResponse(result.status) } : { ok: true, value: exam }
}

/** Le serveur a refusé la route parce qu'un examen tourne. */
export function isExamLocked(error: ApiError): boolean {
  return error.status === 423
}

/* ------------------------------------------------------------------ */
/* Affichage                                                          */

export function examEventLabel(event: ExamEvent): string {
  switch (event.type) {
    case 'exam_started': return t("Examen lancé")
    case 'exam_updated': return t("Outils de l’examen modifiés")
    case 'exam_stopped': return t("Examen arrêté")
    case 'work_opened': return t("Travail ouvert")
    case 'work_saved': return t("Travail enregistré")
    case 'submitted': return t("Travail rendu")
    case 'blocked': return t("Action refusée")
    case 'focus_lost': return t("A quitté l’onglet")
    case 'focus_back': return t("Retour dans l’onglet")
    default: return event.type
  }
}

export function examSourceLabel(source: ExamEventSource): string {
  return source === 'server' ? t("Serveur") : t("Signalé par le navigateur")
}

export function examToolLabel(tool: keyof ExamSettings): string {
  switch (tool) {
    case 'learn': return t("Page Apprendre")
    case 'copy': return t("Boutons copier (MLD, SQL, code)")
    case 'export_image': return t("Export en image")
    case 'export_model': return t("Export du fichier et lien de partage")
  }
}

/** Ajoute la suite du journal sans doublon : deux relevés peuvent se chevaucher. */
export function mergeExamEvents(known: readonly ExamEvent[], incoming: readonly ExamEvent[]): ExamEvent[] {
  const seen = new Set(known.map((event) => event.id))
  const merged = [...known]
  for (const event of incoming) {
    if (!seen.has(event.id)) {
      seen.add(event.id)
      merged.push(event)
    }
  }
  return merged
}

/**
 * Le point de reprise du relevé suivant. Une seconde de marge : deux
 * événements de la même seconde ne se perdent pas, le doublon est écarté.
 */
export function nextEventsCursor(events: readonly ExamEvent[]): string | null {
  const last = events.at(-1)
  if (!last) return null
  const time = new Date(last.occurredAt).getTime()
  return Number.isNaN(time) ? null : new Date(time - 1000).toISOString()
}

/** Sorties d'onglet signalées, par élève. */
export function focusLossCounts(events: readonly ExamEvent[]): Map<number, number> {
  const counts = new Map<number, number>()
  for (const event of events) {
    if (event.type === 'focus_lost') counts.set(event.user.id, (counts.get(event.user.id) ?? 0) + 1)
  }
  return counts
}
