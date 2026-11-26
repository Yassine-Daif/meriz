import { describe, expect, it } from 'vitest'
import { mcdToMld } from './mld'
import type { MldTable } from './mld'
import { clientCommande, clientCommandeOptionnel, inscription, personneEtudiantEnseignant, tutorat, vols } from './testFixtures'
import type { Mcd } from './mcd'
import { inheritanceNotices } from './inheritance'

/** Table du MLD par son nom, échec explicite si elle manque. */
function tableNamed(tables: MldTable[], name: string): MldTable {
  const table = tables.find((t) => t.name === name)
  if (!table) {
    throw new Error(`Table « ${name} » absente du MLD`)
  }
  return table
}

function columnNames(table: MldTable): string[] {
  return table.columns.map((column) => column.name)
}

function primaryKeyNames(table: MldTable): string[] {
  return table.columns.filter((column) => column.isPrimaryKey).map((column) => column.name)
}

describe('mcdToMld, règle 1 : entité vers table', () => {
  it("fait de chaque entité une table dont l'identifiant devient la clé primaire", () => {
    const tables = mcdToMld(clientCommande)
    expect(columnNames(tableNamed(tables, 'Client'))).toEqual(['numeroClient', 'nom'])
    expect(primaryKeyNames(tableNamed(tables, 'Client'))).toEqual(['numeroClient'])
  })
})

describe('mcdToMld, règle 2 : patte à maximum 1', () => {
  it('place la clé étrangère dans la table de la patte à maximum 1', () => {
    const tables = mcdToMld(clientCommande)
    const commande = tableNamed(tables, 'Commande')
    const foreignKey = commande.columns.find((column) => column.name === 'numeroClient')

    expect(foreignKey).toMatchObject({
      isPrimaryKey: false,
      nullable: false,
      references: { tableId: 'ent-client', tableName: 'Client', columnName: 'numeroClient' },
    })
  })

  it("ne crée ni clé étrangère côté maximum n, ni table pour l'association", () => {
    const tables = mcdToMld(clientCommande)
    expect(tableNamed(tables, 'Client').columns.every((column) => !column.references)).toBe(true)
    expect(tables.map((t) => t.name)).toEqual(['Client', 'Commande'])
  })

  it('rend la clé étrangère facultative quand le minimum vaut 0', () => {
    const commande = tableNamed(mcdToMld(clientCommandeOptionnel), 'Commande')
    expect(commande.columns.find((column) => column.name === 'numeroClient')?.nullable).toBe(true)
  })
})

describe('mcdToMld, règle 3 : table de jonction', () => {
  it('crée une table de jonction à clé primaire composée quand toutes les pattes sont à maximum n', () => {
    const inscrire = tableNamed(mcdToMld(inscription), 'inscrire')

    expect(primaryKeyNames(inscrire)).toEqual(['numeroEtudiant', 'codeCours'])
    expect(inscrire.columns.find((c) => c.name === 'numeroEtudiant')?.references?.tableName).toBe(
      'Etudiant',
    )
    expect(inscrire.columns.find((c) => c.name === 'codeCours')?.references?.tableName).toBe('Cours')
  })

  it("y ajoute les propriétés portées par l'association, hors clé primaire", () => {
    const inscrire = tableNamed(mcdToMld(inscription), 'inscrire')
    const note = inscrire.columns.find((c) => c.name === 'note')
    expect(note?.isPrimaryKey).toBe(false)
    expect(note?.references).toBeUndefined()
  })

  it('reporte la longueur de la clé primaire visée sur la colonne étrangère', () => {
    const inscrire = tableNamed(mcdToMld(inscription), 'inscrire')
    expect(inscrire.columns.find((c) => c.name === 'codeCours')?.size).toBe(10)
  })
})

describe('mcdToMld, association réflexive', () => {
  it('préfixe la colonne étrangère par le rôle de la patte visée', () => {
    const tables = mcdToMld(tutorat)
    const etudiant = tableNamed(tables, 'Etudiant')

    expect(tables).toHaveLength(1)
    expect(columnNames(etudiant)).toEqual(['numeroEtudiant', 'tuteur_numeroEtudiant'])
    expect(etudiant.columns[1]).toMatchObject({
      isPrimaryKey: false,
      nullable: true,
      references: { tableName: 'Etudiant', columnName: 'numeroEtudiant' },
    })
  })
})

describe('mcdToMld, identifiant composé', () => {
  it('fait une clé primaire de toutes les propriétés identifiantes', () => {
    expect(primaryKeyNames(tableNamed(mcdToMld(vols), 'Vol'))).toEqual(['numeroVol', 'dateVol'])
  })

  it('reporte la clé composée entière, en un seul groupe de clé étrangère', () => {
    const reservation = tableNamed(mcdToMld(vols), 'Reservation')
    const foreignKeys = reservation.columns.filter((column) => column.references)

    expect(foreignKeys.map((column) => column.name)).toEqual(['numeroVol', 'dateVol'])
    expect(new Set(foreignKeys.map((column) => column.references?.group)).size).toBe(1)
    expect(foreignKeys.every((column) => !column.nullable && !column.isPrimaryKey)).toBe(true)
  })

  it('reporte la clé composée entière dans une table de jonction', () => {
    const embarquer = tableNamed(mcdToMld(vols), 'embarquer')
    expect(primaryKeyNames(embarquer)).toEqual(['numeroPassager', 'numeroVol', 'dateVol'])
  })
})

/* ------------------------------------------------------------------ */
/* Règle 4 : spécialisation                                           */

/** La même hiérarchie, en recouvrement partiel. */
const personneRecouvrement: Mcd = {
  ...personneEtudiantEnseignant,
  specializations: [{ ...personneEtudiantEnseignant.specializations[0], coverage: 'partielle', disjunction: 'recouvrement' }],
}

/** Deux niveaux : Etudiant se spécialise à son tour en Doctorant. */
const avecDoctorant: Mcd = {
  ...personneEtudiantEnseignant,
  properties: [...personneEtudiantEnseignant.properties, { id: 'prop-these', name: 'sujetThese', type: 'texte' }],
  entities: [
    ...personneEtudiantEnseignant.entities,
    { id: 'ent-doctorant', name: 'Doctorant', attributes: [{ propertyId: 'prop-these', isIdentifier: false }] },
  ],
  specializations: [
    ...personneEtudiantEnseignant.specializations,
    { id: 'spec-etudiant', parentId: 'ent-etudiant', childIds: ['ent-doctorant'], coverage: 'partielle', disjunction: 'recouvrement' },
  ],
}

function column(table: MldTable, name: string) {
  const found = table.columns.find((c) => c.name === name)
  if (!found) throw new Error(`Colonne « ${name} » absente de ${table.name}`)
  return found
}

describe('mcdToMld, règle 4 : une table par sous-type', () => {
  const tables = mcdToMld(personneEtudiantEnseignant, 'subtype-tables')

  it('garde une table par fille, avec la clé de la mère en tête', () => {
    expect(tables.map((t) => t.name)).toEqual(['Personne', 'Etudiant', 'Enseignant', 'Formation', 'Ville'])
    expect(columnNames(tableNamed(tables, 'Etudiant'))).toEqual(['numeroPersonne', 'numeroEtudiant', 'codeFormation'])
    expect(columnNames(tableNamed(tables, 'Enseignant'))).toEqual(['numeroPersonne', 'grade'])
  })

  it('fait de la clé héritée une clé primaire et une clé étrangère vers la mère', () => {
    expect(column(tableNamed(tables, 'Enseignant'), 'numeroPersonne')).toMatchObject({
      isPrimaryKey: true,
      nullable: false,
      type: 'entier',
      references: { tableId: 'ent-personne', tableName: 'Personne', columnName: 'numeroPersonne' },
    })
    expect(primaryKeyNames(tableNamed(tables, 'Enseignant'))).toEqual(['numeroPersonne'])
  })

  it('laisse la mère porter ses propres associations', () => {
    expect(columnNames(tableNamed(tables, 'Personne'))).toEqual(['numeroPersonne', 'nom', 'codeVille'])
  })

  it('enchaîne les niveaux : la petite-fille hérite de la clé de la fille', () => {
    const deep = mcdToMld(avecDoctorant, 'subtype-tables')
    expect(column(tableNamed(deep, 'Doctorant'), 'numeroPersonne')).toMatchObject({
      isPrimaryKey: true,
      references: { tableId: 'ent-etudiant', columnName: 'numeroPersonne' },
    })
  })

  it('est la stratégie par défaut', () => {
    expect(mcdToMld(personneEtudiantEnseignant)).toEqual(tables)
  })
})

describe('mcdToMld, règle 4 : une table unique avec discriminant', () => {
  const tables = mcdToMld(personneEtudiantEnseignant, 'single-table')
  const personne = tableNamed(tables, 'Personne')

  it('fond les filles dans la table de la mère', () => {
    expect(tables.map((t) => t.name)).toEqual(['Personne', 'Formation', 'Ville'])
    expect(columnNames(personne)).toEqual(['numeroPersonne', 'nom', 'numeroEtudiant', 'grade', 'codeFormation', 'codeVille', 'type_Personne'])
  })

  it('rend facultatives les colonnes venues des filles, et elles seules', () => {
    expect(column(personne, 'numeroEtudiant').nullable).toBe(true)
    expect(column(personne, 'grade').nullable).toBe(true)
    expect(column(personne, 'codeFormation')).toMatchObject({ nullable: true, references: { tableName: 'Formation' } })
    expect(column(personne, 'nom').nullable).toBe(false)
    expect(column(personne, 'codeVille').nullable).toBe(false)
  })

  it('pose un discriminant texte obligatoire pour une partition (XT)', () => {
    expect(column(personne, 'type_Personne')).toMatchObject({ type: 'texte', nullable: false, isPrimaryKey: false })
  })

  it('pose un booléen par fille en recouvrement, un discriminant facultatif en partiel', () => {
    const overlap = tableNamed(mcdToMld(personneRecouvrement, 'single-table'), 'Personne')
    expect(columnNames(overlap)).toContain('est_Etudiant')
    expect(column(overlap, 'est_Enseignant')).toMatchObject({ type: 'booleen' })
    expect(columnNames(overlap)).not.toContain('type_Personne')

    const partial: Mcd = {
      ...personneEtudiantEnseignant,
      specializations: [{ ...personneEtudiantEnseignant.specializations[0], coverage: 'partielle' }],
    }
    expect(column(tableNamed(mcdToMld(partial, 'single-table'), 'Personne'), 'type_Personne').nullable).toBe(true)
  })

  it('remonte jusqu à la racine sur deux niveaux', () => {
    const deep = mcdToMld(avecDoctorant, 'single-table')
    expect(deep.map((t) => t.name)).toEqual(['Personne', 'Formation', 'Ville'])
    expect(column(tableNamed(deep, 'Personne'), 'sujetThese').nullable).toBe(true)
  })
})

describe('mcdToMld, règle 4 : poussée vers les filles', () => {
  const tables = mcdToMld(personneEtudiantEnseignant, 'push-down')

  it('retire la table de la mère et copie ses attributs dans chaque fille', () => {
    expect(tables.map((t) => t.name)).toEqual(['Etudiant', 'Enseignant', 'Formation', 'Ville'])
    expect(primaryKeyNames(tableNamed(tables, 'Etudiant'))).toEqual(['numeroPersonne'])
    expect(columnNames(tableNamed(tables, 'Enseignant'))).toEqual(['numeroPersonne', 'nom', 'grade', 'codeVille'])
  })

  it('duplique pour chaque fille une association qui touchait la mère', () => {
    expect(column(tableNamed(tables, 'Etudiant'), 'codeVille').references).toMatchObject({ tableName: 'Ville' })
    expect(column(tableNamed(tables, 'Enseignant'), 'codeVille').references).toMatchObject({ tableName: 'Ville' })
    expect(column(tableNamed(tables, 'Etudiant'), 'codeFormation').references).toMatchObject({ tableName: 'Formation' })
  })

  it('duplique une table de jonction pour chaque fille', () => {
    const visites: Mcd = {
      ...personneEtudiantEnseignant,
      associations: [
        {
          id: 'asso-visiter',
          name: 'visiter',
          attributes: [],
          legs: [
            { id: 'leg-visiter-personne', entityId: 'ent-personne', cardinality: { min: 0, max: 'n' } },
            { id: 'leg-visiter-ville', entityId: 'ent-ville', cardinality: { min: 0, max: 'n' } },
          ],
        },
      ],
    }
    const names = mcdToMld(visites, 'push-down').map((t) => t.name)
    expect(names).toContain('visiter_Etudiant')
    expect(names).toContain('visiter_Enseignant')
    expect(names).not.toContain('visiter')
  })

  it('ne garde que les filles sans descendance sur deux niveaux', () => {
    const deep = mcdToMld(avecDoctorant, 'push-down')
    expect(deep.map((t) => t.name)).toEqual(['Enseignant', 'Formation', 'Ville', 'Doctorant'])
    expect(columnNames(tableNamed(deep, 'Doctorant'))).toEqual(['numeroPersonne', 'nom', 'numeroEtudiant', 'sujetThese', 'codeFormation', 'codeVille'])
  })

  it('signale ce que la stratégie perd ou duplique', () => {
    expect(inheritanceNotices(personneEtudiantEnseignant, 'push-down')).toHaveLength(1)
    expect(inheritanceNotices(personneRecouvrement, 'push-down')).toHaveLength(2)
    expect(inheritanceNotices(personneEtudiantEnseignant, 'subtype-tables')).toEqual([])
  })
})

describe('mcdToMld, règle 4 : spécialisations incohérentes', () => {
  it('ignore une spécialisation sans fille ou à mère inconnue', () => {
    const broken: Mcd = {
      ...personneEtudiantEnseignant,
      specializations: [
        { id: 's1', parentId: 'ent-personne', childIds: [], coverage: 'partielle', disjunction: 'exclusive' },
        { id: 's2', parentId: 'inconnue', childIds: ['ent-etudiant'], coverage: 'partielle', disjunction: 'exclusive' },
      ],
    }
    expect(mcdToMld(broken, 'push-down')).toEqual(mcdToMld({ ...broken, specializations: [] }))
  })

  it('ignore un cycle sans boucler', () => {
    const cycle: Mcd = {
      ...personneEtudiantEnseignant,
      specializations: [
        { id: 's1', parentId: 'ent-etudiant', childIds: ['ent-enseignant'], coverage: 'partielle', disjunction: 'recouvrement' },
        { id: 's2', parentId: 'ent-enseignant', childIds: ['ent-etudiant'], coverage: 'partielle', disjunction: 'recouvrement' },
      ],
    }
    expect(mcdToMld(cycle, 'single-table')).toEqual(mcdToMld({ ...cycle, specializations: [] }))
  })
})
