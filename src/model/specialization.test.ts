import { describe, expect, it } from 'vitest'
import type { Mcd } from './mcd'
import { mcdReducer } from './mcdReducer'
import type { McdEditorState } from './mcdReducer'
import { createModelDoc } from './modelDoc'
import { constraintLabel, findSpecialization } from './queries'
import { validate, validationErrors, validationWarnings } from './validate'
import { clientCommande, personneEtudiantEnseignant } from './testFixtures'
import { buildMpd, DEFAULT_MPD_SETTINGS, INHERITANCE_STRATEGIES, mpdToSql } from './mpd'
import { mcdToMld } from './mld'
import { generateFiles } from './codegen'
import { parseModelFile, serializeModel } from '../lib/persistence'
import { mcdToFlow } from '../canvas/mcdToFlow'
import type { InheritanceFlowEdge } from '../canvas/mcdToFlow'

/**
 * La spécialisation de bout en bout, hors passage au MLD (mld.test.ts) :
 * réducteur, validation, fichier, document Yjs, rendu du canvas.
 */

const stateOf = (mcd: Mcd): McdEditorState => ({ mcd, layout: {} })
const base = stateOf(personneEtudiantEnseignant)
const sansHeritage = stateOf({ ...personneEtudiantEnseignant, specializations: undefined })

function messages(mcd: Mcd, severity: 'error' | 'warning'): string[] {
  const problems = validate(mcd)
  return (severity === 'error' ? validationErrors(problems) : validationWarnings(problems)).map((p) => p.message)
}

describe('spécialisation, réducteur', () => {
  it('crée une spécialisation exclusive et partielle (X) sans fille', () => {
    const next = mcdReducer(sansHeritage, { type: 'ADD_SPECIALIZATION', id: 's', parentId: 'ent-personne' })
    const created = findSpecialization(next.mcd, 's')
    expect(created).toEqual({ id: 's', parentId: 'ent-personne', childIds: [], coverage: 'partielle', disjunction: 'exclusive' })
    expect(created && constraintLabel(created)).toBe('X')
  })

  it('refuse une mère inconnue', () => {
    expect(mcdReducer(sansHeritage, { type: 'ADD_SPECIALIZATION', id: 's', parentId: 'inconnue' })).toBe(sansHeritage)
  })

  it('rattache une entité libre, refuse la mère et une fille déjà prise', () => {
    let state = mcdReducer(base, { type: 'ADD_SPECIALIZATION', id: 's', parentId: 'ent-formation' })
    state = mcdReducer(state, { type: 'ATTACH_SPECIALIZATION_CHILD', id: 's', entityId: 'ent-ville' })
    expect(findSpecialization(state.mcd, 's')?.childIds).toEqual(['ent-ville'])
    expect(mcdReducer(state, { type: 'ATTACH_SPECIALIZATION_CHILD', id: 's', entityId: 'ent-formation' })).toBe(state)
    expect(mcdReducer(state, { type: 'ATTACH_SPECIALIZATION_CHILD', id: 's', entityId: 'ent-etudiant' })).toBe(state)
  })

  it('détache une fille et change les contraintes', () => {
    let state = mcdReducer(base, { type: 'DETACH_SPECIALIZATION_CHILD', id: 'spec-personne', entityId: 'ent-etudiant' })
    state = mcdReducer(state, { type: 'SET_SPECIALIZATION_CONSTRAINT', id: 'spec-personne', coverage: 'partielle', disjunction: 'recouvrement' })
    const specialization = findSpecialization(state.mcd, 'spec-personne')!
    expect(specialization.childIds).toEqual(['ent-enseignant'])
    expect(constraintLabel(specialization)).toBe('')
  })

  it('supprime la spécialisation avec sa mère, détache une fille supprimée', () => {
    const withoutParent = mcdReducer({ ...base, layout: { 'spec-personne': { x: 1, y: 2 } } }, { type: 'DELETE_ENTITY', id: 'ent-personne' })
    expect(withoutParent.mcd.specializations).toBeUndefined()
    expect(withoutParent.layout).not.toHaveProperty('spec-personne')
    const withoutChild = mcdReducer(base, { type: 'DELETE_ENTITY', id: 'ent-etudiant' })
    expect(findSpecialization(withoutChild.mcd, 'spec-personne')?.childIds).toEqual(['ent-enseignant'])
  })

  it('garde les spécialisations quand une propriété disparaît', () => {
    const next = mcdReducer(base, { type: 'DELETE_PROPERTY', propertyId: 'prop-grade' })
    expect(next.mcd.specializations).toEqual(base.mcd.specializations)
  })

  it('mémorise la stratégie avec les réglages physiques', () => {
    expect(mcdReducer(base, { type: 'SET_INHERITANCE_STRATEGY', strategy: 'single-table' }).mpd?.inheritance).toBe('single-table')
  })
})

describe('spécialisation, validation (règles 18 à 24)', () => {
  it('accepte la hiérarchie de référence, filles sans identifiant comprises', () => {
    expect(messages(personneEtudiantEnseignant, 'error')).toEqual([])
    expect(messages(personneEtudiantEnseignant, 'warning')).toEqual([])
  })

  it('refuse une mère inexistante et une spécialisation sans fille', () => {
    const mcd: Mcd = {
      ...personneEtudiantEnseignant,
      specializations: [
        { id: 'a', parentId: 'inconnue', childIds: ['ent-ville'], coverage: 'partielle', disjunction: 'recouvrement' },
        { id: 'b', parentId: 'ent-formation', childIds: [], coverage: 'partielle', disjunction: 'recouvrement' },
      ],
    }
    // Etudiant et Enseignant ne sont plus filles : leur absence d'identifiant redevient une erreur.
    expect(messages(mcd, 'error').filter((m) => m.includes('spécialisation'))).toEqual([
      'Une spécialisation a pour mère une entité inexistante.',
      "La spécialisation de Formation n'a aucune fille.",
    ])
  })

  it('refuse une fille égale à la mère, en double, ou inexistante', () => {
    const mcd: Mcd = {
      ...personneEtudiantEnseignant,
      specializations: [
        {
          id: 'spec-personne',
          parentId: 'ent-personne',
          childIds: ['ent-etudiant', 'ent-etudiant', 'ent-personne', 'fantome', 'ent-enseignant'],
          coverage: 'totale',
          disjunction: 'exclusive',
        },
      ],
    }
    expect(messages(mcd, 'error')).toEqual([
      "L'entité Etudiant est rattachée deux fois comme fille de Personne.",
      "L'entité Personne ne peut pas être sa propre fille.",
      'Une fille de la spécialisation de Personne est une entité inexistante.',
    ])
  })

  it('refuse une fille de deux mères', () => {
    const mcd: Mcd = {
      ...personneEtudiantEnseignant,
      specializations: [
        ...personneEtudiantEnseignant.specializations,
        { id: 'autre', parentId: 'ent-ville', childIds: ['ent-etudiant'], coverage: 'partielle', disjunction: 'recouvrement' },
      ],
    }
    expect(messages(mcd, 'error')).toContain(
      "L'entité Etudiant est fille de deux spécialisations (Personne et Ville) : une fille n'a qu'une mère.",
    )
  })

  it('refuse un cycle', () => {
    const mcd: Mcd = {
      ...personneEtudiantEnseignant,
      specializations: [
        { id: 'a', parentId: 'ent-formation', childIds: ['ent-ville'], coverage: 'partielle', disjunction: 'recouvrement' },
        { id: 'b', parentId: 'ent-ville', childIds: ['ent-formation'], coverage: 'partielle', disjunction: 'recouvrement' },
      ],
    }
    expect(messages(mcd, 'error').filter((m) => m.includes('cycle'))).toHaveLength(1)
  })

  it("refuse l'identifiant propre d'une fille", () => {
    const mcd: Mcd = {
      ...personneEtudiantEnseignant,
      entities: personneEtudiantEnseignant.entities.map((e) =>
        e.id === 'ent-etudiant' ? { ...e, attributes: [{ propertyId: 'prop-num-etudiant', isIdentifier: true }] } : e,
      ),
    }
    expect(messages(mcd, 'error')).toEqual([
      "L'entité Etudiant est une fille : elle hérite de l'identifiant de Personne et ne doit pas déclarer le sien.",
    ])
  })

  it('refuse une contrainte X ou T sur une seule fille, accepte le recouvrement partiel', () => {
    const one = (coverage: 'totale' | 'partielle', disjunction: 'exclusive' | 'recouvrement'): Mcd => ({
      ...personneEtudiantEnseignant,
      specializations: [{ id: 's', parentId: 'ent-personne', childIds: ['ent-etudiant'], coverage, disjunction }],
    })
    const incoherent = "La spécialisation de Personne n'a qu'une fille : une contrainte d'exclusion ou de totalité demande au moins deux filles."
    expect(messages(one('partielle', 'exclusive'), 'error')).toContain(incoherent)
    expect(messages(one('totale', 'recouvrement'), 'error')).toContain(incoherent)
    expect(messages(one('partielle', 'recouvrement'), 'error')).not.toContain(incoherent)
  })

  it('avertit quand une association relie une fille à sa mère', () => {
    const mcd: Mcd = {
      ...personneEtudiantEnseignant,
      associations: [
        ...personneEtudiantEnseignant.associations,
        {
          id: 'asso-encadrer',
          name: 'encadrer',
          attributes: [],
          legs: [
            { id: 'l1', entityId: 'ent-enseignant', cardinality: { min: 0, max: 'n' } },
            { id: 'l2', entityId: 'ent-personne', cardinality: { min: 0, max: 'n' } },
          ],
        },
      ],
    }
    expect(messages(mcd, 'warning')).toContain(
      "L'association encadrer relie Enseignant à sa mère Personne : la spécialisation exprime déjà ce lien.",
    )
  })

  it("ne dit pas isolée une entité reliée par une seule spécialisation", () => {
    expect(messages(personneEtudiantEnseignant, 'warning').some((m) => m.includes('Enseignant est isolée'))).toBe(false)
  })
})

describe('spécialisation, fichier', () => {
  it('écrit la version 3 et relit la spécialisation sans perte', () => {
    const text = serializeModel(base, DEFAULT_MPD_SETTINGS)
    expect(JSON.parse(text).version).toBe(3)
    const result = parseModelFile(text)
    expect(result.ok && result.state.mcd).toEqual(personneEtudiantEnseignant)
  })

  it('reste en version 2 sans spécialisation, lisible par les versions d’avant', () => {
    const text = serializeModel(stateOf(clientCommande), DEFAULT_MPD_SETTINGS)
    expect(JSON.parse(text).version).toBe(2)
    expect(JSON.parse(text).mcd).not.toHaveProperty('specializations')
    const result = parseModelFile(text)
    expect(result.ok && result.state.mcd).toEqual(clientCommande)
  })

  it('conserve la stratégie choisie', () => {
    const text = serializeModel(base, { ...DEFAULT_MPD_SETTINGS, inheritance: 'push-down' })
    const result = parseModelFile(text)
    expect(result.ok && result.mpdSettings?.inheritance).toBe('push-down')
  })

  it('refuse une spécialisation mal formée en version 3', () => {
    const file = JSON.parse(serializeModel(base, DEFAULT_MPD_SETTINGS))
    file.mcd.specializations[0].coverage = 'complete'
    expect(parseModelFile(JSON.stringify(file)).ok).toBe(false)
    file.mcd.specializations = 'aucune'
    expect(parseModelFile(JSON.stringify(file)).ok).toBe(false)
    // Une version 3 peut ne porter qu'une identification relative.
    delete file.mcd.specializations
    expect(parseModelFile(JSON.stringify(file)).ok).toBe(true)
  })

  it('ignore une spécialisation glissée dans un fichier en version 2', () => {
    const file = JSON.parse(serializeModel(base, DEFAULT_MPD_SETTINGS))
    file.version = 2
    const result = parseModelFile(JSON.stringify(file))
    expect(result.ok && result.state.mcd.specializations).toBeUndefined()
  })

  it('refuse une version inconnue', () => {
    const file = JSON.parse(serializeModel(base, DEFAULT_MPD_SETTINGS))
    file.version = 4
    expect(parseModelFile(JSON.stringify(file)).ok).toBe(false)
  })
})

describe('spécialisation, document Yjs', () => {
  it('rend la spécialisation telle quelle et annule son rattachement', () => {
    const doc = createModelDoc(base)
    expect(doc.snapshot().mcd).toEqual(personneEtudiantEnseignant)
    doc.apply({ type: 'DETACH_SPECIALIZATION_CHILD', id: 'spec-personne', entityId: 'ent-etudiant' })
    expect(findSpecialization(doc.snapshot().mcd, 'spec-personne')?.childIds).toEqual(['ent-enseignant'])
    doc.undo()
    expect(doc.snapshot().mcd).toEqual(personneEtudiantEnseignant)
    doc.destroy()
  })

  it('fusionne deux rattachements faits en même temps', () => {
    const state = mcdReducer(base, { type: 'ADD_SPECIALIZATION', id: 's', parentId: 'ent-formation' })
    const premier = createModelDoc(state)
    const second = createModelDoc(state, { seed: false })
    second.sync.applyRemote(premier.sync.diffSince(second.sync.stateVector()))

    premier.apply({ type: 'ATTACH_SPECIALIZATION_CHILD', id: 's', entityId: 'ent-ville' })
    second.apply({ type: 'SET_SPECIALIZATION_CONSTRAINT', id: 's', coverage: 'partielle', disjunction: 'recouvrement' })
    premier.sync.applyRemote(second.sync.diffSince(premier.sync.stateVector()))
    second.sync.applyRemote(premier.sync.diffSince(second.sync.stateVector()))

    const merged = findSpecialization(premier.snapshot().mcd, 's')
    expect(merged).toMatchObject({ childIds: ['ent-ville'], disjunction: 'recouvrement' })
    expect(premier.snapshot()).toEqual(second.snapshot())
    premier.destroy()
    second.destroy()
  })

  it('mémorise la stratégie dans les réglages partagés', () => {
    const doc = createModelDoc({ ...base, mpd: DEFAULT_MPD_SETTINGS })
    doc.apply({ type: 'SET_INHERITANCE_STRATEGY', strategy: 'single-table' })
    expect(doc.snapshot().mpd?.inheritance).toBe('single-table')
    doc.destroy()
  })
})

describe('spécialisation, rendu du canvas', () => {
  it('dessine un symbole et un trait vers la mère et chaque fille', () => {
    const { nodes, edges } = mcdToFlow(personneEtudiantEnseignant, { 'ent-personne': { x: 100, y: 100 } })
    const symbol = nodes.find((node) => node.id === 'spec-personne')
    expect(symbol).toMatchObject({ type: 'specialization', position: { x: 164, y: 240 }, data: { label: 'XT' } })
    expect(symbol?.ariaLabel).toBe('Spécialisation de Personne, exclusive et totale, filles : Etudiant, Enseignant')
    const links = edges.filter((edge): edge is InheritanceFlowEdge => edge.type === 'inheritance')
    expect(links.map((edge) => [edge.target, edge.data?.toParent])).toEqual([
      ['ent-personne', true],
      ['ent-etudiant', false],
      ['ent-enseignant', false],
    ])
    expect(links.every((edge) => edge.selectable === false && edge.deletable === false)).toBe(true)
  })
})

describe('spécialisation, chaîne complète jusqu au SQL et au code', () => {
  for (const strategy of INHERITANCE_STRATEGIES) {
    it(`produit le SQL et le code des deux frameworks avec la stratégie ${strategy}`, () => {
      const settings = { ...DEFAULT_MPD_SETTINGS, inheritance: strategy }
      const tables = mcdToMld(personneEtudiantEnseignant, strategy)
      const sql = mpdToSql(buildMpd(tables, settings), settings.dialect, { includeDrops: false })
      expect(sql).toContain('CREATE TABLE')
      for (const framework of ['laravel', 'symfony'] as const) {
        expect(generateFiles(framework, personneEtudiantEnseignant, tables, settings).length).toBeGreaterThan(0)
      }
    })
  }
})

describe('spécialisation, table unique et tables hors hiérarchie', () => {
  it("laisse obligatoires les attributs d'association migrés hors de la racine", () => {
    const mcd: Mcd = {
      ...personneEtudiantEnseignant,
      properties: [...personneEtudiantEnseignant.properties, { id: 'prop-date', name: 'dateInscription', type: 'date' }],
      associations: [
        {
          id: 'asso-inscrire',
          name: 'inscrire',
          attributes: [{ propertyId: 'prop-date', isIdentifier: false }],
          legs: [
            { id: 'l1', entityId: 'ent-etudiant', cardinality: { min: 0, max: 'n' } },
            { id: 'l2', entityId: 'ent-formation', cardinality: { min: 1, max: 1 } },
          ],
        },
      ],
    }
    const formation = mcdToMld(mcd, 'single-table').find((table) => table.name === 'Formation')!
    expect(formation.columns.find((c) => c.name === 'dateInscription')?.nullable).toBe(false)
  })
})
