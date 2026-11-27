import { describe, expect, it } from 'vitest'
import type { Mcd } from './mcd'
import { mcdToMld } from './mld'
import { mocodoToMcd } from './mocodo'
import { validate, validationErrors } from './validate'

const names = (mcd: Mcd) => ({
  entities: mcd.entities.map((e) => e.name),
  associations: mcd.associations.map((a) => a.name),
})
const property = (mcd: Mcd, id: string) => mcd.properties.find((p) => p.id === id)!
const entity = (mcd: Mcd, name: string) => mcd.entities.find((e) => e.name === name)!
const identifier = (mcd: Mcd, name: string) =>
  entity(mcd, name).attributes.filter((a) => a.isIdentifier).map((a) => property(mcd, a.propertyId).name)
const legs = (mcd: Mcd, name: string) =>
  mcd.associations.find((a) => a.name === name)!.legs.map((leg) => {
    const card = `${leg.cardinality.min}${leg.cardinality.max === 'n' ? 'N' : '1'}`
    return `${leg.relative ? '_' : ''}${card} ${mcd.entities.find((e) => e.id === leg.entityId)!.name}${leg.role ? ` [${leg.role}]` : ''}`
  })

const COMMANDES = `%%mocodo
CLIENT: Réf. client [VARCHAR(8)], Nom [VARCHAR(255)], Prénom, Adresse
PASSER, 0N CLIENT, 11 COMMANDE
COMMANDE: Num. commande [INT], Date [DATE], Montant [DECIMAL(12,3)]
INCLURE, 1N COMMANDE, 0N PRODUIT: Quantité [INT]
PRODUIT: Réf. produit, Libellé, Prix unitaire
`

const ENTREPRISE = `AYANT-DROIT: nom ayant-droit, lien
DIRIGER, 0N EMPLOYÉ, 01 PROJET
REQUÉRIR, 1N PROJET, 0N PIÈCE: qté requise [INT]
PIÈCE: réf. pièce, libellé pièce
COMPOSER, 0N [composée] PIÈCE, 0N [composante] PIÈCE: quantité [INT]

DF, _11 AYANT-DROIT, 0N EMPLOYÉ
EMPLOYÉ: matricule [INT], nom employé
PROJET: num. projet, nom projet
FOURNIR, 1N PROJET, 1N PIÈCE, 1N SOCIÉTÉ: qté fournie [INT]

DÉPARTEMENT: num. département, nom département
EMPLOYER, 11 EMPLOYÉ, 1N DÉPARTEMENT
TRAVAILLER, 0N EMPLOYÉ, 1N PROJET
SOCIÉTÉ: num. société, raison sociale
CONTRÔLER, 0N [filiale] SOCIÉTÉ, 01 [mère] SOCIÉTÉ
`

describe('import Mocodo', () => {
  it('lit les entités, les associations, les cardinalités et les types', () => {
    const { state, mpdSettings, report } = mocodoToMcd(COMMANDES)
    const mcd = state.mcd
    expect(names(mcd)).toEqual({ entities: ['CLIENT', 'COMMANDE', 'PRODUIT'], associations: ['PASSER', 'INCLURE'] })
    expect(identifier(mcd, 'CLIENT')).toEqual(['Réf. client'])
    expect(legs(mcd, 'PASSER')).toEqual(['0N CLIENT', '11 COMMANDE'])
    expect(legs(mcd, 'INCLURE')).toEqual(['1N COMMANDE', '0N PRODUIT'])
    const montant = mcd.properties.find((p) => p.name === 'Montant')!
    expect(montant.type).toBe('decimal')
    expect(mpdSettings.overrides[montant.id]).toBe('DECIMAL(12,3)')
    expect(mcd.properties.find((p) => p.name === 'Réf. client')).toMatchObject({ type: 'texte', size: 8 })
    expect(mcd.associations[1]!.attributes.map((a) => property(mcd, a.propertyId).name)).toEqual(['Quantité'])
    expect(report.toCheck.join(' ')).toContain('Attributs sans type, lus comme du texte : CLIENT.Prénom')
    expect(validationErrors(validate(mcd))).toEqual([])
  })

  it('lit un MCD complet : ternaire, DF relative, réflexif à rôles', () => {
    const { state, report } = mocodoToMcd(ENTREPRISE)
    const mcd = state.mcd
    expect(mcd.entities).toHaveLength(6)
    expect(mcd.associations).toHaveLength(8)
    expect(legs(mcd, 'DF')).toEqual(['_11 AYANT-DROIT', '0N EMPLOYÉ'])
    expect(legs(mcd, 'FOURNIR')).toHaveLength(3)
    expect(legs(mcd, 'CONTRÔLER')).toEqual(['0N SOCIÉTÉ [filiale]', '01 SOCIÉTÉ [mère]'])
    expect(report.reconstructed.relatives).toBe(1)
    expect(report.toCheck.join(' ')).toContain('Dépendances fonctionnelles (DF)')
    expect(validationErrors(validate(mcd))).toEqual([])
    // Identification relative : la clé d'AYANT-DROIT reprend le matricule.
    const ayantDroit = mcdToMld(mcd).find((table) => table.name === 'AYANT-DROIT')!
    expect(ayantDroit.columns.filter((c) => c.isPrimaryKey)).toHaveLength(2)
  })

  it('suit les rangées de Mocodo pour placer les boîtes', () => {
    const { state } = mocodoToMcd(ENTREPRISE)
    const at = (name: string) => state.layout[entity(state.mcd, name).id]!
    expect(at('AYANT-DROIT').y).toBe(at('PIÈCE').y)
    expect(at('EMPLOYÉ').y).toBeGreaterThan(at('PIÈCE').y)
    expect(at('PIÈCE').x).toBeGreaterThan(at('AYANT-DROIT').x)
  })

  it('lit un identifiant composé et le retrait de l’identifiant', () => {
    const mcd = mocodoToMcd('GRATTE-CIEL: latitude, _longitude, nom, année\nPERSONNE: _nom, prénom\n').state.mcd
    expect(identifier(mcd, 'GRATTE-CIEL')).toEqual(['latitude', 'longitude'])
    expect(identifier(mcd, 'PERSONNE')).toEqual([])
  })

  it('traduit l’héritage en spécialisation', () => {
    const text = `PERSONNE: num. personne, nom
/XT\\ PERSONNE <- ÉTUDIANT, ENSEIGNANT: statut
ÉTUDIANT: num. étudiant, filière
ENSEIGNANT: _grade
/T\\ ENSEIGNANT => VACATAIRE
VACATAIRE: taux
`
    const { state, report } = mocodoToMcd(text)
    const mcd = state.mcd
    const [first, second] = mcd.specializations!
    expect(first).toMatchObject({ parentId: entity(mcd, 'PERSONNE').id, coverage: 'totale', disjunction: 'exclusive' })
    expect(first!.childIds).toEqual([entity(mcd, 'ÉTUDIANT').id, entity(mcd, 'ENSEIGNANT').id])
    expect(second).toMatchObject({ coverage: 'partielle', disjunction: 'recouvrement' })
    expect(identifier(mcd, 'ÉTUDIANT')).toEqual([])
    const lines = report.toCheck.join(' ')
    expect(lines).toContain('Identifiants d\'entités filles retirés')
    expect(lines).toContain('Spécialisations à une seule fille')
    expect(lines).toContain('Attributs discriminants ignorés : PERSONNE (statut)')
    expect(validationErrors(validate(mcd))).toEqual([])
  })

  it('pose une CIF sur une ternaire', () => {
    const text = `${ENTREPRISE}\n(CIF) ..PROJET, ..PIÈCE, ->SOCIÉTÉ, --FOURNIR\n`
    const mcd = mocodoToMcd(text).state.mcd
    const fournir = mcd.associations.find((a) => a.name === 'FOURNIR')!
    const legOf = (name: string) => fournir.legs.find((leg) => leg.entityId === entity(mcd, name).id)!.id
    expect(fournir.cifs).toEqual([{ id: expect.any(String), targetLegId: legOf('SOCIÉTÉ'), sourceLegIds: [legOf('PROJET'), legOf('PIÈCE')] }])
    expect(validationErrors(validate(mcd))).toEqual([])
    const table = mcdToMld(mcd).find((t) => t.name === 'FOURNIR')!
    expect(table.columns.filter((c) => c.isPrimaryKey)).toHaveLength(2)
  })

  it('signale ce qu’il ne traduit pas', () => {
    const text = `A: id a
R, XX A, 1N< B, /0N C
(CIF) ->A
(X) R, S
du texte sans forme
`
    const { state, report } = mocodoToMcd(text)
    expect(state.mcd.entities.map((e) => e.name)).toEqual(['A', 'B', 'C'])
    expect(identifier(state.mcd, 'B')).toEqual(['id. b'])
    const lines = report.toCheck.join('\n')
    expect(lines).toContain('Entités citées sans être définies, créées avec un identifiant à revoir : B, C.')
    expect(lines).toContain('Cardinalités que Meriz ne connaît pas, mises à (0,n) : R (XX A).')
    expect(lines).toContain('Flèches de pattes ignorées : R (B).')
    expect(lines).toContain('Agrégats ignorés')
    expect(lines).toContain('CIF illisibles, ignorées : (CIF) ->A.')
    expect(lines).toContain('Contraintes sans équivalent dans Meriz, ignorées : (X) R, S.')
    expect(lines).toContain('Lignes illisibles, passées : « du texte sans forme ».')
  })

  it('ignore commentaires et ressorts, invente les rôles manquants', () => {
    const { state, report } = mocodoToMcd('% un commentaire\n:\nSALARIÉ: matricule\n::\nENCADRER, 0N SALARIÉ, 01 SALARIÉ\n')
    expect(legs(state.mcd, 'ENCADRER')).toEqual(['0N SALARIÉ [salarié1]', '01 SALARIÉ [salarié2]'])
    expect(report.toCheck.join(' ')).toContain('Rôles inventés')
    expect(state.layout[state.mcd.entities[0]!.id]!.x).toBe(80 + 240)
  })

  it('ne lève jamais d’exception', () => {
    for (const text of ['', ':', '(', '/\\', '/XT\\ <-', ',,,', 'A:, , [', 'R, 0N', '\u0000\u{1F600}', 'A: x [DECIMAL(10,2)', '(CIF)']) {
      expect(() => mocodoToMcd(text)).not.toThrow()
    }
  })
})
