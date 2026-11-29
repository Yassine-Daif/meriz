import { ANCHOR_ID } from '../lib/commentsApi'
import type { Comment, CommentAnchor, CommentPosition } from '../lib/commentsApi'
import type { McdLayout } from '../model/layout'

/**
 * Où dessiner une bulle : sur son objet s'il existe encore, sinon à sa
 * dernière position absolue.
 */
export function pinPosition(comment: Pick<Comment, 'position' | 'anchor'>, layout: McdLayout): CommentPosition | null {
  const anchor = comment.anchor
  const origin = anchor ? layout[anchor.id] : undefined
  if (anchor && origin) return { x: origin.x + anchor.dx, y: origin.y + anchor.dy }
  return comment.position
}

/** L'ancre d'un clic posé sur un objet, ou null dans le vide. */
export function anchorAt(point: CommentPosition, nodeId: string | null, layout: McdLayout): CommentAnchor | null {
  if (nodeId === null || !ANCHOR_ID.test(nodeId)) return null
  const origin = layout[nodeId]
  if (!origin) return null
  return { id: nodeId, dx: point.x - origin.x, dy: point.y - origin.y }
}

/**
 * Bulles à recaler après le déplacement d'objets : leur nouvelle position
 * absolue, pour les clients qui ne lisent pas l'ancre.
 */
export function movedPins(comments: Comment[], moves: { id: string; position: CommentPosition }[]): { id: string; position: CommentPosition }[] {
  const moved = new Map(moves.map((move) => [move.id, move.position]))
  return comments.flatMap((comment) => {
    const origin = comment.anchor ? moved.get(comment.anchor.id) : undefined
    if (!comment.anchor || !origin) return []
    return [{ id: comment.id, position: { x: origin.x + comment.anchor.dx, y: origin.y + comment.anchor.dy } }]
  })
}

/** Écart entre le centre de la pastille et la carte : la demi-pastille,
 * son compteur de réponses et un peu d'air. */
const GAP = 32
/** Marge gardée avec les bords de la zone de dessin. */
const EDGE = 8

/**
 * Place une carte (aperçu, bulle, saisie) près d'une pastille, en pixels
 * de la zone : à droite si elle tient, sinon à gauche, et toujours
 * rabattue dans la zone.
 */
export function placeCard(
  pin: { x: number; y: number },
  card: { width: number; height: number },
  pane: { width: number; height: number },
): { left: number; top: number } {
  const right = pin.x + GAP
  const left = right + card.width <= pane.width - EDGE ? right : pin.x - GAP - card.width
  const top = pin.y - card.height / 2
  return {
    left: clamp(left, EDGE, pane.width - card.width - EDGE),
    top: clamp(top, EDGE, pane.height - card.height - EDGE),
  }
}

function clamp(value: number, min: number, max: number): number {
  // Zone plus petite que la carte : on colle au bord de départ.
  return Math.max(min, Math.min(value, Math.max(min, max)))
}

/** Largeurs des cartes, en pixels : elles servent aussi à les placer. */
export const PREVIEW_WIDTH = 264
export const BUBBLE_WIDTH = 320
export const COMPOSER_WIDTH = 288
