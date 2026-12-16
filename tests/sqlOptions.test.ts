import { describe, expect, it } from 'vitest'
import type { Mcd } from '../src/model/mcd'
import { mcdToMld, relationalLine } from '../src/model/mld'
import { buildMpd, mpdToSql } from '../src/model/mpd'
import type { MpdSettings } from '../src/model/mpd'
import { physicalSchemaIssues } from '../src/model/physicalSchema'
import { buildCodeSchema } from '../src/model/codeSchema'
import { laravelMigrationFile } from '../src/model/laravelMigration'
import { symfonyEntityFile } from '../src/model/symfonyEntity'
import { mcdReducer } from '../src/model/mcdReducer'
import { createModelDoc } from '../src/model/modelDoc'
import { parseModelFile, serializeModel } from '../src/lib/persistence'

/** Une commande appartient à un client : la clé est dans « order ». */
const shop: Mcd = {
  properties: [
    { id: 'c-id', name: 'id', type: 'entier' }, { id: 'c-name', name: 'name', type: 'texte' },
    { id: 'o-id', name: 'num', type: 'entier' },
  ],
  entities: [
    { id: 'customer', name: 'customer', attributes: [{ propertyId: 'c-id', isIdentifier: true }, { propertyId: 'c-name', isIdentifier: false }] },
    { id: 'order', name: 'order', attributes: [{ propertyId: 'o-id', isIdentifier: true }] },
  ],
  associations: [{ id: 'places', name: 'places', attributes: [], legs: [
    { id: 'leg-customer', entityId: 'customer', cardinality: { min: 0, max: 'n' } },
    { id: 'leg-order', entityId: 'order', cardinality: { min: 1, max: 1 } },
  ] }],
}
const tables = mcdToMld(shop)
const settings = (extra: Partial<MpdSettings> = {}): MpdSettings => ({ dialect: 'mysql', overrides: {}, ...extra })
const sql = (extra: Partial<MpdSettings> = {}, dialect = extra.dialect ?? 'mysql') =>
  mpdToSql(buildMpd(tables, settings(extra)), dialect, { includeDrops: false, ...(extra.sqlStyle ? { style: extra.sqlStyle } : {}) })

describe('actions des clés étrangères', () => {
  const cascade = { foreignKeyActions: { 'leg-order': { onDelete: 'cascade' as const, onUpdate: 'restrict' as const } } }

  it('écrit ON DELETE et ON UPDATE, et rien par défaut', () => {
    expect(sql()).not.toContain('ON DELETE')
    expect(sql(cascade)).toContain('REFERENCES `customer` (`id`) ON DELETE CASCADE ON UPDATE RESTRICT;')
    expect(sql({ ...cascade, dialect: 'sqlite' })).toContain('ON DELETE CASCADE ON UPDATE RESTRICT')
  })

  it('refuse SET NULL sur une clé obligatoire', () => {
    const issues = physicalSchemaIssues(buildMpd(tables, settings({ foreignKeyActions: { 'leg-order': { onDelete: 'set-null' } } })), 'mysql')
    expect(issues.some((issue) => issue.includes('SET NULL'))).toBe(true)
  })

  it('passe dans Laravel et dans Doctrine', () => {
    const schema = buildCodeSchema(shop, tables, settings(cascade))
    const order = schema.tables.find((table) => table.id === 'order')!
    expect(laravelMigrationFile(order, schema, 1, false).content).toContain("->onDelete('cascade')->onUpdate('restrict')")
    expect(symfonyEntityFile(order, schema).content).toContain("onDelete: 'CASCADE'")
  })

  it('se règle par le reducer, s’enregistre et se partage', () => {
    let state = mcdReducer({ mcd: shop, layout: {}, mpd: settings() }, { type: 'SET_FOREIGN_KEY_ACTION', group: 'leg-order', side: 'onDelete', action: 'cascade' })
    state = mcdReducer(state, { type: 'SET_SQL_STYLE', style: { keywords: 'lower' } })
    expect(state.mpd?.foreignKeyActions).toEqual({ 'leg-order': { onDelete: 'cascade' } })
    const parsed = parseModelFile(serializeModel(state, state.mpd!))
    expect(parsed.ok && parsed.mpdSettings).toEqual(state.mpd)
    const doc = createModelDoc({ mcd: shop, layout: {}, mpd: settings() })
    doc.apply({ type: 'SET_FOREIGN_KEY_ACTION', group: 'leg-order', side: 'onUpdate', action: 'set-null' })
    expect(doc.snapshot().mpd?.foreignKeyActions).toEqual({ 'leg-order': { onUpdate: 'set-null' } })
    const cleared = mcdReducer(state, { type: 'SET_FOREIGN_KEY_ACTION', group: 'leg-order', side: 'onDelete', action: null })
    expect(cleared.mpd?.foreignKeyActions).toBeUndefined()
  })
})

describe('écriture du script', () => {
  it('ne met des guillemets que sur un mot réservé', () => {
    const script = sql({ sqlStyle: { quoting: 'needed' } })
    expect(script).toContain('CREATE TABLE customer (')
    expect(script).toContain('CREATE TABLE `order` (')
  })

  it('écrit les mots-clés en minuscules', () => {
    const script = sql({ sqlStyle: { keywords: 'lower' } })
    expect(script).toContain('create table `customer`')
    expect(script).toContain('not null')
    expect(script).not.toContain('CREATE TABLE')
  })

  it('nomme les contraintes à la manière de Laravel', () => {
    expect(sql()).toContain('`fk_order_customer`')
    expect(sql({ sqlStyle: { constraintNames: 'laravel' } })).toContain('`order_id_foreign`')
  })
})

describe('notation du MLD', () => {
  it('écrit PK et FK en toutes lettres', () => {
    const order = tables.find((table) => table.id === 'order')!
    expect(relationalLine(order)).toBe('order (num, #id)')
    expect(relationalLine(order, 'pk-fk')).toBe('order (num PK, id FK → customer)')
  })
})
