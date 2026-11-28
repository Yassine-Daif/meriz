import { describe, expect, it } from 'vitest'
import { DEFAULT_MPD_SETTINGS } from '../model/mpd'
import { clientCommande } from '../model/testFixtures'
import { fileNameFor, nameFromFileName, parseModelFile, serializeModel } from './persistence'

const state = { mcd: clientCommande, layout: {} }

describe('format de fichier, nom du document', () => {
  it('conserve le nom du document entre export et réimportation', () => {
    const result = parseModelFile(serializeModel(state, DEFAULT_MPD_SETTINGS, 'Gestion des commandes'))
    expect(result.ok && result.name).toBe('Gestion des commandes')
  })

  it("ouvre un fichier sans nom (ancien format) avec un nom nul", () => {
    const text = serializeModel(state, DEFAULT_MPD_SETTINGS)
    expect(JSON.parse(text)).not.toHaveProperty('name')
    const result = parseModelFile(text)
    expect(result.ok && result.name).toBeNull()
  })

  it('ignore un nom vide ou mal typé sans refuser le fichier', () => {
    const file = JSON.parse(serializeModel(state, DEFAULT_MPD_SETTINGS, 'x'))
    file.name = '   '
    expect(parseModelFile(JSON.stringify(file))).toMatchObject({ ok: true, name: null })
    file.name = 42
    expect(parseModelFile(JSON.stringify(file))).toMatchObject({ ok: true, name: null })
  })
})

describe('noms de fichiers', () => {
  it("nomme le fichier exporté d'après le document, sans caractères interdits", () => {
    expect(fileNameFor('Gestion des commandes')).toBe('Gestion des commandes.meriz.json')
    expect(fileNameFor('TP 3 : a/b')).toBe('TP 3 - a-b.meriz.json')
    expect(fileNameFor('   ')).toBe('modele.meriz.json')
  })

  it('déduit le nom du document du nom de fichier importé', () => {
    expect(nameFromFileName('universite.meriz.json')).toBe('universite')
    expect(nameFromFileName('modele.JSON')).toBe('modele')
    expect(nameFromFileName('.json')).toBe('Document importé')
  })
})

describe('statut de relecture du dictionnaire', () => {
  const withStatus = (status: unknown) => {
    const file = JSON.parse(serializeModel(state, DEFAULT_MPD_SETTINGS)) as { mcd: { properties: Record<string, unknown>[] } }
    file.mcd.properties[0]!.status = status
    return JSON.stringify(file)
  }

  it('lit un ancien fichier sans statut', () => {
    const parsed = parseModelFile(serializeModel(state, DEFAULT_MPD_SETTINGS))
    expect(parsed.ok && parsed.state.mcd.properties.every((property) => property.status === undefined)).toBe(true)
  })

  it('garde un statut valide à l’aller-retour', () => {
    const parsed = parseModelFile(withStatus('redondance'))
    expect(parsed.ok && parsed.state.mcd.properties[0]!.status).toBe('redondance')
  })

  it('retire un statut inconnu sans refuser le fichier', () => {
    const parsed = parseModelFile(withStatus('douteux'))
    expect(parsed.ok).toBe(true)
    expect(parsed.ok && 'status' in parsed.state.mcd.properties[0]!).toBe(false)
  })
})

describe('disposition de la vue UML dans le fichier', () => {
  const umlLayout = { 'ent-client': { x: 10, y: 20 } }

  it('s’écrit et se relit, sans changer la version', () => {
    const text = serializeModel({ ...state, umlLayout }, DEFAULT_MPD_SETTINGS)
    expect(JSON.parse(text)).toMatchObject({ version: 2, umlLayout })
    const parsed = parseModelFile(text)
    expect(parsed.ok && parsed.state.umlLayout).toEqual(umlLayout)
  })

  it('reste absente quand rien n’a été déplacé, comme dans un fichier d’avant', () => {
    const text = serializeModel({ ...state, umlLayout: {} }, DEFAULT_MPD_SETTINGS)
    expect('umlLayout' in JSON.parse(text)).toBe(false)
    const parsed = parseModelFile(serializeModel(state, DEFAULT_MPD_SETTINGS))
    expect(parsed.ok && 'umlLayout' in parsed.state).toBe(false)
  })

  it('ignore une disposition mal formée sans refuser le fichier', () => {
    const file = JSON.parse(serializeModel(state, DEFAULT_MPD_SETTINGS)) as Record<string, unknown>
    const parsed = parseModelFile(JSON.stringify({ ...file, umlLayout: { 'ent-client': { x: 'a' } } }))
    expect(parsed.ok).toBe(true)
    expect(parsed.ok && 'umlLayout' in parsed.state).toBe(false)
  })
})
