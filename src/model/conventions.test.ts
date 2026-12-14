import { describe, expect, it } from 'vitest'
import type { Mcd, ModelConventions } from './mcd'
import { validate, validationErrors, validationWarnings } from './validate'
import { mcdToMld } from './mld'
import type { MldTable } from './mld'
import { conventionStyle, flexibleConventions } from './conventions'
import { pluralizeName } from './names'
import { mcdReducer } from './mcdReducer'
import type { McdEditorState } from './mcdReducer'
import { reviewSuggestions } from './dictionaryReview'
import { createModelDoc } from './modelDoc'
import { buildCodeSchema } from './codeSchema'
import { DEFAULT_MPD_SETTINGS } from './mpd'
import { parseModelFile, serializeModel } from '../lib/persistence'

/**
 * Le modèle d'un prof qui vient d'UML : `id` et `createdAt` dans chaque
 * entité. Un client passe des commandes, une commande contient des
 * produits.
 */
function shop(conventions?: ModelConventions): Mcd {
  const property = (id: string, name: string, type: 'entier' | 'texte' | 'datetime') => ({ id, name, type })
  return {
    properties: [
      property('c-id', 'id', 'entier'), property('c-name', 'name', 'texte'), property('c-created', 'createdAt', 'datetime'),
      property('o-id', 'id', 'entier'), property('o-created', 'createdAt', 'datetime'),
      property('p-id', 'id', 'entier'), property('p-name', 'name', 'texte'),
      property('quantity', 'quantity', 'entier'),
    ],
    entities: [
      { id: 'customer', name: 'Customer', attributes: [{ propertyId: 'c-id', isIdentifier: true }, { propertyId: 'c-name', isIdentifier: false }, { propertyId: 'c-created', isIdentifier: false }] },
      { id: 'order', name: 'Order', attributes: [{ propertyId: 'o-id', isIdentifier: true }, { propertyId: 'o-created', isIdentifier: false }] },
      { id: 'product', name: 'Category', attributes: [{ propertyId: 'p-id', isIdentifier: true }, { propertyId: 'p-name', isIdentifier: false }] },
    ],
    associations: [
      {
        id: 'places', name: 'places', attributes: [],
        legs: [
          { id: 'places-customer', entityId: 'customer', cardinality: { min: 0, max: 'n' } },
          { id: 'places-order', entityId: 'order', cardinality: { min: 1, max: 1 } },
        ],
      },
      {
        id: 'contains', name: 'contains', attributes: [{ propertyId: 'quantity', isIdentifier: false }],
        legs: [
          { id: 'contains-order', entityId: 'order', cardinality: { min: 1, max: 'n' } },
          { id: 'contains-product', entityId: 'product', cardinality: { min: 0, max: 'n' } },
        ],
      },
    ],
    ...(conventions ? { conventions } : {}),
  }
}

const flexible = flexibleConventions('en')

function table(tables: MldTable[], id: string): MldTable {
  const found = tables.find((candidate) => candidate.id === id)
  if (!found) throw new Error(`Table ${id} absente`)
  return found
}

describe('noms d’attributs partagés', () => {
  it('reste une erreur en Merise classique, avec le chemin vers la convention', () => {
    const errors = validationErrors(validate(shop()))
    expect(errors.some((problem) => problem.message.includes('« id »') && problem.message.includes('conventions du modèle'))).toBe(true)
  })

  it('accepte id et createdAt dans plusieurs entités quand la règle est active', () => {
    expect(validationErrors(validate(shop({ sharedAttributeNames: true })))).toEqual([])
  })

  it('ne signale plus la collision attendue après migration de clé', () => {
    const warnings = validationWarnings(validate(shop({ sharedAttributeNames: true })))
    expect(warnings.some((problem) => problem.message.includes('collision'))).toBe(false)
  })

  it('refuse deux attributs du même nom dans un même porteur', () => {
    const mcd = shop({ sharedAttributeNames: true })
    mcd.entities[0]!.attributes.push({ propertyId: 'o-created', isIdentifier: false })
    mcd.entities[1]!.attributes = mcd.entities[1]!.attributes.filter((ref) => ref.propertyId !== 'o-created')
    expect(validationErrors(validate(mcd)).map((problem) => problem.message)).toContain('Customer porte deux attributs nommés « createdAt ».')
  })

  it('garde la règle de placement : une propriété dans un seul porteur', () => {
    const mcd = shop({ sharedAttributeNames: true })
    mcd.entities[1]!.attributes.push({ propertyId: 'c-name', isIdentifier: false })
    expect(validationErrors(validate(mcd)).some((problem) => problem.message.includes('placée plusieurs fois'))).toBe(true)
  })

  it('préfixe les clés étrangères homonymes par leur entité', () => {
    const tables = mcdToMld(shop({ sharedAttributeNames: true }))
    expect(table(tables, 'order').columns.map((column) => column.name)).toEqual(['id', 'createdAt', 'Customer_id'])
    expect(table(tables, 'contains').columns.map((column) => column.name)).toEqual(['Order_id', 'Category_id', 'quantity'])
  })

  it('ne propose plus d’épurer les homonymes voulus', () => {
    const shared = reviewSuggestions(shop({ sharedAttributeNames: true }))
    expect(shared.get('c-id')).toBeUndefined()
    expect(reviewSuggestions(shop()).get('c-id')?.length ?? 0).toBeGreaterThan(0)
  })
})

describe('noms de table', () => {
  it('met les tables d’entité au pluriel, sans toucher aux associations', () => {
    const tables = mcdToMld(shop({ sharedAttributeNames: true, pluralTables: 'en' }))
    expect(tables.map((candidate) => candidate.name).sort()).toEqual(['Categories', 'Customers', 'Orders', 'contains'])
    expect(table(tables, 'order').columns.find((column) => column.name === 'Customer_id')?.references?.tableName).toBe('Customers')
  })

  it('fait passer le nom choisi avant le pluriel, et le suit dans les clés étrangères', () => {
    const tables = mcdToMld(shop({ ...flexible, tableNames: { customer: 'clients', contains: 'order_items' } }))
    expect(table(tables, 'customer').name).toBe('clients')
    expect(table(tables, 'contains').name).toBe('order_items')
    expect(table(tables, 'order').columns.find((column) => column.references)?.references?.tableName).toBe('clients')
  })

  it('ignore les noms choisis quand la règle est éteinte', () => {
    const tables = mcdToMld(shop({ sharedAttributeNames: true, tableNames: { customer: 'clients' } }))
    expect(table(tables, 'customer').name).toBe('Customer')
  })

  it('refuse deux tables au même nom', () => {
    const errors = validationErrors(validate(shop({ ...flexible, tableNames: { order: 'Customers' } })))
    expect(errors.map((problem) => problem.message)).toContain('Customer et Order donneraient deux tables nommées « Customers ». Choisissez un autre nom de table.')
  })

  it('garde une classe au singulier dans la vue Code', () => {
    const mcd = shop({ ...flexible, tableNames: { contains: 'OrderItems' } })
    const schema = buildCodeSchema(mcd, mcdToMld(mcd), DEFAULT_MPD_SETTINGS)
    const customer = schema.tables.find((candidate) => candidate.id === 'customer')
    expect(customer?.className).toBe('Customer')
    expect(customer?.tableName).toBe('customers')
    expect(schema.tables.find((candidate) => candidate.id === 'contains')?.tableName).toBe('order_items')
  })

  it('laisse un modèle classique exactement comme avant', () => {
    const tables = mcdToMld(shop())
    expect(tables.map((candidate) => candidate.name).sort()).toEqual(['Category', 'Customer', 'Order', 'contains'])
  })
})

describe('pluriel des noms', () => {
  it.each([
    ['Customer', 'en', 'Customers'],
    ['Category', 'en', 'Categories'],
    ['Address', 'en', 'Addresses'],
    ['Status', 'en', 'Statuses'],
    ['Box', 'en', 'Boxes'],
    ['Person', 'en', 'People'],
    ['Day', 'en', 'Days'],
    ['Customers', 'en', 'Customers'],
    ['OrderLine', 'en', 'OrderLines'],
    ['order_line', 'en', 'order_lines'],
    ['Client', 'fr', 'Clients'],
    ['Société', 'fr', 'Sociétés'],
    ['Animal', 'fr', 'Animaux'],
    ['Bateau', 'fr', 'Bateaux'],
    ['Prix', 'fr', 'Prix'],
    ['LigneCommande', 'fr', 'LigneCommandes'],
  ] as const)('%s (%s) devient %s', (name, language, expected) => {
    expect(pluralizeName(name, language)).toBe(expected)
  })
})

describe('style et enregistrement', () => {
  it('déduit le style des règles', () => {
    expect(conventionStyle({})).toBe('classic')
    expect(conventionStyle(flexible)).toBe('flexible')
    expect(conventionStyle({ sharedAttributeNames: true })).toBe('custom')
  })

  it('passe par le reducer et disparaît quand tout est éteint', () => {
    const state: McdEditorState = { mcd: shop(), layout: {} }
    const on = mcdReducer(state, { type: 'SET_CONVENTIONS', conventions: flexible })
    expect(on.mcd.conventions).toEqual(flexible)
    const named = mcdReducer(on, { type: 'SET_TABLE_NAME', ownerId: 'customer', name: 'clients' })
    expect(named.mcd.conventions?.tableNames).toEqual({ customer: 'clients' })
    const cleared = mcdReducer(mcdReducer(named, { type: 'SET_TABLE_NAME', ownerId: 'customer', name: '' }), { type: 'SET_CONVENTIONS', conventions: {} })
    expect('conventions' in cleared.mcd).toBe(false)
  })

  it('fait l’aller-retour dans un fichier, et un ancien fichier reste classique', () => {
    const mcd = shop({ ...flexible, tableNames: { customer: 'clients' } })
    const parsed = parseModelFile(serializeModel({ mcd, layout: {} }, DEFAULT_MPD_SETTINGS, 'Boutique'))
    expect(parsed.ok && parsed.state.mcd.conventions).toEqual(mcd.conventions)
    const old = parseModelFile(serializeModel({ mcd: shop(), layout: {} }, DEFAULT_MPD_SETTINGS))
    expect(old.ok && 'conventions' in old.state.mcd).toBe(false)
  })

  it('ignore une valeur inconnue sans refuser le fichier', () => {
    const text = serializeModel({ mcd: shop(), layout: {} }, DEFAULT_MPD_SETTINGS).replace('"mcd": {', '"mcd": {\n"conventions": { "pluralTables": "de", "sharedAttributeNames": true },')
    const parsed = parseModelFile(text)
    expect(parsed.ok && parsed.state.mcd.conventions).toEqual({ sharedAttributeNames: true })
  })

  it('se partage en co-édition', () => {
    const doc = createModelDoc({ mcd: shop(), layout: {} })
    doc.apply({ type: 'SET_CONVENTIONS', conventions: flexible })
    doc.apply({ type: 'SET_TABLE_NAME', ownerId: 'customer', name: 'clients' })
    expect(doc.snapshot().mcd.conventions).toEqual({ ...flexible, tableNames: { customer: 'clients' } })
    doc.undo()
    expect(doc.snapshot().mcd.conventions).toEqual(flexible)
  })
})
