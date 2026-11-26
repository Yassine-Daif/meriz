/**
 * PDF minimal d'une seule page A4 qui porte une image RGB.
 *
 * Écrit à la main plutôt qu'avec une librairie : le format tient en cinq
 * objets, et la compression sans perte vient du navigateur
 * (CompressionStream « deflate » produit le format zlib que le PDF lit
 * avec /FlateDecode).
 */

/** A4 en points (1 pt = 1/72 de pouce). */
const A4 = { short: 595.28, long: 841.89 }
/** Marge de 10 mm, en points. */
export const PDF_MARGIN = 28.35

export interface PdfImage {
  /** Dimensions en pixels. */
  width: number
  height: number
  /** Pixels RGB (3 octets par pixel), déjà compressés par `deflate`. */
  data: Uint8Array
}

export interface PdfLayout {
  page: { width: number; height: number }
  /** Position et taille de l'image sur la page, en points. */
  image: { x: number; y: number; width: number; height: number }
}

/**
 * Page A4 orientée comme le schéma (paysage s'il est plus large que
 * haut), image centrée et réduite pour tenir dans les marges.
 */
export function pdfLayout(width: number, height: number): PdfLayout {
  const page = width > height ? { width: A4.long, height: A4.short } : { width: A4.short, height: A4.long }
  const scale = Math.min((page.width - 2 * PDF_MARGIN) / width, (page.height - 2 * PDF_MARGIN) / height)
  const imageWidth = width * scale
  const imageHeight = height * scale
  return {
    page,
    image: {
      x: (page.width - imageWidth) / 2,
      y: (page.height - imageHeight) / 2,
      width: imageWidth,
      height: imageHeight,
    },
  }
}

/** Pixels RGBA d'un canvas vers RGB : le PDF n'a pas besoin de la transparence. */
export function rgbaToRgb(rgba: Uint8ClampedArray): Uint8Array {
  const rgb = new Uint8Array((rgba.length / 4) * 3)
  for (let source = 0, target = 0; source < rgba.length; source += 4, target += 3) {
    rgb[target] = rgba[source]!
    rgb[target + 1] = rgba[source + 1]!
    rgb[target + 2] = rgba[source + 2]!
  }
  return rgb
}

/** Compression zlib native du navigateur, celle qu'attend /FlateDecode. */
export async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

const round = (value: number) => Number(value.toFixed(2))

export function buildPdf(image: PdfImage): Uint8Array {
  const { page, image: box } = pdfLayout(image.width, image.height)
  const content = `q ${round(box.width)} 0 0 ${round(box.height)} ${round(box.x)} ${round(box.y)} cm /Im0 Do Q`
  const encoder = new TextEncoder()

  // Chaque objet : un texte, plus un flux binaire éventuel.
  const objects: { head: string; stream?: Uint8Array }[] = [
    { head: '<< /Type /Catalog /Pages 2 0 R >>' },
    { head: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>' },
    {
      head:
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${round(page.width)} ${round(page.height)}] ` +
        '/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>',
    },
    {
      head:
        `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${image.data.length} >>`,
      stream: image.data,
    },
    { head: `<< /Length ${content.length} >>`, stream: encoder.encode(content) },
  ]

  const chunks: Uint8Array[] = []
  let length = 0
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part
    chunks.push(bytes)
    length += bytes.length
  }

  // Le commentaire binaire signale aux outils que le fichier n'est pas du texte.
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')
  const offsets: number[] = []
  objects.forEach((object, index) => {
    offsets.push(length)
    push(`${index + 1} 0 obj\n${object.head}\n`)
    if (object.stream) {
      push('stream\n')
      push(object.stream)
      push('\nendstream\n')
    }
    push('endobj\n')
  })
  const xref = length
  push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`)
  for (const offset of offsets) push(`${String(offset).padStart(10, '0')} 00000 n \n`)
  push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)

  const pdf = new Uint8Array(length)
  let position = 0
  for (const chunk of chunks) {
    pdf.set(chunk, position)
    position += chunk.length
  }
  return pdf
}
