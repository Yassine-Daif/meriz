import type { CollabCursor } from '../model/collabProvider'

/** Aller une fois vers quelqu'un, ou garder la vue sur lui. */
export interface PresenceFocus {
  userId: number
  mode: 'go' | 'follow'
  /** Change à chaque demande : deux clics sur « Aller à » recentrent deux fois. */
  nonce: number
}

/**
 * Marge de la zone morte, en part de la largeur et de la hauteur. Tant
 * que le curseur suivi reste dans le rectangle central, la vue ne bouge
 * pas : comme une caméra de jeu, elle ne tremble pas à chaque geste.
 */
export const DEAD_ZONE_MARGIN = 0.2

/** Le point sort-il du rectangle central de la vue ? */
export function outsideDeadZone(point: CollabCursor, viewport: { x: number; y: number; zoom: number }, width: number, height: number): boolean {
  const x = point.x * viewport.zoom + viewport.x
  const y = point.y * viewport.zoom + viewport.y
  return x < width * DEAD_ZONE_MARGIN || x > width * (1 - DEAD_ZONE_MARGIN)
    || y < height * DEAD_ZONE_MARGIN || y > height * (1 - DEAD_ZONE_MARGIN)
}
