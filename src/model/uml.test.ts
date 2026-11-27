import { describe, expect, it } from 'vitest'
import type { Mcd } from './mcd'
import { mcdToUml, multiplicity } from './uml'
import type { UmlDiagram } from './uml'
import { clientCommande, commandeLignes, inscription, livraisonCif, livraisonTernaire, personneEtudiantEnseignant, tutorat } from './testFixtures'

/** « Classe[rôle] multiplicité » pour chaque bout, plus ◆ pour une composition. */
function ends(diagram: UmlDiagram, mcd: Mcd, associationId: string): string[] {
  const name = (id: string) => mcd.entities.find((e) => e.id === id)!.name
  return diagram.associations
    .find((a) => a.id === associationId)!
    .ends.map((end) => `${end.composite ? '◆' : ''}${name(end.classId)}${end.role ? `[${end.role}]` : ''} ${end.multiplicity}`)
}

describe('MCD vers diagramme de classes UML', () => {
  it('écrit les multiplicités notées UML', () => {
    expect(multiplicity({ min: 0, max: 1 })).toBe('0..1')
    expect(multiplicity({ min: 1, max: 1 })).toBe('1')
    expect(multiplicity({ min: 0, max: 'n' })).toBe('0..*')
    expect(multiplicity({ min: 1, max: 'n' })).toBe('1..*')
  })

  it('croise les cardinalités d’une association binaire', () => {
    const diagram = mcdToUml(clientCommande)
    expect(diagram.classes.map((c) => c.name)).toEqual(['Client', 'Commande'])
    // Un client passe 0..* commandes : 0..* s'écrit côté Commande.
    expect(ends(diagram, clientCommande, 'asso-passer')).toEqual(['Client 1', 'Commande 0..*'])
    expect(diagram.associations[0]!.hub).toBe('direct')
    expect(diagram.classes[0]!.attributes.map((a) => [a.name, a.type, a.isIdentifier])).toEqual([
      ['numeroClient', 'entier', true],
      ['nom', 'texte', false],
    ])
    expect(diagram.notes).toEqual([])
  })

  it('fait une classe-association des attributs d’une association', () => {
    const diagram = mcdToUml(inscription)
    const association = diagram.associations[0]!
    expect(association.hub).toBe('point')
    expect(diagram.classes.find((c) => c.id === association.associationClassId)).toMatchObject({
      name: 'inscrire',
      associationOf: 'asso-inscrire',
      attributes: [{ name: 'note', type: 'decimal', isIdentifier: false }],
    })
  })

  it('garde les rôles d’un lien réflexif, de leur côté', () => {
    const diagram = mcdToUml(tutorat)
    expect(diagram.associations[0]!.hub).toBe('point')
    expect(ends(diagram, tutorat, 'asso-tutorer')).toEqual(['Etudiant[tuteur] 0..1', 'Etudiant[tutore] 0..*'])
  })

  it('fait une composition de l’identification relative', () => {
    expect(ends(mcdToUml(commandeLignes), commandeLignes, 'asso-contenir')).toEqual(['◆Commande 1', 'Ligne 1..*'])
  })

  it('fait une généralisation d’une spécialisation, avec sa contrainte', () => {
    expect(mcdToUml(personneEtudiantEnseignant).generalizations).toEqual([
      { id: 'spec-personne', parentId: 'ent-personne', childIds: ['ent-etudiant', 'ent-enseignant'], constraint: '{complete, disjoint}' },
    ])
  })

  it('met un losange et * à chaque bout d’une n-aire, 0..1 à la cible d’une CIF', () => {
    const plain = mcdToUml(livraisonTernaire)
    expect(plain.associations[0]!.hub).toBe('diamond')
    expect(plain.associations[0]!.ends.map((end) => end.multiplicity)).toEqual(['*', '*', '*'])
    expect(plain.notes).toHaveLength(1)
    expect(ends(mcdToUml(livraisonCif), livraisonCif, 'asso-livrer')).toEqual(['Fournisseur 0..1', 'Produit *', 'Magasin *'])
  })

  it('laisse en note une CIF à sources partielles', () => {
    const association = livraisonTernaire.associations[0]!
    const mcd: Mcd = { ...livraisonTernaire, associations: [{ ...association, cifs: [{ id: 'c', sourceLegIds: ['leg-livrer-produit'], targetLegId: 'leg-livrer-fournisseur' }] }] }
    const diagram = mcdToUml(mcd)
    expect(diagram.associations[0]!.ends.every((end) => end.multiplicity === '*')).toBe(true)
    expect(diagram.notes.join(' ')).toContain('ne s\'écrit pas en multiplicité UML')
  })

  it('tolère un MCD vide ou incomplet', () => {
    expect(mcdToUml({ properties: [], entities: [], associations: [] })).toEqual({ classes: [], associations: [], generalizations: [], notes: [] })
    const broken: Mcd = {
      ...clientCommande,
      associations: [{ id: 'a', name: 'a', attributes: [{ propertyId: 'absente', isIdentifier: false }], legs: [{ id: 'l', entityId: 'inconnue', cardinality: { min: 0, max: 'n' } }, { id: 'm', entityId: 'ent-client', cardinality: { min: 0, max: 'n' } }] }],
      specializations: [{ id: 's', parentId: 'inconnue', childIds: ['ent-client'], coverage: 'totale', disjunction: 'exclusive' }],
    }
    expect(mcdToUml(broken)).toMatchObject({ associations: [], generalizations: [] })
  })
})
