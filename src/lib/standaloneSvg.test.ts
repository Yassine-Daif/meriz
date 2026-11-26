import { describe, expect, it } from 'vitest'
import { standaloneSvg } from './standaloneSvg'

describe('standaloneSvg', () => {
  const theme: Record<string, string> = { '--c-line-strong': ' #8a8170', '--c-canvas': '#fcfaf5' }
  const resolve = (name: string) => theme[name] ?? ''

  it('remplace les variables du thème par leur valeur', () => {
    const svg = '<svg width="10"><path stroke="var(--c-canvas)" style="stroke: var(--c-line-strong)"/></svg>'
    expect(standaloneSvg(svg, resolve, '#fff')).toContain('<path stroke="#fcfaf5" style="stroke: #8a8170"/>')
  })

  it('garde une variable inconnue telle quelle', () => {
    expect(standaloneSvg('<svg><path fill="var(--inconnue)"/></svg>', resolve, '#fff')).toContain('var(--inconnue)')
  })

  it('pose le fond sous tout le dessin, juste après la balise svg', () => {
    expect(standaloneSvg('<svg width="10" height="5"><g/></svg>', resolve, '#fcfaf5')).toBe(
      '<svg width="10" height="5"><rect width="100%" height="100%" fill="#fcfaf5"/><g/></svg>',
    )
  })
})
