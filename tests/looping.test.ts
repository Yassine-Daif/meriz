import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readLoopingFile } from '../src/model/looping'
import type { LoopingResult } from '../src/model/looping'
import type { ModelProposal } from '../src/model/proposal'
import { mcdToMld } from '../src/model/mld'
import { validate, validationErrors } from '../src/model/validate'

const folder = resolve(dirname(fileURLToPath(import.meta.url)), 'fixtures/looping')
const bytes = (name: string) => new Uint8Array(readFileSync(resolve(folder, name)))

function proposal(result: LoopingResult): ModelProposal {
  if ('ok' in result) throw new Error(result.error)
  return result
}
const failure = (result: LoopingResult) => ('ok' in result ? result.error : '')

/** Le MLD de référence de looping-agent (1_MLD.txt) : colonnes, clé primaire, clés étrangères. */
const HOPITAL_MLD: Record<string, [columns: number, key: number, foreign: number]> = {
  Patient: [7, 1, 1], Medecin: [6, 1, 2], Service: [4, 1, 1], Chambre: [4, 1, 1], Lit: [3, 1, 1],
  Consultation: [5, 1, 2], Ordonnance: [3, 1, 1], Medicament: [3, 1, 0], Infirmier: [4, 1, 1],
  Examen: [5, 1, 2], Laboratoire: [3, 1, 0], Assurance: [3, 1, 0],
  occuper: [4, 2, 2], comporter: [4, 2, 2], administrer: [5, 3, 3],
}

describe('import Looping', () => {
  it('lit hopital.loo : 12 entités, 15 associations, le MLD de référence', () => {
    const { state, report } = proposal(readLoopingFile(bytes('hopital.loo')))
    expect(state.mcd.entities).toHaveLength(12)
    expect(state.mcd.associations).toHaveLength(15)
    expect(validationErrors(validate(state.mcd))).toEqual([])
    const tables = mcdToMld(state.mcd)
    const shape = Object.fromEntries(tables.map((table) => [table.name, [
      table.columns.length,
      table.columns.filter((c) => c.isPrimaryKey).length,
      table.columns.filter((c) => c.references).length,
    ]]))
    expect(shape).toEqual(HOPITAL_MLD)
    // Le lien réflexif superviser reçoit deux rôles, signalés.
    expect(report.toCheck.join(' ')).toContain('Rôles inventés')
  })

  it('garde les types, les tailles et les positions de Looping', () => {
    const { state, mpdSettings } = proposal(readLoopingFile(bytes('hopital.loo')))
    const property = (name: string) => state.mcd.properties.find((p) => p.name === name)!
    expect(property('numeroSecu')).toMatchObject({ type: 'texte', size: 15 })
    expect(property('dateNaissance').type).toBe('date')
    expect(property('tarifJour').type).toBe('decimal')
    expect(mpdSettings.overrides[property('tarifJour').id]).toBe('DECIMAL(8,2)')
    // Type libre « DATETIME » saisi dans Looping.
    expect(property('dateHeure').type).toBe('datetime')
    const patient = state.mcd.entities.find((e) => e.name === 'Patient')!
    const laboratoire = state.mcd.entities.find((e) => e.name === 'Laboratoire')!
    expect(state.layout[laboratoire.id]).toEqual({ x: 80, y: 168 })
    expect(state.layout[patient.id]).toEqual({ x: 80, y: 718 })
  })

  it('lit demo_agent.loo en un MCD valide', () => {
    const { state, report } = proposal(readLoopingFile(bytes('demo_agent.loo')))
    expect(state.mcd.entities.map((e) => e.name)).toEqual(['Etudiant', 'Cours', 'Enseignant'])
    expect(validationErrors(validate(state.mcd))).toEqual([])
    expect(report.reconstructed.associations).toBe(2)
  })

  it('refuse clairement un fichier qu’il ne sait pas lire', () => {
    const hopital = bytes('hopital.loo')
    expect(failure(readLoopingFile(hopital.slice(0, 5000)))).toContain('s\'arrête avant la fin')
    expect(failure(readLoopingFile(new Uint8Array([...hopital, 0])))).toContain('pas un fichier Looping lisible')
    expect(failure(readLoopingFile(new TextEncoder().encode('CREATE TABLE a (id INT);'.repeat(200))))).toContain('pas un fichier Looping lisible')
    const old = hopital.slice()
    new DataView(old.buffer).setInt32(24, 30, true)
    expect(failure(readLoopingFile(old))).toContain('format 30')
    // Une classe inconnue : on renomme CDrawRelation, même longueur.
    const text = new TextDecoder('latin1').decode(hopital)
    const at = text.indexOf('CDrawRelation')
    const renamed = hopital.slice()
    renamed.set(new TextEncoder().encode('CDrawRelatiox'), at)
    expect(failure(readLoopingFile(renamed))).toContain('(CDrawRelatiox)')
  })
})
