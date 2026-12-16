import { describe, expect, it } from 'vitest'
import type { ApiClient, ApiResult, HttpMethod } from './apiClient'
import { apiError } from './apiClient'
import {
  focusLossCounts,
  getMyExam,
  isExamLocked,
  listExamEvents,
  mergeExamEvents,
  nextEventsCursor,
  parseExamSettings,
  reportExamEvent,
  startExam,
  stopExam,
} from './examApi'
import type { ExamEvent } from './examApi'
import { createFocusTracker } from './examFocus'
import type { FocusSignal } from './examFocus'

interface Sent {
  method: HttpMethod
  path: string
  body: unknown
}

function scriptedClient(responses: ApiResult[]) {
  const sent: Sent[] = []
  const client: ApiClient = {
    isConfigured: true,
    request: async (method, path, body) => {
      sent.push({ method, path, body })
      return responses.shift() ?? { ok: true, status: 204, data: undefined, body: undefined }
    },
    requestBlob: async () => ({ ok: false, error: apiError('unexpected', null, 'Binaire non simulé.') }),
  }
  return { client, sent }
}

const ok = (data: unknown): ApiResult => ({ ok: true, status: 200, data, body: { data } })

const alice = { id: 7, name: 'Martin', first_name: 'Alice', bio: null, contact: null, avatar_bg: '#e0e7ff', avatar_fg: '#1e1b4b' }

const serverAssignment = {
  id: '01EXAM',
  classroom_id: '01CLASS',
  title: 'Partiel',
  type: 'exam',
  status: 'published',
  due_at: null,
  published_at: '2026-11-27T08:00:00+00:00',
  image_url: null,
  live_tracking_enabled_at: null,
  created_at: null,
  updated_at: null,
  instructions: 'Modélisez.',
  base_content: null,
  solution_content: null,
  exam_mode: true,
  exam_mode_started_at: '2026-11-27T08:05:00+00:00',
  exam_settings: { learn: true, copy: false, export_image: false, export_model: false },
}

const closed = { learn: false, copy: false, export_image: false, export_model: false }

function event(id: string, type: string, occurredAt: string): ExamEvent {
  return {
    id,
    type,
    source: 'client',
    route: null,
    occurredAt,
    user: { id: alice.id, name: alice.name, firstName: alice.first_name, bio: null, contact: null, avatarBg: alice.avatar_bg, avatarFg: alice.avatar_fg },
  }
}

describe('Réglages de l’examen', () => {
  it('retire tout par défaut, même devant une réponse illisible', () => {
    expect(parseExamSettings(undefined)).toEqual(closed)
    expect(parseExamSettings({ learn: 'true', copy: 1 })).toEqual(closed)
    expect(parseExamSettings({ learn: true })).toEqual({ ...closed, learn: true })
  })
})

describe('Appels du mode examen', () => {
  it('lance avec les outils choisis et lit le devoir rendu', async () => {
    const { client, sent } = scriptedClient([ok(serverAssignment)])
    const settings = { ...closed, learn: true }
    const result = await startExam(client, '01EXAM', settings)
    expect(sent[0]).toEqual({ method: 'POST', path: '/assignments/01EXAM/exam-mode', body: { settings } })
    expect(result.ok && result.value.examMode).toBe(true)
    expect(result.ok && result.value.examSettings?.learn).toBe(true)
  })

  it('arrête par DELETE', async () => {
    const { client, sent } = scriptedClient([ok({ ...serverAssignment, exam_mode: false })])
    const result = await stopExam(client, '01EXAM')
    expect(sent[0]?.method).toBe('DELETE')
    expect(result.ok && result.value.examMode).toBe(false)
  })

  it('demande la suite du journal et refuse une ligne illisible', async () => {
    const line = { id: 'e1', type: 'focus_lost', source: 'client', details: null, occurred_at: '2026-11-27T08:10:00+00:00', user: alice }
    const { client, sent } = scriptedClient([ok([line]), ok([{ ...line, source: 'navigateur' }])])
    const first = await listExamEvents(client, '01EXAM', '2026-11-27T08:00:00.000Z')
    expect(sent[0]?.path).toBe('/assignments/01EXAM/exam-events?after=2026-11-27T08%3A00%3A00.000Z')
    expect(first.ok && first.value[0]?.user.firstName).toBe('Alice')
    expect((await listExamEvents(client, '01EXAM')).ok).toBe(false)
    expect(sent[1]?.path).toBe('/assignments/01EXAM/exam-events')
  })

  it('lit l’examen en cours, ou son absence', async () => {
    const { client } = scriptedClient([
      ok({ assignment_id: '01EXAM', classroom_id: '01CLASS', title: 'Partiel', started_at: null, settings: null, document_id: '01DOC', submitted: true }),
      ok(null),
      ok({ title: 'Partiel' }),
    ])
    const first = await getMyExam(client)
    expect(first.ok && first.value).toMatchObject({ assignmentId: '01EXAM', documentId: '01DOC', submitted: true, settings: closed })
    expect(await getMyExam(client)).toEqual({ ok: true, value: null })
    expect((await getMyExam(client)).ok).toBe(false)
  })

  it('signale une sortie d’onglet sans jamais lever', async () => {
    const client: ApiClient = {
      isConfigured: true,
      request: async () => {
        throw new Error('réseau')
      },
      requestBlob: async () => ({ ok: false, error: apiError('unexpected', null, '') }),
    }
    await expect(reportExamEvent(client, '01EXAM', 'focus_lost')).resolves.toBeUndefined()
  })

  it('reconnaît le refus d’un examen en cours', () => {
    expect(isExamLocked(apiError('forbidden', 423, ''))).toBe(true)
    expect(isExamLocked(apiError('forbidden', 403, ''))).toBe(false)
  })
})

describe('Journal côté prof', () => {
  it('fusionne deux relevés qui se chevauchent sans doublon', () => {
    const a = event('a', 'work_opened', '2026-11-27T08:10:00Z')
    const b = event('b', 'focus_lost', '2026-11-27T08:10:00Z')
    expect(mergeExamEvents([a], [a, b]).map((e) => e.id)).toEqual(['a', 'b'])
  })

  it('reprend une seconde avant le dernier événement', () => {
    expect(nextEventsCursor([])).toBeNull()
    expect(nextEventsCursor([event('a', 'work_saved', '2026-11-27T08:10:05Z')])).toBe('2026-11-27T08:10:04.000Z')
  })

  it('compte les sorties d’onglet par élève', () => {
    const counts = focusLossCounts([
      event('a', 'focus_lost', '2026-11-27T08:10:00Z'),
      event('b', 'focus_back', '2026-11-27T08:11:00Z'),
      event('c', 'focus_lost', '2026-11-27T08:12:00Z'),
    ])
    expect(counts.get(7)).toBe(2)
  })
})

describe('Sorties d’onglet', () => {
  it('ne signale qu’un changement d’état', () => {
    const signals: FocusSignal[] = []
    const tracker = createFocusTracker((signal) => signals.push(signal))
    tracker.update(false)
    tracker.update(true)
    tracker.update(true)
    tracker.update(false)
    tracker.update(false)
    expect(signals).toEqual(['focus_lost', 'focus_back'])
  })
})
