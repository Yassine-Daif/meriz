import { describe, expect, it, vi } from 'vitest'
import {
  announcementIsNear,
  compareVersions,
  createServiceStore,
  minutesUntil,
  parseServerStatus,
  parseVersionFile,
} from './serviceStatus'

const STATUS = {
  minimum_version: null,
  legacy_clients_until: '2026-12-12',
  maintenance: { active: false, message: 'Mise à jour 2.0', starts_at: '2026-12-01T21:00:00+01:00', ends_at: null },
}

describe('versions', () => {
  it('compare chiffre par chiffre, pas comme du texte', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0)
    expect(compareVersions('2.0.0', '2.0.0')).toBe(0)
    expect(compareVersions('1.7.2', '2.0.0')).toBeLessThan(0)
    expect(compareVersions('2.0', '2.0.0')).toBe(0)
  })
})

describe('lectures', () => {
  it('lit la réponse de /api/status', () => {
    expect(parseServerStatus(STATUS)).toEqual({
      minimumVersion: null,
      maintenanceActive: false,
      announcement: { message: 'Mise à jour 2.0', startsAt: '2026-12-01T21:00:00+01:00', endsAt: null },
    })
  })

  it('sans fenêtre, aucune annonce', () => {
    expect(parseServerStatus({ ...STATUS, maintenance: { active: true, message: null, starts_at: null, ends_at: null } }))
      .toEqual({ minimumVersion: null, maintenanceActive: true, announcement: null })
  })

  it('refuse une réponse illisible', () => {
    expect(parseServerStatus({ status: 'ok' })).toBeNull()
    expect(parseVersionFile({ version: '2.0.0' })).toBeNull()
    expect(parseVersionFile({ version: '2.0.0', build: 'b1' })).toEqual({ version: '2.0.0', build: 'b1' })
  })
})

describe('annonce de maintenance', () => {
  const now = Date.parse('2026-12-01T20:00:00+01:00')

  it('compte les minutes avant le début, arrondies au-dessus', () => {
    expect(minutesUntil('2026-12-01T20:24:10+01:00', now)).toBe(25)
    expect(minutesUntil('2026-12-01T19:00:00+01:00', now)).toBeNull()
  })

  it('s’affiche dans les 48 heures avant le début', () => {
    expect(announcementIsNear({ message: null, startsAt: '2026-12-03T19:00:00+01:00', endsAt: null }, now)).toBe(true)
    expect(announcementIsNear({ message: null, startsAt: '2026-12-04T21:00:00+01:00', endsAt: null }, now)).toBe(false)
  })
})

describe('état partagé', () => {
  it('un 503 ouvre la maintenance, la fin prévient ceux qui doivent renvoyer', () => {
    const store = createServiceStore('2.0.0')
    const restored = vi.fn()
    store.onRestored(restored)

    store.signal('maintenance')
    expect(store.get().maintenance).toBe(true)
    expect(restored).not.toHaveBeenCalled()

    store.applyStatus({ minimumVersion: null, maintenanceActive: false, announcement: null })
    expect(store.get().maintenance).toBe(false)
    expect(restored).toHaveBeenCalledOnce()
  })

  it('une version sous le minimum est dépassée, et le reste', () => {
    const store = createServiceStore('1.7.2')
    store.applyStatus({ minimumVersion: '2.0.0', maintenanceActive: false, announcement: null })
    expect(store.get().outdated).toBe(true)

    store.applyStatus({ minimumVersion: null, maintenanceActive: false, announcement: null })
    expect(store.get().outdated).toBe(true)
  })

  it('un 426 marque la version dépassée', () => {
    const store = createServiceStore('2.0.0')
    const listener = vi.fn()
    store.subscribe(listener)

    store.signal('outdated')
    store.signal('outdated')

    expect(store.get().outdated).toBe(true)
    expect(listener).toHaveBeenCalledOnce()
  })

  it('un nouveau build se signale une fois', () => {
    const store = createServiceStore('2.0.0')
    store.markNewBuild()
    expect(store.get().newBuild).toBe(true)
  })
})
