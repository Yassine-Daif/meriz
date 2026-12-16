import { describe, expect, it } from 'vitest'
import type { ApiClient, ApiResult, HttpMethod } from './apiClient'
import { apiError } from './apiClient'
import { register } from './authApi'
import {
  fetchTeacherVerification,
  isUnrecognisedTeacherEmail,
  requestTeacherVerification,
} from './teacherVerificationApi'

function fakeClient(result: ApiResult) {
  const sent: { method: HttpMethod; path: string; body: unknown }[] = []
  const client: ApiClient = {
    isConfigured: true,
    request: async (method, path, body) => {
      sent.push({ method, path, body })
      return result
    },
    requestBlob: async () => ({ ok: false, error: apiError('unexpected', null, 'Binaire non simulé.') }),
  }
  return { client, sent }
}

const pending = {
  id: 4,
  status: 'pending',
  institution: 'Liceo di Zagarolo',
  decision_note: null,
  created_at: '2026-12-11T09:00:00+00:00',
  decided_at: null,
}

describe('demande de vérification prof', () => {
  it('lit la dernière demande', async () => {
    const { client, sent } = fakeClient({ ok: true, status: 200, data: pending, body: { data: pending } })

    const outcome = await fetchTeacherVerification(client)

    expect(sent[0]).toMatchObject({ method: 'GET', path: '/me/teacher-verification' })
    expect(outcome).toEqual({
      ok: true,
      value: {
        available: true,
        request: {
          id: 4,
          status: 'pending',
          institution: 'Liceo di Zagarolo',
          decisionNote: null,
          createdAt: '2026-12-11T09:00:00+00:00',
          decidedAt: null,
        },
      },
    })
  })

  it('lit l’absence de demande', async () => {
    const { client } = fakeClient({ ok: true, status: 200, data: null, body: { data: null } })

    expect(await fetchTeacherVerification(client)).toEqual({ ok: true, value: { available: true, request: null } })
  })

  // Un ancien serveur n'a pas la route : la demande n'est pas proposée.
  it('rend la demande indisponible sur un ancien serveur (404)', async () => {
    const { client } = fakeClient({ ok: false, error: apiError('not_found', 404, 'Introuvable.') })

    expect(await fetchTeacherVerification(client)).toEqual({ ok: true, value: { available: false, request: null } })
  })

  it('refuse un statut inconnu', async () => {
    const odd = { ...pending, status: 'maybe' }
    const { client } = fakeClient({ ok: true, status: 200, data: odd, body: { data: odd } })

    expect((await fetchTeacherVerification(client)).ok).toBe(false)
  })

  it('envoie établissement et message, sans message vide', async () => {
    const { client, sent } = fakeClient({ ok: true, status: 201, data: pending, body: { data: pending } })

    await requestTeacherVerification(client, { institution: ' Liceo di Zagarolo ', message: '  ' })

    expect(sent[0]).toEqual({
      method: 'POST',
      path: '/me/teacher-verification',
      body: { institution: 'Liceo di Zagarolo' },
    })
  })

  it('reconnaît le refus d’adresse non reconnue, et lui seul', () => {
    expect(
      isUnrecognisedTeacherEmail(
        'Pour vous inscrire comme professeur, utilisez votre adresse email scolaire ou universitaire.',
      ),
    ).toBe(true)
    expect(isUnrecognisedTeacherEmail('Un compte existe déjà avec cette adresse email.')).toBe(false)
    expect(isUnrecognisedTeacherEmail(undefined)).toBe(false)
  })

  it('ajoute la demande à l’inscription seulement quand elle est faite', async () => {
    const { client, sent } = fakeClient({ ok: false, error: apiError('validation', 422, 'Refus.') })
    const base = { firstName: 'Ada', name: 'Lovelace', email: 'ada@liceo.it', password: 'secret123', usageCategory: 'teacher' as const }

    await register(client, base)
    await register(client, { ...base, teacherVerification: { institution: 'Liceo', message: 'Informatique' } })

    expect(sent[0]?.body).not.toHaveProperty('request_teacher_verification')
    expect(sent[1]?.body).toMatchObject({
      request_teacher_verification: true,
      teacher_institution: 'Liceo',
      teacher_message: 'Informatique',
    })
  })
})
