import { afterEach, describe, expect, it, vi } from 'vitest'
import { reportExerciseOpened } from './exerciseStats'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("reportExerciseOpened, compteur anonyme des exercices", () => {
  it("envoie l'exercice et le mode, sans jeton", () => {
    vi.stubEnv('VITE_API_URL', 'https://api.meriz.fr')
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })))
    vi.stubGlobal('fetch', fetchMock)

    reportExerciseOpened('05-college', 'start')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.meriz.fr/api/stats/exercise-opened')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ exercise: '05-college', mode: 'start' })
    expect(Object.keys(init.headers ?? {})).not.toContain('Authorization')
  })

  it("se tait quand le serveur échoue ou n'est pas configuré", async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.meriz.fr')
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('hors ligne'))))
    expect(() => reportExerciseOpened('09-hotel', 'solution')).not.toThrow()
    await Promise.resolve()

    vi.stubEnv('VITE_API_URL', '')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    reportExerciseOpened('09-hotel', 'solution')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
