import { describe, expect, it } from 'vitest'
import type { CollabUser, RemotePresence } from '../model/collabProvider'
import { presenceAnnouncement, rosterChanges, rosterOf } from './presenceList'

function person(id: number, firstName: string, role: CollabUser['role'] = 'student'): CollabUser {
  return { id, name: 'Martin', firstName, role, avatarBg: '#000', avatarFg: '#fff' }
}

function tab(user: CollabUser, clientId: number, view: RemotePresence['view'], cursor: RemotePresence['cursor'] = null): RemotePresence {
  return { clientId, user, view, cursor, selection: [], draft: null, ink: null }
}

const lea = person(1, 'Léa')
const tom = person(2, 'Tom')
const prof = person(3, 'Claire', 'teacher')

describe('liste des présents', () => {
  it('met le prof en tête, sans changer l’ordre des autres', () => {
    const roster = rosterOf([lea, prof, tom], [], true)
    expect(roster.map((entry) => entry.person.id)).toEqual([3, 1, 2])
    expect(roster[0]?.teacher).toBe(true)
  })

  it('entre pairs d’un groupe, personne n’est prof de personne', () => {
    const roster = rosterOf([lea, prof, tom], [], false)
    expect(roster.map((entry) => entry.person.id)).toEqual([1, 3, 2])
    expect(roster.some((entry) => entry.teacher)).toBe(false)
  })

  it('regroupe les onglets d’une même personne', () => {
    const [entry] = rosterOf([lea], [tab(lea, 10, 'mld'), tab(lea, 11, 'mcd', { x: 4, y: 5 }), tab(lea, 12, 'mld')], true)
    expect(entry?.views).toEqual(['mld', 'mcd'])
    expect(entry?.cursor).toEqual({ x: 4, y: 5 })
    expect(entry?.view).toBe('mcd')
  })

  it('distingue qui modifie et qui regarde', () => {
    const roster = rosterOf([lea, tom], [tab(lea, 10, 'sql')], true)
    expect(roster.map((entry) => entry.editing)).toEqual([true, false])
    expect(roster[0]?.cursor).toBeNull()
    expect(roster[0]?.view).toBe('sql')
    expect(roster[1]?.view).toBeNull()
  })
})

describe('annonce des arrivées et départs', () => {
  it('nomme une seule personne', () => {
    expect(presenceAnnouncement(rosterChanges([], [lea]))).toBe('Léa Martin a rejoint le document.')
    expect(presenceAnnouncement(rosterChanges([lea, tom], [lea]))).toBe('Tom Martin a quitté le document.')
  })

  it('compte un lot au lieu d’énumérer', () => {
    expect(presenceAnnouncement(rosterChanges([], [lea, tom, prof]))).toBe('3 personnes ont rejoint le document.')
  })

  it('dit les arrivées et les départs en une phrase chacun', () => {
    expect(presenceAnnouncement(rosterChanges([lea], [tom, prof]))).toBe('2 personnes ont rejoint le document. Léa Martin a quitté le document.')
  })

  it('ne dit rien sans changement', () => {
    expect(presenceAnnouncement(rosterChanges([lea], [lea]))).toBeNull()
  })
})
