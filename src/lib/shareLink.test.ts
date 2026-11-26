import { compressToEncodedURIComponent } from 'lz-string'
import { describe, expect, it } from 'vitest'
import type { Mcd } from '../model/mcd'
import type { McdEditorState } from '../model/mcdReducer'
import { DEFAULT_MPD_SETTINGS } from '../model/mpd'
import { commandeLignes } from '../model/testFixtures'
import { buildShareLink, readShareLink, SHARE_LINK_LIMIT, SHARE_LINK_WARNING, urlWithoutShare } from './shareLink'

const BASE = 'https://meriz.example/app/'
const state: McdEditorState = {
  mcd: commandeLignes,
  layout: { 'ent-commande': { x: 40, y: 60 }, 'ent-ligne': { x: 560.5, y: 60 }, 'leg-contenir-ligne': { x: 300, y: 90 } },
}

function linkOf(value: McdEditorState): string {
  const result = buildShareLink(BASE, value, { ...DEFAULT_MPD_SETTINGS, dialect: 'postgresql' }, 'Commandes')
  if (!result.ok) throw new Error('lien refusé')
  return result.url
}

/** Un modèle de n entités, chacune avec une propriété au nom aléatoire. */
function bigModel(count: number): McdEditorState {
  const mcd: Mcd = { properties: [], entities: [], associations: [] }
  const layout: McdEditorState['layout'] = {}
  for (let i = 0; i < count; i++) {
    const id = `ent-${i}-${Math.random().toString(36).slice(2)}`
    const propertyId = `prop-${i}-${Math.random().toString(36).slice(2)}`
    mcd.properties.push({ id: propertyId, name: `p${Math.random().toString(36).slice(2)}`, type: 'texte' })
    mcd.entities.push({ id, name: `E${Math.random().toString(36).slice(2)}`, attributes: [{ propertyId, isIdentifier: true }] })
    layout[id] = { x: Math.random() * 5000, y: Math.random() * 5000 }
  }
  return { mcd, layout }
}

describe('lien de partage', () => {
  it('rend le modèle, ses positions, ses réglages et son nom sans perte', () => {
    const url = linkOf(state)
    expect(url.startsWith(`${BASE}#partage=v1.`)).toBe(true)
    const read = readShareLink(url)
    expect(read).toMatchObject({ ok: true, state, name: 'Commandes', mpdSettings: { dialect: 'postgresql' } })
  })

  it("remplace un fragment déjà présent dans l'adresse de base", () => {
    const result = buildShareLink(`${BASE}#ancien`, state, DEFAULT_MPD_SETTINGS, 'x')
    expect(result.ok && result.url.split('#')).toHaveLength(2)
  })

  it("ignore une adresse qui n'est pas un lien de partage", () => {
    expect(readShareLink(BASE)).toBeNull()
    expect(readShareLink(`${BASE}#contenu`)).toBeNull()
  })

  it('refuse proprement un préfixe inconnu, un lien tronqué, un contenu invalide', () => {
    const url = linkOf(state)
    const cases = [
      `${BASE}#partage=v2.abc`,
      url.slice(0, Math.floor(url.length / 2)),
      `${BASE}#partage=v1.`,
      `${BASE}#partage=v1.${compressToEncodedURIComponent('pas du json')}`,
      `${BASE}#partage=v1.${compressToEncodedURIComponent(JSON.stringify({ format: 'meriz-mcd', version: 99 }))}`,
      `${BASE}#partage=v1.${compressToEncodedURIComponent(JSON.stringify({ format: 'meriz-mcd', version: 3, mcd: { entities: 'x' } }))}`,
    ]
    for (const bad of cases) {
      const read = readShareLink(bad)
      expect(read?.ok).toBe(false)
      expect(read && !read.ok && read.error.length).toBeGreaterThan(0)
    }
  })

  it('signale un lien long et refuse un modèle trop lourd', () => {
    const medium = buildShareLink(BASE, bigModel(150), DEFAULT_MPD_SETTINGS, 'moyen')
    expect(medium.ok && medium.long).toBe(true)
    expect(medium.ok && medium.url.length).toBeGreaterThan(SHARE_LINK_WARNING)

    const heavy = buildShareLink(BASE, bigModel(1500), DEFAULT_MPD_SETTINGS, 'lourd')
    expect(heavy.ok).toBe(false)
    expect(!heavy.ok && heavy.length).toBeGreaterThan(SHARE_LINK_LIMIT)
  })

  it("retire le fragment de partage et garde le reste de l'adresse", () => {
    expect(urlWithoutShare(`${BASE}?lang=en#partage=v1.abc`)).toBe(`${BASE}?lang=en`)
    expect(urlWithoutShare(`${BASE}#contenu`)).toBe(`${BASE}#contenu`)
  })
})
