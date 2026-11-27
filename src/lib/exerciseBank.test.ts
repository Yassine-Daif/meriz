import { describe, expect, it } from 'vitest'
import { exampleLayout, exampleMcd } from '../model/example'
import { starterState } from './exerciseBank'
import { importModelText } from './importFile'

describe("départ d'un exercice", () => {
  it('garde le dictionnaire et vide le MCD et les positions', () => {
    const starter = starterState({ mcd: exampleMcd, layout: exampleLayout })
    expect(starter.mcd.properties).toEqual(exampleMcd.properties)
    expect(starter.mcd.entities).toEqual([])
    expect(starter.mcd.associations).toEqual([])
    expect(starter.mcd.specializations).toBeUndefined()
    expect(starter.layout).toEqual({})
  })
})

describe('lecture du texte d’un fichier Meriz', () => {
  it('prend le nom de repli quand le fichier n’en porte pas', () => {
    const text = JSON.stringify({ format: 'meriz-mcd', version: 2, mcd: { properties: [], entities: [], associations: [] }, layout: {} })
    const result = importModelText(text, 'repli')
    expect(result.ok && result.name).toBe('repli')
  })

  it('refuse un texte qui n’est pas un fichier Meriz', () => {
    expect(importModelText('pas du json', 'repli').ok).toBe(false)
  })
})
