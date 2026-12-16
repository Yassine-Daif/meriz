import { describe, expect, it } from 'vitest'
import { buildPdf, deflate, PDF_MARGIN, pdfLayout, rgbaToRgb } from './pdf'

const latin1 = (bytes: Uint8Array) => Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')

async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

describe('pdfLayout', () => {
  it('oriente la page A4 comme le schéma', () => {
    expect(pdfLayout(2000, 1000).page).toEqual({ width: 841.89, height: 595.28 })
    expect(pdfLayout(1000, 2000).page).toEqual({ width: 595.28, height: 841.89 })
  })

  it("centre l'image, garde ses proportions et respecte les marges", () => {
    for (const [width, height] of [[3000, 400], [400, 3000], [1000, 700]] as const) {
      const { page, image } = pdfLayout(width, height)
      expect(image.width / image.height).toBeCloseTo(width / height)
      expect(image.x).toBeGreaterThanOrEqual(PDF_MARGIN - 0.01)
      expect(image.y).toBeGreaterThanOrEqual(PDF_MARGIN - 0.01)
      expect(image.x + image.width).toBeLessThanOrEqual(page.width - PDF_MARGIN + 0.01)
      expect(image.y + image.height).toBeLessThanOrEqual(page.height - PDF_MARGIN + 0.01)
      expect(image.x * 2 + image.width).toBeCloseTo(page.width)
    }
  })
})

describe('buildPdf', () => {
  const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0, 10, 20, 30, 255])

  it('retire la transparence des pixels', () => {
    expect(Array.from(rgbaToRgb(rgba))).toEqual([255, 0, 0, 0, 255, 0, 0, 0, 255, 10, 20, 30])
  })

  it('écrit un PDF dont la table xref pointe sur chaque objet', async () => {
    const data = await deflate(rgbaToRgb(rgba))
    const pdf = buildPdf({ width: 2, height: 2, data })
    const text = latin1(pdf)
    expect(text.startsWith('%PDF-1.4\n')).toBe(true)
    expect(text.endsWith('%%EOF\n')).toBe(true)

    const startxref = Number(/startxref\n(\d+)\n/.exec(text)?.[1])
    expect(text.slice(startxref, startxref + 4)).toBe('xref')
    const offsets = [...text.slice(startxref).matchAll(/(\d{10}) 00000 n /g)].map((match) => Number(match[1]))
    expect(offsets).toHaveLength(5)
    offsets.forEach((offset, index) => expect(text.slice(offset).startsWith(`${index + 1} 0 obj`)).toBe(true))
  })

  it("embarque l'image compressée sans perte, avec sa longueur exacte", async () => {
    const rgb = rgbaToRgb(rgba)
    const data = await deflate(rgb)
    const text = latin1(buildPdf({ width: 2, height: 2, data }))
    expect(text).toContain(`/Width 2 /Height 2 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${data.length}`)
    const start = text.indexOf('stream\n', text.indexOf('/Subtype /Image')) + 'stream\n'.length
    const embedded = Uint8Array.from(text.slice(start, start + data.length), (char) => char.charCodeAt(0))
    expect(Array.from(await inflate(embedded))).toEqual(Array.from(rgb))
    expect(text.slice(start + data.length, start + data.length + 11)).toBe('\nendstream\n')
  })
})
