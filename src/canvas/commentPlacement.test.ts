import { describe, expect, it } from 'vitest'
import { anchorAt, movedPins, pinPosition, placeCard } from './commentPlacement'
import type { Comment } from '../lib/commentsApi'

const layout = { ent: { x: 100, y: 50 } }

describe('bulles accrochées à un objet', () => {
  it('suit l’objet quand il existe', () => {
    expect(pinPosition({ position: { x: 0, y: 0 }, anchor: { id: 'ent', dx: 10, dy: -5 } }, layout)).toEqual({ x: 110, y: 45 })
  })

  it('retombe sur la dernière position absolue si l’objet a disparu', () => {
    expect(pinPosition({ position: { x: 7, y: 8 }, anchor: { id: 'parti', dx: 10, dy: -5 } }, layout)).toEqual({ x: 7, y: 8 })
  })

  it('reste libre sans ancre', () => {
    expect(pinPosition({ position: { x: 7, y: 8 } }, layout)).toEqual({ x: 7, y: 8 })
    expect(pinPosition({ position: null, anchor: null }, layout)).toBeNull()
  })

  it('accroche un clic posé sur un objet connu, et seulement lui', () => {
    expect(anchorAt({ x: 130, y: 70 }, 'ent', layout)).toEqual({ id: 'ent', dx: 30, dy: 20 })
    expect(anchorAt({ x: 130, y: 70 }, null, layout)).toBeNull()
    expect(anchorAt({ x: 130, y: 70 }, 'inconnu', layout)).toBeNull()
    expect(anchorAt({ x: 130, y: 70 }, 'a:b', { 'a:b': { x: 0, y: 0 } })).toBeNull()
  })

  it('recalcule la position absolue des bulles d’un objet déplacé', () => {
    const comments = [
      { id: 'c1', anchor: { id: 'ent', dx: 5, dy: 5 } },
      { id: 'c2', anchor: { id: 'autre', dx: 0, dy: 0 } },
      { id: 'c3', anchor: null },
    ] as Comment[]
    expect(movedPins(comments, [{ id: 'ent', position: { x: 300, y: 200 } }])).toEqual([{ id: 'c1', position: { x: 305, y: 205 } }])
  })
})

describe('place d’une carte près de sa pastille', () => {
  const pane = { width: 1000, height: 600 }
  const card = { width: 300, height: 200 }

  it('s’ouvre à droite quand elle tient', () => {
    expect(placeCard({ x: 100, y: 300 }, card, pane)).toEqual({ left: 132, top: 200 })
  })

  it('passe à gauche près du bord droit', () => {
    expect(placeCard({ x: 900, y: 300 }, card, pane)).toEqual({ left: 568, top: 200 })
  })

  it('reste dans la zone en haut et en bas', () => {
    expect(placeCard({ x: 100, y: 10 }, card, pane).top).toBe(8)
    expect(placeCard({ x: 100, y: 590 }, card, pane).top).toBe(392)
  })

  it('colle au bord gauche quand la zone est plus étroite que la carte', () => {
    expect(placeCard({ x: 100, y: 100 }, card, { width: 250, height: 150 })).toEqual({ left: 8, top: 8 })
  })
})
