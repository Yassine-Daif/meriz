import { getNodesBounds, getViewportForBounds } from '@xyflow/react'
import type { Node } from '@xyflow/react'
import { toCanvas, toPng, toSvg } from 'html-to-image'
import { buildPdf, deflate, PDF_MARGIN, rgbaToRgb } from './pdf'
import { standaloneSvg } from './standaloneSvg'

// Plafond de dimensions pour ne pas produire un canvas démesuré.
const MAX_DIMENSION = 4096
const PADDING = 0.1

type Options = NonNullable<Parameters<typeof toPng>[1]>
/** Côté le plus long de la capture PDF : ~300 dpi sur une page A4. */
const PDF_TARGET_PIXELS = Math.round(((841.89 - 2 * PDF_MARGIN) / 72) * 300)
const PDF_MAX_PIXELS = 6000

/** Fond de la zone de dessin du thème courant : ce qu'on voit est ce qu'on exporte. */
function canvasBackground(): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--c-canvas').trim()
  return value === '' ? '#ffffff' : value
}

/**
 * Réglages communs aux trois formats, selon la méthode recommandée par
 * React Flow : boîte englobante de tous les nœuds, viewport ajusté à ces
 * dimensions, capture de l'élément du viewport. Le schéma entier est
 * exporté, pas seulement la partie visible.
 */
function captureOptions(nodes: Node[], pixelRatio: number): Options & { width: number; height: number } {
  const bounds = getNodesBounds(nodes)
  const scale = Math.min(1, MAX_DIMENSION / bounds.width, MAX_DIMENSION / bounds.height)
  const width = Math.max(1, Math.round(bounds.width * scale))
  const height = Math.max(1, Math.round(bounds.height * scale))
  const viewport = getViewportForBounds(bounds, width, height, 0.05, 1, PADDING)

  return {
    backgroundColor: canvasBackground(),
    width,
    height,
    pixelRatio,
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
    },
    /*
     * N'appartiennent pas au schéma : la grille de fond, les ronds de
     * liaison avec le calque de lâcher, et le calque de présence. Ce sont
     * des poignées d'édition ; les curseurs et les tracés des autres
     * participants, eux, n'ont rien à faire dans une image enregistrée.
     */
    filter: (domNode) =>
      !domNode.classList?.contains('react-flow__background') &&
      !domNode.classList?.contains('react-flow__handle') &&
      !domNode.classList?.contains('react-flow__viewport-portal'),
  }
}

export async function exportToPng(nodes: Node[], viewportElement: HTMLElement): Promise<Blob> {
  const dataUrl = await toPng(viewportElement, captureOptions(nodes, 2))
  return (await fetch(dataUrl)).blob()
}

/**
 * SVG du schéma. Limite connue : html-to-image place le HTML des nœuds
 * dans un <foreignObject>. Le fichier s'affiche fidèlement et sans perte
 * à tout zoom dans un navigateur, mais Inkscape ou Illustrator ne le
 * voient pas comme des formes éditables.
 */
export async function exportToSvg(nodes: Node[], viewportElement: HTMLElement): Promise<Blob> {
  const options = captureOptions(nodes, 1)
  const svg = await (await fetch(await toSvg(viewportElement, options))).text()
  const theme = getComputedStyle(document.documentElement)
  const text = standaloneSvg(svg, (name) => theme.getPropertyValue(name), options.backgroundColor ?? '#ffffff')
  return new Blob([text], { type: 'image/svg+xml' })
}

/** Attend que le navigateur ait recalculé les styles et repeint. */
function nextPaint(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
}

/**
 * PDF d'une page A4 pour l'impression : le schéma est capturé en thème
 * clair à environ 300 dpi, puis compressé sans perte. Le texte n'y est
 * pas sélectionnable. Le thème de l'écran est rendu juste après.
 */
export async function exportToPdf(nodes: Node[], viewportElement: HTMLElement): Promise<Blob> {
  const root = document.documentElement
  const previousTheme = root.dataset.theme
  root.dataset.theme = 'light'
  try {
    await nextPaint()
    const options = captureOptions(nodes, 1)
    const longest = Math.max(options.width, options.height)
    const pixelRatio = Math.min(PDF_MAX_PIXELS / longest, Math.max(1, PDF_TARGET_PIXELS / longest))
    const canvas = await toCanvas(viewportElement, { ...options, pixelRatio })
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas 2d indisponible')
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    const data = await deflate(rgbaToRgb(pixels))
    return new Blob([buildPdf({ width: canvas.width, height: canvas.height, data }) as BlobPart], { type: 'application/pdf' })
  } finally {
    if (previousTheme === undefined) delete root.dataset.theme
    else root.dataset.theme = previousTheme
  }
}
