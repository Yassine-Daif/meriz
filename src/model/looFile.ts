/**
 * Lecture brute d'un fichier Looping (.loo) : une sérialisation MFC
 * `CArchive`, en little-endian. Le format n'est pas documenté. Ce lecteur
 * suit le rétro-décodage de Dr1mS/looping-agent (licence MIT), qui couvre
 * les versions 42 à 51 du format. Il ne fait que lire les objets : leur
 * sens Merise est traduit dans `looping.ts`.
 */

export const LOO_MIN_VERSION = 42
export const LOO_MAX_VERSION = 51

const ARC_CLASSES = new Set([
  'CDrawArc', 'CDrawArcCif', 'CDrawArcContrainte', 'CDrawArcHeritage', 'CDrawArcHeritageUML', 'CDrawArcObjetLibre', 'CDrawArcRegle',
])

/** Erreur de lecture, avec un message prêt à montrer. */
export class LooError extends Error {
  readonly reason: LooErrorReason
  readonly detail: string
  constructor(reason: LooErrorReason, detail = '') {
    super(`${reason}${detail ? `: ${detail}` : ''}`)
    this.reason = reason
    this.detail = detail
  }
}

export type LooErrorReason = 'truncated' | 'version' | 'unknown-class' | 'corrupt'

/** Un attribut, ou une ligne de texte : les champs numériques et textuels du `CUnParametre`. */
export interface LooParam {
  name: string
  int: Record<string, number>
  text: Record<string, string>
}

export interface LooLinks {
  t1: number
  t2: number
  t3: number
  prev: number
  next: number
  owner: number
}

export type LooObject =
  | { cls: 'CDrawTexte'; id: number; lines: string[]; params: LooParam[]; links: LooLinks }
  | { cls: 'CDrawEntite' | 'CDrawEntiteUML'; id: number; rect: [number, number, number, number]; links: LooLinks }
  | { cls: 'CDrawRelation'; id: number; centre: [number, number]; size: [number, number]; links: LooLinks }
  | { cls: 'CDrawHeritage'; id: number; links: LooLinks }
  | { cls: 'arc'; arcClass: string; id: number; links: LooLinks }

export interface LooDocument {
  version: number
  objects: LooObject[]
}

class Reader {
  pos = 0
  private readonly view: DataView
  private readonly bytes: Uint8Array
  version = 0

  constructor(bytes: Uint8Array) {
    this.bytes = bytes
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }

  get length() {
    return this.bytes.length
  }

  private need(n: number) {
    if (this.pos + n > this.bytes.length) throw new LooError('truncated')
  }

  u8() {
    this.need(1)
    return this.view.getUint8(this.pos++)
  }

  u16() {
    this.need(2)
    const value = this.view.getUint16(this.pos, true)
    this.pos += 2
    return value
  }

  u32() {
    this.need(4)
    const value = this.view.getUint32(this.pos, true)
    this.pos += 4
    return value
  }

  i32() {
    this.need(4)
    const value = this.view.getInt32(this.pos, true)
    this.pos += 4
    return value
  }

  skip(n: number) {
    this.need(n)
    this.pos += n
  }

  slice(n: number) {
    this.need(n)
    const part = this.bytes.subarray(this.pos, this.pos + n)
    this.pos += n
    return part
  }

  /** `CArchive::ReadCount`. */
  count() {
    const n = this.u16()
    return n === 0xffff ? this.u32() : n
  }

  /** `CString` : longueur sur 1, 2 ou 4 octets, Unicode si marqué `FF FE FF`. */
  string(): string {
    let unicode = false
    let n = this.u8()
    if (n === 0xff) {
      n = this.u16()
      if (n === 0xfffe) {
        unicode = true
        n = this.u8()
        if (n === 0xff) {
          n = this.u16()
          if (n === 0xffff) n = this.u32()
        }
      } else if (n === 0xffff) n = this.u32()
    }
    return unicode ? new TextDecoder('utf-16le').decode(this.slice(2 * n)) : new TextDecoder('windows-1252').decode(this.slice(n))
  }

  ints(target: Record<string, number>, keys: readonly string[]) {
    for (const key of keys) target[key] = this.i32()
  }

  strings(target: Record<string, string>, keys: readonly string[]) {
    for (const key of keys) target[key] = this.string()
  }
}

/** `CDrawObj::Serialize` : renvoie l'identifiant de l'objet. */
function readDrawObj(r: Reader): number {
  r.i32()
  r.skip(6 * 2 + 3 * (16 + 12))
  const id = r.i32()
  r.skip(5 * 4 + 3 * 2 + 3 * 12)
  if (r.version >= 0x2d) r.i32()
  return id
}

function readParam(r: Reader): LooParam {
  const int: Record<string, number> = {}
  const text: Record<string, string> = {}
  int.i_08 = r.i32()
  const name = r.string()
  r.ints(int, ['i_20', 'i_24', 'i_28'])
  r.strings(text, ['s_48', 's_50', 's_58'])
  int.i_60 = r.i32()
  r.strings(text, ['s_18', 's_118', 's_138'])
  r.ints(int, ['i_140', 'i_144', 'i_14c', 'i_148', 'i_2c', 'i_30', 'i_34', 'i_38', 'i_84', 'i_88', 'i_8c', 'i_90'])
  text.s_98 = r.string()
  r.skip(8 + 4)
  // Deux COleDateTime : un statut et un double.
  r.skip(2 * (4 + 8))
  r.ints(int, ['i_d0', 'i_64', 'i_68', 'i_6c', 'i_70', 'i_74', 'i_78', 'i_7c', 'i_80', 'i_d4', 'i_d8'])
  r.strings(text, ['s_e0', 's_e8', 's_f0'])
  if (r.version >= 0x11) r.i32()
  if (r.version > 0x11) r.i32()
  if (r.version >= 0x1f) r.i32()
  r.strings(text, ['s_f8', 's_100'])
  r.skip(4 * 4)
  r.strings(text, ['s_120', 's_40'])
  int.i_128 = r.i32()
  return { name, int, text }
}

function stringList(r: Reader): string[] {
  const n = r.count()
  return Array.from({ length: n }, () => r.string())
}

/** Un objet avant la passe des liens. */
type Body = LooObject extends infer O ? (O extends LooObject ? Omit<O, 'links'> : never) : never

function readObject(r: Reader, cls: string): Body {
  const id = readDrawObj(r)
  if (cls === 'CDrawTexte') {
    r.skip(8)
    const lines = stringList(r)
    stringList(r)
    r.i32()
    r.string()
    if (r.version > 0x29) r.skip(12)
    r.skip(100 + 92 + 100 + 92 + 2)
    const n = r.i32()
    if (n < 0 || n > r.length) throw new LooError('corrupt')
    return { cls, id, lines, params: Array.from({ length: n }, () => readParam(r)) }
  }
  if (cls === 'CDrawEntite' || cls === 'CDrawEntiteUML') {
    r.u16()
    return { cls, id, rect: [r.i32(), r.i32(), r.i32(), r.i32()] }
  }
  if (cls === 'CDrawRelation') {
    const centre: [number, number] = [r.i32(), r.i32()]
    r.skip(8)
    const size: [number, number] = [r.i32(), r.i32()]
    r.skip(16)
    r.string()
    return { cls, id, centre, size }
  }
  if (cls === 'CDrawHeritage') {
    r.skip(2 + 16 + 16)
    if (r.version > 0x32) r.i32()
    return { cls, id }
  }
  if (ARC_CLASSES.has(cls)) {
    r.skip(12)
    r.string()
    return { cls: 'arc', arcClass: cls, id }
  }
  throw new LooError('unknown-class', cls)
}

/** Lit un fichier .loo. Lève une `LooError` si le fichier sort de ce que l'on sait lire. */
export function parseLooFile(bytes: Uint8Array): LooDocument {
  // Plus court que l'en-tête : ce n'est pas un .loo, même tronqué.
  if (bytes.length < 24 + 0x88c + 16) throw new LooError('corrupt')
  const r = new Reader(bytes)
  // En-tête : champs fixes, puis le bloc de réglages qui commence par la version.
  r.skip(8 + 4 + 4 + 2 + 2 + 4)
  const settings = r.slice(0x88c)
  const version = new DataView(settings.buffer, settings.byteOffset, 4).getInt32(0, true)
  // Hors de 1 à 200, ce n'est pas un numéro de version : le fichier n'est pas un .loo.
  if (version < 1 || version > 200) throw new LooError('corrupt')
  if (version < LOO_MIN_VERSION || version > LOO_MAX_VERSION) throw new LooError('version', String(version))
  r.version = version
  r.skip(16)
  if (version > 0x1c) r.u16()
  if (version > 0x30) r.string()

  const classes = new Map<number, string>()
  let mapCount = 1
  const readTag = (): string | null => {
    const tag = r.u16()
    let isClass: boolean
    let index: number
    if (tag === 0x7fff) {
      const big = r.u32()
      isClass = (big & 0x80000000) !== 0
      index = big & 0x7fffffff
    } else if (tag === 0xffff) {
      r.u16()
      const length = r.u16()
      const name = new TextDecoder('ascii').decode(r.slice(length))
      classes.set(mapCount, name)
      mapCount += 2
      return name
    } else {
      isClass = (tag & 0x8000) !== 0
      index = tag & 0x7fff
    }
    if (!isClass) {
      if (index === 0) return null
      throw new LooError('corrupt')
    }
    const name = classes.get(index)
    if (name === undefined) throw new LooError('corrupt')
    mapCount += 1
    return name
  }

  // Vues d'urbanisation.
  if (version > 0x2b) {
    const n = r.count()
    for (let i = 0; i < n; i++) {
      if (readTag() !== 'CUneVueUrbanisme') throw new LooError('corrupt')
      r.i32()
      r.string()
    }
  }
  // Chaînes de réglages SQL.
  const strings = 33 + (version > 0x12 ? 54 : 0) + (version > 0x23 ? 2 : 0)
  for (let i = 0; i < strings; i++) r.string()

  const n = r.count()
  const bodies: { cls: string; body: Body }[] = []
  for (let i = 0; i < n; i++) {
    const cls = readTag()
    if (cls === null) throw new LooError('corrupt')
    bodies.push({ cls, body: readObject(r, cls) })
  }
  // Seconde passe : les liens entre objets, par identifiant.
  const objects = bodies.map(({ cls, body }) => {
    const links: LooLinks = { t1: r.i32(), t2: r.i32(), t3: r.i32(), prev: r.i32(), next: r.i32(), owner: r.i32() }
    if (ARC_CLASSES.has(cls)) r.skip(2 + 8 + 4)
    return { ...body, links } as LooObject
  })
  if (r.pos !== r.length) throw new LooError('corrupt')
  return { version, objects }
}
