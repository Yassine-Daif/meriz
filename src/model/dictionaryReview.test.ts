import { describe, expect, it } from 'vitest'
import { reviewSuggestions, suggestionCount, suggestionText } from './dictionaryReview'
import type { Mcd, Property } from './mcd'
import { mcdReducer } from './mcdReducer'
import { clientCommande, inscription } from './testFixtures'
import { validate } from './validate'

function mcdOf(properties: Property[], entities: Mcd['entities'] = []): Mcd {
  return { properties, entities, associations: [] }
}

const prop = (id: string, name: string, extra: Partial<Property> = {}): Property => ({ id, name, type: 'texte', ...extra })

function kinds(mcd: Mcd, id: string) {
  return (reviewSuggestions(mcd).get(id) ?? []).map((suggestion) => [suggestion.kind, suggestion.reason, suggestion.relatedId])
}

describe('aide à l’épuration : synonymes', () => {
  it('rapproche deux noms aux mêmes mots, malgré accents, casse et écriture', () => {
    const mcd = mcdOf([prop('a', 'prénom'), prop('b', 'Prenom'), prop('c', 'date_naissance'), prop('d', 'dateNaissance')])
    expect(kinds(mcd, 'a')).toEqual([['synonyme', 'same-words', 'b']])
    expect(kinds(mcd, 'b')).toEqual([['synonyme', 'same-words', 'a']])
    expect(kinds(mcd, 'c')).toEqual([['synonyme', 'same-words', 'd']])
  })

  it('reconnaît une abréviation, mot par mot', () => {
    const mcd = mcdOf([prop('a', 'date_cde'), prop('b', 'dateCommande')])
    expect(kinds(mcd, 'a')).toEqual([['synonyme', 'abbreviation', 'b']])
  })

  it('ne prend pas un mot complet pour une abréviation', () => {
    const mcd = mcdOf([prop('a', 'nom_client'), prop('b', 'nombre_client')])
    expect(kinds(mcd, 'a').filter(([kind]) => kind === 'synonyme')).toEqual([])
  })

  it('repère une lettre d’écart sur un nom assez long', () => {
    const mcd = mcdOf([prop('a', 'adresse'), prop('b', 'adrese'), prop('c', 'code'), prop('d', 'mode')])
    expect(kinds(mcd, 'b')).toContainEqual(['synonyme', 'near-spelling', 'a'])
    expect(kinds(mcd, 'c').filter(([kind]) => kind === 'synonyme')).toEqual([])
  })

  it('laisse distincts deux noms qui ne diffèrent que par un chiffre', () => {
    const mcd = mcdOf([prop('a', 'telephone1'), prop('b', 'telephone2')])
    expect(kinds(mcd, 'a')).toEqual([])
  })
})

describe('aide à l’épuration : polysèmes et redondances', () => {
  const entities: Mcd['entities'] = [
    { id: 'ent-client', name: 'Client', attributes: [{ propertyId: 'nom', isIdentifier: false }, { propertyId: 'naissance', isIdentifier: false }] },
    { id: 'ent-commande', name: 'Commande', attributes: [{ propertyId: 'nom-client', isIdentifier: false }, { propertyId: 'total', isIdentifier: false }] },
  ]
  const properties = [prop('nom', 'nom'), prop('naissance', 'dateNaissance', { type: 'date' }), prop('nom-client', 'nom_client'), prop('total', 'totalCommande'), prop('age', 'age', { type: 'entier' })]
  const mcd = mcdOf(properties, entities)

  it('signale un nom générique seul quand plusieurs entités existent', () => {
    expect(kinds(mcd, 'nom')).toContainEqual(['polyseme', 'generic', null])
    expect(kinds(mcdOf([prop('nom', 'nom')], [entities[0]!]), 'nom')).toEqual([])
  })

  it('signale une information portée par une autre entité', () => {
    expect(kinds(mcd, 'nom-client')).toContainEqual(['redondance', 'other-entity', 'nom'])
  })

  it('signale une donnée calculable', () => {
    expect(kinds(mcd, 'total')).toEqual([['redondance', 'computed', null]])
    expect(kinds(mcd, 'age')).toEqual([['redondance', 'computed', 'naissance']])
    expect(suggestionText(reviewSuggestions(mcd).get('age')![0]!)).toContain('dateNaissance')
  })

  it('se tait sur une propriété déjà relue', () => {
    const reviewed = mcdOf(properties.map((p) => (p.id === 'total' ? { ...p, status: 'propre' as const } : p)), entities)
    expect(kinds(reviewed, 'total')).toEqual([])
    const pending = mcdOf(properties.map((p) => (p.id === 'total' ? { ...p, status: 'a-verifier' as const } : p)), entities)
    expect(kinds(pending, 'total')).toEqual([['redondance', 'computed', null]])
  })

  it('ne trouve rien dans un dictionnaire net', () => {
    expect(suggestionCount(reviewSuggestions(inscription))).toBe(0)
  })
})

describe('le statut reste une aide', () => {
  it('ne change pas la validité du modèle', () => {
    const marked: Mcd = { ...clientCommande, properties: clientCommande.properties.map((p) => ({ ...p, status: 'redondance' as const })) }
    expect(validate(marked)).toEqual(validate(clientCommande))
  })

  it('se pose et se retire par UPDATE_PROPERTY', () => {
    const state = { mcd: clientCommande, layout: {} }
    const id = clientCommande.properties[0]!.id
    const marked = mcdReducer(state, { type: 'UPDATE_PROPERTY', propertyId: id, patch: { status: 'synonyme' } })
    expect(marked.mcd.properties[0]!.status).toBe('synonyme')
    const cleared = mcdReducer(marked, { type: 'UPDATE_PROPERTY', propertyId: id, patch: { status: undefined } })
    expect(cleared.mcd.properties[0]!.status).toBeUndefined()
  })
})
