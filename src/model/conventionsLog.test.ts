import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import type { Mcd, ModelConventions } from './mcd'
import { CONVENTIONS_LOG_LIMIT, appendToLog, diffConventions, parseConventionsLog, restoreConvention } from './conventionsLog'
import type { ConventionLogEntry, ConventionStamp } from './conventionsLog'
import { flexibleConventions } from './conventions'
import { mcdReducer } from './mcdReducer'
import type { McdEditorState } from './mcdReducer'
import { createModelDoc } from './modelDoc'
import { DEFAULT_MPD_SETTINGS } from './mpd'
import { parseModelFile, serializeModel } from '../lib/persistence'
import { canEditConventions, conventionAuthor, stampConventionAction } from '../components/conventionsAccess'
import type { CollaborationInfo } from '../components/useCollaboration'
import { unseenEntries } from '../components/useConventionsNotice'

const camille = { id: 1, name: 'Camille Roy' }
const stamp = (id: string, at: string, by = camille): ConventionStamp => ({ id, at, by })
const empty: Mcd = { properties: [], entities: [{ id: 'e', name: 'Places', attributes: [] }], associations: [] }
const state = (conventions?: ModelConventions): McdEditorState => ({ mcd: { ...empty, ...(conventions ? { conventions } : {}) }, layout: {} })

describe('historique des conventions', () => {
  it('note ce qui change, réglage par réglage', () => {
    expect(diffConventions({ tableCase: 'snake' }, { tableCase: 'upper', singularKeys: true })).toEqual([
      { rule: 'tableCase', before: 'snake', after: 'upper' },
      { rule: 'singularKeys', before: null, after: true },
    ])
    expect(diffConventions({ tableCase: 'snake' }, { tableCase: 'snake', revision: 2 })).toEqual([])
  })

  it('passe par le reducer avec son auteur, et rien sans changement', () => {
    const next = mcdReducer(state(), { type: 'SET_CONVENTIONS', conventions: { foreignKeyFormat: 'key_entity' }, stamp: stamp('a', '2026-12-16T10:00:00Z') })
    expect(next.conventionsLog).toEqual([{ id: 'a', at: '2026-12-16T10:00:00Z', by: camille, changes: [{ rule: 'foreignKeyFormat', before: null, after: 'key_entity' }] }])
    const same = mcdReducer(next, { type: 'SET_CONVENTIONS', conventions: { foreignKeyFormat: 'key_entity' }, stamp: stamp('b', '2026-12-16T10:01:00Z') })
    expect(same.conventionsLog).toHaveLength(1)
    expect(mcdReducer(state(), { type: 'SET_CONVENTIONS', conventions: { tableCase: 'snake' } }).conventionsLog).toBeUndefined()
  })

  it('regroupe la frappe d’un nom, et l’efface si on revient au départ', () => {
    let current = state(flexibleConventions('en'))
    for (const [i, name] of ['l', 'lo', 'loc'].entries()) {
      current = mcdReducer(current, { type: 'SET_KEY_NAME', entityId: 'e', name, stamp: stamp(`k${i}`, `2026-12-16T10:00:0${i}Z`) })
    }
    expect(current.conventionsLog).toHaveLength(1)
    expect(current.conventionsLog?.[0]?.changes[0]).toEqual({ rule: 'keyName:e', before: null, after: 'loc' })
    current = mcdReducer(current, { type: 'SET_KEY_NAME', entityId: 'e', name: '', stamp: stamp('k9', '2026-12-16T10:00:09Z') })
    expect(current.conventionsLog).toBeUndefined()
  })

  it('ne garde que les dernières entrées', () => {
    let log: ConventionLogEntry[] = []
    for (let i = 0; i < CONVENTIONS_LOG_LIMIT + 5; i++) {
      log = appendToLog(log, { ...stamp(`e${i}`, '2026-12-16T10:00:00Z'), changes: [{ rule: 'tableCase', before: null, after: i % 2 ? 'snake' : 'upper' }] })
    }
    expect(log).toHaveLength(CONVENTIONS_LOG_LIMIT)
    expect(log[0]?.id).toBe('e5')
  })

  it('revient sur un réglage précis sans toucher aux autres', () => {
    const conventions = flexibleConventions('en')
    expect(restoreConvention(conventions, 'foreignKeyFormat', null).foreignKeyFormat).toBeUndefined()
    expect(restoreConvention(conventions, 'foreignKeyFormat', null).tableCase).toBe('snake')
    expect(restoreConvention(conventions, 'tableCase', 'upper').tableCase).toBe('upper')
    expect(restoreConvention(conventions, 'tableCase', 'inconnu').tableCase).toBeUndefined()
    const restored = mcdReducer(state(conventions), { type: 'RESTORE_CONVENTION', rule: 'singularKeys', value: null, stamp: stamp('r', '2026-12-16T10:00:00Z') })
    expect(restored.mcd.conventions?.singularKeys).toBeUndefined()
    expect(restored.conventionsLog?.[0]?.changes).toEqual([{ rule: 'singularKeys', before: true, after: null }])
  })

  it('fait l’aller-retour dans un fichier, et écarte une entrée abîmée', () => {
    const logged = mcdReducer(state(), { type: 'SET_CONVENTIONS', conventions: { tableCase: 'snake' }, stamp: stamp('a', '2026-12-16T10:00:00Z') })
    const parsed = parseModelFile(serializeModel(logged, DEFAULT_MPD_SETTINGS))
    expect(parsed.ok && parsed.state.conventionsLog).toEqual(logged.conventionsLog)
    expect(parseConventionsLog([{ id: 'x' }, 'rien', { id: 'y', at: 'a', by: null, changes: [{ rule: 'r', before: 1, after: 2 }] }])).toEqual([])
  })

  it('se partage en co-édition, et un pair voit l’entrée de l’autre', () => {
    const first = createModelDoc(state())
    const second = createModelDoc(state(), { seed: false })
    second.sync.applyRemote(first.sync.diffSince(new Uint8Array([0])))
    first.apply({ type: 'SET_CONVENTIONS', conventions: { tableCase: 'snake' }, stamp: stamp('a', '2026-12-16T10:00:00Z') })
    second.sync.applyRemote(first.sync.diffSince(second.sync.stateVector()))
    expect(second.snapshot().conventionsLog?.map((entry) => entry.id)).toEqual(['a'])
    const copy = new Y.Doc()
    Y.applyUpdate(copy, first.sync.diffSince(new Uint8Array([0])))
    expect(copy.getArray('conventionsLog').length).toBe(1)
  })
})

describe('droit de changer les conventions', () => {
  const me = { id: 5, name: 'Roy', firstName: 'Camille', role: 'student' as const, avatarBg: '', avatarFg: '' }
  const info = (extra: Partial<CollaborationInfo>): CollaborationInfo => ({ documentId: 'd', me, role: 'owner', ...extra })

  it('suit le rôle sur le fichier', () => {
    expect(canEditConventions(undefined, false)).toBe(true)
    expect(canEditConventions(undefined, true)).toBe(false)
    expect(canEditConventions(info({ role: 'owner' }), false)).toBe(true)
    expect(canEditConventions(info({ role: 'guest' }), false)).toBe(false)
    expect(canEditConventions(info({ role: 'guest', me: { ...me, role: 'teacher' } }), false)).toBe(true)
    expect(canEditConventions(info({ role: 'member', conventionsOwnerId: 5 }), false)).toBe(true)
    expect(canEditConventions(info({ role: 'member', conventionsOwnerId: 9 }), false)).toBe(false)
    expect(canEditConventions(info({ role: 'member' }), false)).toBe(true)
    expect(canEditConventions(info({ role: 'observer' }), false)).toBe(false)
  })

  it('signe un changement de conventions, et lui seul', () => {
    const author = conventionAuthor(info({}), null)
    expect(author).toEqual({ id: 5, name: 'Camille Roy' })
    const stamped = stampConventionAction({ type: 'SET_CONVENTIONS', conventions: {} }, author, new Date('2026-12-16T10:00:00Z'))
    expect(stamped.type === 'SET_CONVENTIONS' && stamped.stamp?.at).toBe('2026-12-16T10:00:00.000Z')
    expect(stampConventionAction({ type: 'RESET_UML_LAYOUT' }, author)).toEqual({ type: 'RESET_UML_LAYOUT' })
  })
})

describe('pastille des changements', () => {
  const entry = (id: string, byId: number | null): ConventionLogEntry => ({ ...stamp(id, '2026-12-16T10:00:00Z', { id: byId, name: 'X' } as typeof camille), changes: [{ rule: 'tableCase', before: null, after: 'snake' }] })

  it('signale les changements des autres, pas les miens ni ceux déjà vus', () => {
    const log = [entry('old', 2), entry('mine', 5), entry('theirs', 2)]
    expect(unseenEntries(log, new Set(['old']), 5).map((item) => item.id)).toEqual(['theirs'])
  })
})
