import { describe, expect, it } from 'vitest'
import { parseModelFile, serializeModel } from '../lib/persistence'
import { buildCodeSchema } from './codeSchema'
import type { Association, FunctionalConstraint, Mcd } from './mcd'
import { mcdReducer } from './mcdReducer'
import type { McdEditorState } from './mcdReducer'
import { mcdToMld } from './mld'
import type { MldTable } from './mld'
import { buildMpd, DEFAULT_MPD_SETTINGS, mpdToSql } from './mpd'
import { symfonyFiles } from './symfony'
import { livraisonCif, livraisonTernaire } from './testFixtures'
import { validate, validationErrors, validationWarnings } from './validate'

const livrer = (tables: MldTable[]) => tables.find((table) => table.name === 'livrer')!
const keyOf = (table: MldTable) => table.columns.filter((c) => c.isPrimaryKey).map((c) => c.name)

/** livrer avec d'autres CIF que celle de la fixture. */
function withCifs(cifs: FunctionalConstraint[], legs?: Association['legs']): Mcd {
  const association = livraisonTernaire.associations[0]!
  return { ...livraisonTernaire, associations: [{ ...association, legs: legs ?? association.legs, cifs }] }
}

const FOURNISSEUR = 'leg-livrer-fournisseur'
const PRODUIT = 'leg-livrer-produit'
const MAGASIN = 'leg-livrer-magasin'

describe('CIF, passage au MLD', () => {
  it('retire la cible de la clé : elle reste une clé étrangère NOT NULL', () => {
    const table = livrer(mcdToMld(livraisonCif))
    expect(keyOf(table)).toEqual(['referenceProduit', 'numeroMagasin'])
    expect(table.columns.find((c) => c.name === 'numeroFournisseur')).toMatchObject({
      isPrimaryKey: false,
      nullable: false,
      references: { tableName: 'Fournisseur', columnName: 'numeroFournisseur' },
    })
  })

  it('sans CIF, la jonction garde la clé de toutes les entités', () => {
    expect(keyOf(livrer(mcdToMld(livraisonTernaire)))).toEqual(['numeroFournisseur', 'referenceProduit', 'numeroMagasin'])
  })

  it('accepte une source partielle', () => {
    const table = livrer(mcdToMld(withCifs([{ id: 'c', sourceLegIds: [PRODUIT], targetLegId: FOURNISSEUR }])))
    expect(keyOf(table)).toEqual(['referenceProduit', 'numeroMagasin'])
  })

  it('applique les CIF dans l’ordre, la seconde reste sans effet si une source a quitté la clé', () => {
    const mcd = withCifs([
      { id: 'c1', sourceLegIds: [PRODUIT, MAGASIN], targetLegId: FOURNISSEUR },
      { id: 'c2', sourceLegIds: [FOURNISSEUR, PRODUIT], targetLegId: MAGASIN },
    ])
    expect(keyOf(livrer(mcdToMld(mcd)))).toEqual(['referenceProduit', 'numeroMagasin'])
    expect(validationWarnings(validate(mcd)).map((p) => p.message).join(' ')).toContain('reste sans effet sur la clé')
  })

  it('distingue deux pattes réflexives par leur rôle', () => {
    const association = livraisonTernaire.associations[0]!
    const legs = [
      { id: 'leg-a', entityId: 'ent-magasin', cardinality: { min: 0, max: 'n' }, role: 'depart' },
      { id: 'leg-b', entityId: 'ent-magasin', cardinality: { min: 0, max: 'n' }, role: 'arrivee' },
      association.legs[1]!,
    ] satisfies Association['legs']
    const table = livrer(mcdToMld(withCifs([{ id: 'c', sourceLegIds: ['leg-a', PRODUIT], targetLegId: 'leg-b' }], legs)))
    expect(keyOf(table)).toEqual(['depart_numeroMagasin', 'referenceProduit'])
    expect(table.columns.find((c) => c.name === 'arrivee_numeroMagasin')?.isPrimaryKey).toBe(false)
  })

  it('écrit la clé réduite dans le SQL des deux dialectes', () => {
    for (const dialect of ['mysql', 'postgresql'] as const) {
      const sql = mpdToSql(buildMpd(mcdToMld(livraisonCif), { ...DEFAULT_MPD_SETTINGS, dialect }), dialect, { includeDrops: false })
      const quote = dialect === 'mysql' ? '`' : '"'
      expect(sql).toContain(`PRIMARY KEY (${quote}referenceProduit${quote}, ${quote}numeroMagasin${quote})`)
      expect(sql).toMatch(/FOREIGN KEY \(.numeroFournisseur.\)/)
    }
  })

  it('Symfony ne met pas la relation vers la cible dans l’identité', () => {
    const files = symfonyFiles(buildCodeSchema(livraisonCif, mcdToMld(livraisonCif), DEFAULT_MPD_SETTINGS), 'mysql')
    const entity = files.find((file) => file.path === 'src/Entity/Livrer.php')!.content
    expect(entity.split('#[ORM\\Id]').length - 1).toBe(2)
    const fournisseur = entity.slice(entity.indexOf('targetEntity: Fournisseur::class') - 80, entity.indexOf('targetEntity: Fournisseur::class'))
    expect(fournisseur).not.toContain('#[ORM\\Id]')
  })

  it('suit les pattes dupliquées par la poussée vers les filles', () => {
    const mcd: Mcd = {
      ...livraisonCif,
      entities: [...livraisonCif.entities, { id: 'ent-grossiste', name: 'Grossiste', attributes: [] }, { id: 'ent-artisan', name: 'Artisan', attributes: [] }],
      specializations: [{ id: 'spec', parentId: 'ent-fournisseur', childIds: ['ent-grossiste', 'ent-artisan'], coverage: 'totale', disjunction: 'exclusive' }],
    }
    const tables = mcdToMld(mcd, 'push-down')
    for (const name of ['livrer_Grossiste', 'livrer_Artisan']) {
      expect(keyOf(tables.find((table) => table.name === name)!)).toEqual(['referenceProduit', 'numeroMagasin'])
    }
  })
})

describe('CIF, validation', () => {
  const messages = (mcd: Mcd) => validate(mcd).map((p) => `${p.severity}: ${p.message}`).join('\n')

  it('accepte la CIF de la fixture', () => {
    expect(validationErrors(validate(livraisonCif))).toEqual([])
  })

  it('refuse une CIF sur une association binaire', () => {
    const association = livraisonTernaire.associations[0]!
    const mcd = withCifs([{ id: 'c', sourceLegIds: [PRODUIT], targetLegId: FOURNISSEUR }], association.legs.slice(0, 2))
    expect(messages(mcd)).toContain('error: L\'association livrer porte une CIF, mais une CIF demande au moins trois pattes')
  })

  it('refuse une CIF incomplète ou en double', () => {
    expect(messages(withCifs([{ id: 'c', sourceLegIds: [], targetLegId: FOURNISSEUR }]))).toContain('est incomplète')
    expect(messages(withCifs([{ id: 'c', sourceLegIds: [FOURNISSEUR], targetLegId: FOURNISSEUR }]))).toContain('est incomplète')
    expect(messages(withCifs([{ id: 'c', sourceLegIds: ['leg-inconnue'], targetLegId: FOURNISSEUR }]))).toContain('est incomplète')
    const twice = withCifs([
      { id: 'c1', sourceLegIds: [PRODUIT, MAGASIN], targetLegId: FOURNISSEUR },
      { id: 'c2', sourceLegIds: [MAGASIN, PRODUIT], targetLegId: FOURNISSEUR },
    ])
    expect(messages(twice)).toContain('error: L\'association livrer porte deux fois la même CIF (Magasin, Produit → Fournisseur).')
  })

  it('signale une source à cardinalité maximale 1', () => {
    const association = livraisonTernaire.associations[0]!
    const legs = association.legs.map((leg) => (leg.id === PRODUIT ? { ...leg, cardinality: { min: 1, max: 1 } as const } : leg))
    expect(messages(withCifs([{ id: 'c', sourceLegIds: [PRODUIT, MAGASIN], targetLegId: FOURNISSEUR }], legs))).toContain(
      'warning: Dans la CIF Produit, Magasin → Fournisseur de l\'association livrer, Produit a une cardinalité maximale 1',
    )
  })
})

describe('CIF, édition et fichier', () => {
  const state: McdEditorState = { mcd: livraisonCif, layout: {} }
  const cifsOf = (s: McdEditorState) => s.mcd.associations[0]!.cifs

  it('pose, modifie et retire une CIF', () => {
    const empty: McdEditorState = { mcd: livraisonTernaire, layout: {} }
    const added = mcdReducer(empty, { type: 'ADD_CIF', associationId: 'asso-livrer', id: 'c', targetLegId: FOURNISSEUR, sourceLegIds: [PRODUIT, MAGASIN] })
    expect(cifsOf(added)).toEqual([{ id: 'c', targetLegId: FOURNISSEUR, sourceLegIds: [PRODUIT, MAGASIN] }])
    const changed = mcdReducer(added, { type: 'SET_CIF', associationId: 'asso-livrer', id: 'c', targetLegId: MAGASIN, sourceLegIds: [PRODUIT, MAGASIN] })
    expect(cifsOf(changed)).toEqual([{ id: 'c', targetLegId: MAGASIN, sourceLegIds: [PRODUIT] }])
    const removed = mcdReducer(changed, { type: 'DELETE_CIF', associationId: 'asso-livrer', id: 'c' })
    expect(removed.mcd.associations[0]).not.toHaveProperty('cifs')
  })

  it('suit la suppression d’une patte ou d’une entité', () => {
    const withoutSource = mcdReducer(state, { type: 'DELETE_LEG', id: PRODUIT })
    expect(cifsOf(withoutSource)).toEqual([{ id: 'cif-livrer', sourceLegIds: [MAGASIN], targetLegId: FOURNISSEUR }])
    const withoutTarget = mcdReducer(state, { type: 'DELETE_ENTITY', id: 'ent-fournisseur' })
    expect(withoutTarget.mcd.associations[0]).not.toHaveProperty('cifs')
  })

  it('écrit le fichier en version 3 et le relit à l’identique', () => {
    const text = serializeModel(state, DEFAULT_MPD_SETTINGS)
    expect(JSON.parse(text).version).toBe(3)
    expect(parseModelFile(text)).toMatchObject({ ok: true, state: { mcd: livraisonCif } })
    expect(JSON.parse(serializeModel({ mcd: livraisonTernaire, layout: {} }, DEFAULT_MPD_SETTINGS)).version).toBe(2)
  })

  it('ignore les CIF d’un fichier en version 2 et refuse une CIF mal formée', () => {
    const file = JSON.parse(serializeModel(state, DEFAULT_MPD_SETTINGS))
    const v2 = parseModelFile(JSON.stringify({ ...file, version: 2 }))
    expect(v2.ok && v2.state.mcd.associations[0]).not.toHaveProperty('cifs')
    file.mcd.associations[0].cifs = [{ id: 'c', targetLegId: 3, sourceLegIds: [] }]
    expect(parseModelFile(JSON.stringify(file)).ok).toBe(false)
  })
})
