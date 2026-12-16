import { describe, expect, it } from 'vitest'
import type { Mcd } from './mcd'
import { mcdToMld } from './mld'
import { buildMpd, DEFAULT_MPD_SETTINGS, mpdToSql } from './mpd'
import type { SqlDialect } from './mpd'
import { parseSqlSchema } from './sqlImport'
import { sqlToMcd } from './sqlToMcd'
import { clientCommande, commandeLignes, inscription, livraisonCif, livraisonTernaire, personneEtudiantEnseignant, tutorat } from './testFixtures'
import { validate, validationErrors } from './validate'

/** Ce que le SQL garde d'un MCD : structure, maximums, identifiants, rôles. Pas les noms d'associations. */
function shape(mcd: Mcd) {
  const name = (id: string) => mcd.entities.find((entity) => entity.id === id)?.name ?? '?'
  const property = (id: string) => mcd.properties.find((p) => p.id === id)?.name ?? '?'
  return {
    entities: mcd.entities
      .map((entity) => ({
        name: entity.name,
        identifier: entity.attributes.filter((a) => a.isIdentifier).map((a) => property(a.propertyId)).sort(),
        attributes: entity.attributes.map((a) => property(a.propertyId)).sort(),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    associations: mcd.associations
      .map((association) =>
        association.legs
          .map((leg) => `${name(leg.entityId)}:${leg.cardinality.max}${leg.relative ? ':R' : ''}${leg.role ? `:${leg.role}` : ''}`)
          .sort()
          .join(' | ') + ` [${association.attributes.map((a) => property(a.propertyId)).sort().join(',')}]`,
      )
      .sort(),
    cifs: mcd.associations
      .flatMap((association) =>
        (association.cifs ?? []).map((cif) => {
          const leg = (id: string) => name(association.legs.find((l) => l.id === id)?.entityId ?? '')
          return `${cif.sourceLegIds.map(leg).sort().join(',')} > ${leg(cif.targetLegId)}`
        }),
      )
      .sort(),
    specializations: (mcd.specializations ?? []).map((s) => `${name(s.parentId)} > ${s.childIds.map(name).sort().join(',')}`).sort(),
  }
}

function roundTrip(mcd: Mcd, dialect: SqlDialect) {
  const sql = mpdToSql(buildMpd(mcdToMld(mcd), { ...DEFAULT_MPD_SETTINGS, dialect }), dialect, { includeDrops: true })
  return sqlToMcd(parseSqlSchema(sql))
}

const FIXTURES: [string, Mcd][] = [
  ['clientCommande', clientCommande],
  ['inscription', inscription],
  // Le rôle côté porteur de la clé ne laisse aucune trace dans le SQL : il est inventé.
  ['tutorat', {
    ...tutorat,
    associations: tutorat.associations.map((association) => ({
      ...association,
      legs: association.legs.map((leg) => (leg.role === 'tutore' ? { ...leg, role: 'etudiant' } : leg)),
    })),
  }],
  ['commandeLignes', commandeLignes],
  ['personneEtudiantEnseignant', personneEtudiantEnseignant],
  ['livraisonTernaire', livraisonTernaire],
  ['livraisonCif', livraisonCif],
]

describe('SQL vers MCD, aller-retour', () => {
  for (const [label, mcd] of FIXTURES) {
    for (const dialect of ['mysql', 'postgresql'] as const) {
      it(`retrouve la structure de ${label} (${dialect})`, () => {
        const result = roundTrip(mcd, dialect)
        expect(result.mpdSettings.dialect).toBe(dialect)
        expect(shape(result.state.mcd)).toEqual(shape(mcd))
        expect(validationErrors(validate(result.state.mcd))).toEqual([])
        expect(result.mpdSettings.overrides).toEqual({})
        for (const node of [...result.state.mcd.entities, ...result.state.mcd.associations]) {
          expect(result.state.layout[node.id]).toBeDefined()
        }
      })
    }
  }

  it('rapporte ce qui a été reconstruit et ce qui reste à vérifier', () => {
    const { report } = roundTrip(personneEtudiantEnseignant, 'postgresql')
    expect(report.reconstructed).toEqual({ entities: 5, associations: 2, specializations: 1, relatives: 0 })
    expect(report.toCheck.some((line) => line.includes('Couverture et disjonction'))).toBe(true)
    expect(report.toCheck.some((line) => line.includes('renommer par un verbe'))).toBe(true)
    expect(roundTrip(commandeLignes, 'mysql').report.reconstructed.relatives).toBe(1)
  })
})

describe('SQL vers MCD, cas limites', () => {
  const read = (sql: string) => sqlToMcd(parseSqlSchema(sql))
  const names = (mcd: Mcd) => mcd.properties.map((p) => p.name)

  it('garde une table sans clé primaire comme entité sans identifiant, et le signale', () => {
    const { state, report } = read('CREATE TABLE journal (message TEXT, quand DATETIME);')
    expect(state.mcd.entities[0]!.attributes.every((a) => !a.isIdentifier)).toBe(true)
    expect(report.toCheck.join(' ')).toContain('sans clé primaire')
  })

  it('garde en attribut une clé étrangère vers une table absente', () => {
    const { state, report } = read('CREATE TABLE a (id INT PRIMARY KEY, b_id INT REFERENCES b (id));')
    expect(names(state.mcd)).toEqual(['id', 'b_id'])
    expect(state.mcd.associations).toEqual([])
    expect(report.toCheck.join(' ')).toContain('a.b_id')
  })

  it('renomme les colonnes homonymes pour garder un dictionnaire sans doublon', () => {
    const { state, report } = read('CREATE TABLE a (id INT PRIMARY KEY, nom TEXT); CREATE TABLE b (code INT PRIMARY KEY, nom TEXT);')
    expect(names(state.mcd)).toEqual(['id', 'nom', 'code', 'nom_b'])
    expect(report.toCheck.join(' ')).toContain('b.nom → nom_b')
  })

  it('lit un type inconnu comme du texte et le signale', () => {
    const { state, report } = read('CREATE TABLE lieu (id INT PRIMARY KEY, forme GEOMETRY);')
    expect(state.mcd.properties[1]!.type).toBe('texte')
    expect(report.toCheck.join(' ')).toContain('lieu.forme (GEOMETRY)')
  })

  it('garde le type SQL d’origine en surcharge MPD quand il diffère du type proposé', () => {
    const { state, mpdSettings } = read('CREATE TABLE prix (id BIGINT PRIMARY KEY, montant DECIMAL(8,3), libelle VARCHAR(40), note TEXT);')
    const byName = Object.fromEntries(state.mcd.properties.map((p) => [p.name, p]))
    expect(byName.libelle).toMatchObject({ type: 'texte', size: 40 })
    expect(mpdSettings.overrides).toEqual({
      [byName.id!.id]: 'BIGINT',
      [byName.montant!.id]: 'DECIMAL(8,3)',
      [byName.note!.id]: 'TEXT',
    })
  })

  it('lit une clé étrangère nullable et unique comme (0,1) des deux côtés', () => {
    const { state } = read(`
      CREATE TABLE pays (id INT PRIMARY KEY);
      CREATE TABLE capitale (id INT PRIMARY KEY, pays_id INT UNIQUE REFERENCES pays (id));
    `)
    expect(state.mcd.associations[0]!.legs.map((leg) => leg.cardinality)).toEqual([{ min: 0, max: 1 }, { min: 0, max: 1 }])
  })

  it('invente des rôles distincts pour un lien réflexif sans préfixe', () => {
    const { state, report } = read('CREATE TABLE salarie (id INT PRIMARY KEY, chef INT REFERENCES salarie (id));')
    const roles = state.mcd.associations[0]!.legs.map((leg) => leg.role)
    expect(roles).toEqual(['salarie', 'chef'])
    expect(validationErrors(validate(state.mcd))).toEqual([])
    expect(report.toCheck.join(' ')).toContain('Rôles inventés')
  })

  it('ne produit rien et ne casse rien sur un script sans table', () => {
    const { state, report } = read('SELECT 1;')
    expect(state.mcd.entities).toEqual([])
    expect(report.reconstructed.entities).toBe(0)
  })
})
