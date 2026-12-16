import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import type { Mcd, ModelConventions } from './mcd'
import { validate, validationErrors, validationWarnings } from './validate'
import { mcdToMld } from './mld'
import type { MldTable } from './mld'
import { conventionStyle, flexibleConventions } from './conventions'
import { pluralizeName, singularizeName } from './names'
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
    expect(parsed.ok && parsed.state.mcd.conventions).toEqual({ sharedAttributeNames: true, revision: 2 })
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

/**
 * Le fichier de Loris, tel qu'il l'a envoyé : style Souple d'avant la
 * révision 2, entités Person et Places, tables nommées à la main.
 */
const LORIS = `{
  "format": "meriz-mcd", "version": 2, "name": "New document",
  "mcd": {
    "properties": [
      { "id": "p-id", "name": "id", "type": "entier" },
      { "id": "p-first", "name": "first_name", "type": "texte" },
      { "id": "p-last", "name": "last_name", "type": "texte" },
      { "id": "l-id", "name": "id", "type": "entier" },
      { "id": "l-name", "name": "name", "type": "texte" }
    ],
    "entities": [
      { "id": "person", "name": "Person", "attributes": [
        { "propertyId": "p-id", "isIdentifier": true }, { "propertyId": "p-first", "isIdentifier": false }, { "propertyId": "p-last", "isIdentifier": false } ] },
      { "id": "places", "name": "Places", "attributes": [
        { "propertyId": "l-id", "isIdentifier": true }, { "propertyId": "l-name", "isIdentifier": false } ] }
    ],
    "associations": [
      { "id": "birth", "name": "Birth Place", "attributes": [], "legs": [
        { "id": "birth-person", "entityId": "person", "cardinality": { "min": 1, "max": 1 } },
        { "id": "birth-places", "entityId": "places", "cardinality": { "min": 0, "max": "n" } } ] }
    ],
    "conventions": {
      "sharedAttributeNames": true, "customTableNames": true, "pluralTables": "en",
      "tableNames": { "person": "people", "places": "places" }
    }
  },
  "layout": {},
  "mpd": { "dialect": "mysql", "overrides": {} }
}`

function lorisMcd(): Mcd {
  const parsed = parseModelFile(LORIS)
  if (!parsed.ok) throw new Error('Fichier de Loris illisible')
  return parsed.state.mcd
}

function columns(tables: MldTable[], id: string): string[] {
  return table(tables, id).columns.map((column) => column.name)
}

describe('clés étrangères (révision 2)', () => {
  it('donne place_id au fichier de Loris sans qu’il touche à rien', () => {
    const mcd = lorisMcd()
    expect(conventionStyle(mcd.conventions ?? {})).toBe('flexible')
    const tables = mcdToMld(mcd)
    expect(columns(tables, 'person')).toEqual(['id', 'first_name', 'last_name', 'place_id'])
    const key = table(tables, 'person').columns.find((column) => column.name === 'place_id')
    expect(key?.references).toMatchObject({ tableName: 'places', columnName: 'id' })
    expect(table(tables, 'person').name).toBe('people')
  })

  it.each([
    ['entity_key', 'place_id'],
    ['key_entity', 'id_place'],
    ['camel', 'placeId'],
    ['pascal', 'PlaceId'],
  ] as const)('format %s : %s', (format, expected) => {
    const mcd = lorisMcd()
    mcd.conventions = { ...mcd.conventions, foreignKeyFormat: format }
    expect(columns(mcdToMld(mcd), 'person')).toContain(expected)
  })

  it('garde le nom de l’entité sans la règle du singulier', () => {
    const mcd = lorisMcd()
    delete mcd.conventions!.singularKeys
    expect(columns(mcdToMld(mcd), 'person')).toContain('places_id')
  })

  it('préfère le nom choisi dans les clés, puis le rôle de la patte', () => {
    const mcd = lorisMcd()
    mcd.conventions = { ...mcd.conventions, keyNames: { places: 'location' } }
    expect(columns(mcdToMld(mcd), 'person')).toContain('location_id')
    mcd.associations[0]!.legs[1]!.role = 'Birth Place'
    expect(columns(mcdToMld(mcd), 'person')).toContain('birth_place_id')
  })

  it('nomme les clés d’une table de jonction et d’un identifiant qui n’est pas id', () => {
    const mcd = shop(flexible)
    const tables = mcdToMld(mcd)
    expect(columns(tables, 'contains')).toEqual(['order_id', 'category_id', 'quantity'])
    expect(columns(tables, 'order')).toEqual(['id', 'createdAt', 'customer_id'])
    mcd.properties.find((property) => property.id === 'c-id')!.name = 'numCustomer'
    expect(columns(mcdToMld(mcd), 'order')).toContain('customer_num_customer')
  })

  it('distingue les deux pattes d’un lien réflexif par leurs rôles', () => {
    const mcd = shop(flexible)
    mcd.associations.push({
      id: 'sponsors', name: 'sponsors', attributes: [],
      legs: [
        { id: 'sponsor', entityId: 'customer', role: 'sponsor', cardinality: { min: 0, max: 1 } },
        { id: 'sponsored', entityId: 'customer', role: 'godchild', cardinality: { min: 0, max: 'n' } },
      ],
    })
    expect(columns(mcdToMld(mcd), 'customer')).toContain('godchild_id')
  })

  it('suit la clé d’une entité faible, et une fille garde la clé de sa mère', () => {
    const mcd = shop(flexible)
    mcd.associations[0]!.legs[1]!.relative = true
    expect(columns(mcdToMld(mcd), 'order')).toContain('customer_id')
    const inherited: Mcd = { ...shop(flexible), specializations: [{ id: 's', parentId: 'customer', childIds: ['product'], disjunction: 'exclusive', coverage: 'partielle' }] }
    // Une fille n'a pas d'identifiant à elle : elle reçoit celui de sa mère.
    inherited.entities[2]!.attributes = inherited.entities[2]!.attributes.filter((ref) => ref.propertyId !== 'p-id')
    const child = table(mcdToMld(inherited), 'product')
    expect(child.columns.filter((column) => column.isPrimaryKey).map((column) => column.name)).toEqual(['id'])
  })

  it('laisse un document Merise classique exactement comme avant', () => {
    const tables = mcdToMld(shop({ sharedAttributeNames: true }))
    expect(columns(tables, 'order')).toEqual(['id', 'createdAt', 'Customer_id'])
  })
})

describe('singulier des clés', () => {
  it.each([
    ['Places', 'en', 'Place'], ['people', 'en', 'person'], ['children', 'en', 'child'],
    ['Categories', 'en', 'Category'], ['Addresses', 'en', 'Address'], ['Boxes', 'en', 'Box'],
    ['Statuses', 'en', 'Status'], ['Houses', 'en', 'House'], ['Courses', 'en', 'Course'],
    ['Status', 'en', 'Status'], ['Campus', 'en', 'Campus'], ['Analysis', 'en', 'Analysis'], ['Address', 'en', 'Address'],
    ['OrderLines', 'en', 'OrderLine'],
    ['Clients', 'fr', 'Client'], ['Chevaux', 'fr', 'Cheval'], ['Travaux', 'fr', 'Travail'],
    ['Bateaux', 'fr', 'Bateau'], ['Sociétés', 'fr', 'Société'], ['Jeux', 'fr', 'Jeu'],
    ['Cours', 'fr', 'Cours'], ['Prix', 'fr', 'Prix'], ['Pays', 'fr', 'Pays'], ['Client', 'fr', 'Client'],
  ] as const)('%s (%s) devient %s', (name, language, expected) => {
    expect(singularizeName(name, language)).toBe(expected)
  })
})

describe('noms de table et de colonne (révision 2)', () => {
  const base = { sharedAttributeNames: true, pluralTables: 'en', foreignKeyFormat: 'entity_key', singularKeys: true } as const

  it('écrit les tables en snake_case, en majuscules ou en PascalCase', () => {
    expect(table(mcdToMld(shop({ ...base, tableCase: 'snake' })), 'customer').name).toBe('customers')
    expect(table(mcdToMld(shop({ ...base, tableCase: 'upper' })), 'customer').name).toBe('CUSTOMERS')
    expect(table(mcdToMld(shop({ ...base, tableCase: 'pascal', customTableNames: true, tableNames: { order: 'my_orders' } })), 'order').name).toBe('my_orders')
  })

  it('préfixe les tables calculées, pas un nom choisi', () => {
    const tables = mcdToMld(shop({ ...base, tableCase: 'snake', tablePrefix: 'tbl_', customTableNames: true, tableNames: { order: 'orders' } }))
    expect(table(tables, 'customer').name).toBe('tbl_customers')
    expect(table(tables, 'order').name).toBe('orders')
    expect(table(tables, 'order').columns.find((column) => column.references)?.references?.tableName).toBe('tbl_customers')
  })

  it('nomme une table de jonction d’après ses tables ou ses entités', () => {
    expect(table(mcdToMld(shop({ ...base, tableCase: 'snake', junctionNames: 'tables' })), 'contains').name).toBe('orders_categories')
    expect(table(mcdToMld(shop({ ...base, junctionNames: 'entities-sorted' })), 'contains').name).toBe('category_order')
    // Une association qui ne devient pas une table garde son nom.
    expect(validationErrors(validate(shop({ ...base, junctionNames: 'tables' })))).toEqual([])
  })

  it('écrit les colonnes en snake_case ou en camelCase, et suit les références', () => {
    const snake = mcdToMld(shop({ ...base, columnCase: 'snake' }))
    expect(columns(snake, 'order')).toEqual(['id', 'created_at', 'customer_id'])
    const camel = mcdToMld(shop({ sharedAttributeNames: true, columnCase: 'camel' }))
    expect(columns(camel, 'order')).toEqual(['id', 'createdAt', 'customerId'])
    expect(table(camel, 'order').columns.find((column) => column.references)?.references?.columnName).toBe('id')
  })
})

describe('révision 2 : enregistrement et co-édition', () => {
  it('fait l’aller-retour dans un fichier', () => {
    const mcd = shop({ ...flexible, keyNames: { customer: 'client' }, tablePrefix: 't_', junctionNames: 'tables', columnCase: 'snake' })
    const parsed = parseModelFile(serializeModel({ mcd, layout: {} }, DEFAULT_MPD_SETTINGS, 'Boutique'))
    expect(parsed.ok && parsed.state.mcd.conventions).toEqual(mcd.conventions)
  })

  it('laisse un style personnalisé d’avant tel quel', () => {
    const text = serializeModel({ mcd: shop(), layout: {} }, DEFAULT_MPD_SETTINGS).replace('"mcd": {', '"mcd": {\n"conventions": { "sharedAttributeNames": true, "pluralTables": "en" },')
    const parsed = parseModelFile(text)
    expect(parsed.ok && parsed.state.mcd.conventions).toEqual({ sharedAttributeNames: true, pluralTables: 'en', revision: 2 })
  })

  it('garde un format éteint par le prof après la mise à niveau', () => {
    const mcd = lorisMcd()
    const off = { ...mcd.conventions }
    delete off.foreignKeyFormat
    const parsed = parseModelFile(serializeModel({ mcd: { ...mcd, conventions: off }, layout: {} }, DEFAULT_MPD_SETTINGS))
    expect(parsed.ok && parsed.state.mcd.conventions?.foreignKeyFormat).toBeUndefined()
  })

  it('se partage en co-édition, dans une racine qu’un pair d’avant ignore', () => {
    const doc = createModelDoc({ mcd: shop(), layout: {} })
    doc.apply({ type: 'SET_CONVENTIONS', conventions: flexible })
    doc.apply({ type: 'SET_KEY_NAME', entityId: 'customer', name: 'client' })
    expect(doc.snapshot().mcd.conventions).toEqual({ ...flexible, keyNames: { customer: 'client' } })
    // Un pair en 2.0.14 réécrit la racine `conventions` sans les nouvelles clés.
    const copy = new Y.Doc()
    Y.applyUpdate(copy, doc.sync.diffSince(new Uint8Array([0])))
    expect([...copy.getMap('conventions').keys()].sort()).toEqual(['customTableNames', 'pluralTables', 'sharedAttributeNames'])
    expect(copy.getMap('namingConventions').get('foreignKeyFormat')).toBe('entity_key')
    doc.undo()
    expect(doc.snapshot().mcd.conventions).toEqual(flexible)
  })
})
