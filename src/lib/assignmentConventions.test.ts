import { describe, expect, it } from 'vitest'
import { conventionsDiffer, parseAssignmentConventions, withAssignmentConventions } from './assignmentConventions'
import { parsePreset, presetOf, samePreset } from './conventionsPreset'

describe('mon réglage', () => {
  it('garde les règles, sans les noms propres au modèle ni la révision', () => {
    expect(presetOf({ sharedAttributeNames: true, revision: 2, tableNames: { a: 'b' }, keyNames: { c: 'd' } })).toEqual({ sharedAttributeNames: true })
    expect(presetOf({ tableNames: { a: 'b' } })).toBeNull()
    expect(parsePreset({ foreignKeyFormat: 'key_entity', inconnu: 1, tableCase: 'shout' })).toEqual({ foreignKeyFormat: 'key_entity' })
  })

  it('compare deux réglages sans tenir compte de l’ordre', () => {
    expect(samePreset({ tableCase: 'snake', singularKeys: true }, { singularKeys: true, tableCase: 'snake' })).toBe(true)
    expect(samePreset(null, {})).toBe(true)
    expect(samePreset({ tableCase: 'snake' }, null)).toBe(false)
  })
})

describe('conventions d’un devoir', () => {
  const settings = parseAssignmentConventions({ conventions: { foreignKeyFormat: 'entity_key', mldNotation: 'pk-fk' }, imposed: true })!

  it('se lisent, imposées par défaut', () => {
    expect(settings).toEqual({ conventions: { foreignKeyFormat: 'entity_key', mldNotation: 'pk-fk' }, imposed: true })
    expect(parseAssignmentConventions({ conventions: { tableCase: 'snake' } })?.imposed).toBe(true)
    expect(parseAssignmentConventions({ conventions: {}, imposed: true })).toBeNull()
    expect(parseAssignmentConventions('rien')).toBeNull()
  })

  it('remplacent les règles du travail, en gardant ses noms choisis', () => {
    const work = { foreignKeyFormat: 'camel' as const, tableNames: { e: 'lieux' } }
    expect(conventionsDiffer(work, settings)).toBe(true)
    const applied = withAssignmentConventions(work, settings)
    expect(applied).toEqual({ foreignKeyFormat: 'entity_key', mldNotation: 'pk-fk', tableNames: { e: 'lieux' } })
    expect(conventionsDiffer({ ...applied, revision: 2 }, settings)).toBe(false)
  })
})
