import { describe, expect, it } from 'vitest'
import { outsideDeadZone } from './deadZone'

describe('zone morte du suivi', () => {
  const viewport = { x: 0, y: 0, zoom: 1 }

  it('ne bouge pas tant que le curseur reste au centre', () => {
    expect(outsideDeadZone({ x: 500, y: 300 }, viewport, 1000, 600)).toBe(false)
    expect(outsideDeadZone({ x: 790, y: 470 }, viewport, 1000, 600)).toBe(false)
  })

  it('bouge quand le curseur approche d’un bord', () => {
    expect(outsideDeadZone({ x: 850, y: 300 }, viewport, 1000, 600)).toBe(true)
    expect(outsideDeadZone({ x: 500, y: 50 }, viewport, 1000, 600)).toBe(true)
  })

  it('tient compte du zoom et du déplacement de la vue', () => {
    // Point du modèle (500, 300) à l'écran : 500 × 0,5 − 100 = 150, près du bord gauche.
    expect(outsideDeadZone({ x: 500, y: 300 }, { x: -100, y: 0, zoom: 0.5 }, 1000, 600)).toBe(true)
  })
})
