import { t } from '../i18n/runtime'
import type { McdLayout } from './layout'
import type { Association, Cardinality, Entity, Leg, PropertyRef, SpecializationCoverage, SpecializationDisjunction } from './mcd'
import { ASSOCIATION_SIZE, inventRoles, ProposalBuilder } from './proposal'
import type { ModelProposal } from './proposal'
import { readSqlType } from './sqlImport'

/**
 * Lecture d'un MCD écrit en Mocodo (licence MIT, mocodo.net) : une ligne
 * par entité ou association, des pattes « 0N ENTITÉ », l'héritage
 * « /XT\ MÈRE <- FILLES » et les contraintes « (CIF) ». La mise en page
 * fine (flèches, agrégats) n'est pas traduite. Le résultat est une
 * proposition, jamais une exception.
 */

type Issue =
  | 'no-type' | 'unknown-type' | 'renamed' | 'phantom' | 'df' | 'cardinality' | 'arrow' | 'aggregate'
  | 'association-identifier' | 'child-identifier' | 'single-child' | 'discriminator' | 'cif' | 'constraint'
  | 'unreadable' | 'role' | 'duplicate'

function issueText(issue: Issue, items: string): string {
  switch (issue) {
    case 'no-type': return t("Attributs sans type, lus comme du texte : {0}.", [items])
    case 'unknown-type': return t("Types inconnus, lus comme du texte : {0}.", [items])
    case 'renamed': return t("Attributs renommés, car le dictionnaire veut des noms uniques : {0}.", [items])
    case 'phantom': return t("Entités citées sans être définies, créées avec un identifiant à revoir : {0}.", [items])
    case 'df': return t("Dépendances fonctionnelles (DF), devenues des associations à renommer par un verbe : {0}.", [items])
    case 'cardinality': return t("Cardinalités que Meriz ne connaît pas, mises à (0,n) : {0}.", [items])
    case 'arrow': return t("Flèches de pattes ignorées : {0}.", [items])
    case 'aggregate': return t("Agrégats ignorés, lus comme des pattes ordinaires : {0}.", [items])
    case 'association-identifier': return t("Attributs d'association marqués identifiants, gardés en attributs simples : {0}.", [items])
    case 'child-identifier': return t("Identifiants d'entités filles retirés, une fille hérite de l'identifiant de sa mère : {0}.", [items])
    case 'single-child': return t("Spécialisations à une seule fille, passées en partielle avec recouvrement : {0}.", [items])
    case 'discriminator': return t("Attributs discriminants ignorés : {0}.", [items])
    case 'cif': return t("CIF illisibles, ignorées : {0}.", [items])
    case 'constraint': return t("Contraintes sans équivalent dans Meriz, ignorées : {0}.", [items])
    case 'unreadable': return t("Lignes illisibles, passées : {0}.", [items])
    case 'role': return t("Rôles inventés pour des liens réflexifs : {0}.", [items])
    case 'duplicate': return t("Noms en double, numérotés : {0}.", [items])
  }
}

const CARDINALITIES: Record<string, Cardinality> = {
  '01': { min: 0, max: 1 },
  '11': { min: 1, max: 1 },
  '0N': { min: 0, max: 'n' },
  '1N': { min: 1, max: 'n' },
}

/** Découpe aux virgules qui ne sont ni entre crochets ni entre parenthèses. */
function splitTopLevel(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (const char of text) {
    if (char === '[' || char === '(') depth++
    if ((char === ']' || char === ')') && depth > 0) depth--
    if (char === ',' && depth === 0) {
      parts.push(current)
      current = ''
    } else current += char
  }
  parts.push(current)
  return parts.map((part) => part.trim()).filter(Boolean)
}

/** Position du premier « : » hors crochets et parenthèses, ou -1. */
function topLevelColon(text: string): number {
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '[' || char === '(') depth++
    else if ((char === ']' || char === ')') && depth > 0) depth--
    else if (char === ':' && depth === 0) return i
  }
  return -1
}

interface RawAttribute {
  name: string
  type?: string
  underscored: boolean
}

function readAttribute(text: string): RawAttribute | null {
  const match = text.match(/^(_?)([^[\]]*?)\s*(?:\[([^\]]*)\])?\s*$/)
  const name = match?.[2]?.trim()
  if (!match || !name) return null
  const type = match[3]?.trim()
  return { name, underscored: match[1] === '_', ...(type ? { type } : {}) }
}

interface RawLeg {
  card: string
  prefix: string
  arrow: string
  role?: string
  entity: string
}

const LEG = /^([_/]?)([0-9A-Za-z]{2})([<>]?)\s+(?:\[([^\]]*)\]\s*)?(\S.*)$/

interface Box {
  row: number
  column: number
}

type Line =
  | ({ kind: 'entity'; name: string; attributes: RawAttribute[] } & Box)
  | ({ kind: 'association'; name: string; legs: RawLeg[]; attributes: RawAttribute[] } & Box)
  | ({ kind: 'inheritance'; flags: string; parent: string; children: string[]; discriminators: string[] } & Box)
  | { kind: 'constraint'; label: string; items: { arrow: string; name: string }[]; text: string }

function readLines(text: string, unreadable: (line: string) => void): Line[] {
  const lines: Line[] = []
  let row = 0
  let column = 0
  let rowHasContent = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (line.startsWith('%')) continue
    if (!line) {
      if (rowHasContent) row++
      column = 0
      rowHasContent = false
      continue
    }
    // Ressorts de mise en page : chaque « : » occupe une case.
    if (/^:+$/.test(line)) {
      column += line.length
      rowHasContent = true
      continue
    }
    const box = { row, column }
    const constraint = line.match(/^\(([^)]*)\)\s*(.*)$/)
    if (constraint) {
      const body = constraint[2]!
      const colon = topLevelColon(body)
      const items = splitTopLevel(colon < 0 ? body : body.slice(0, colon)).map((item) => {
        const match = item.match(/^(->|<-|--|\.\.)?\s*(.+)$/)!
        return { arrow: match[1] ?? '', name: match[2]!.trim() }
      })
      lines.push({ kind: 'constraint', label: constraint[1]!.trim(), items, text: line })
      continue
    }
    const inheritance = line.match(/^\/([A-Za-z]*)\\\s*(.*)$/)
    if (inheritance) {
      const body = inheritance[2]!
      const colon = topLevelColon(body)
      const head = colon < 0 ? body : body.slice(0, colon)
      const parts = head.match(/^([^<>=-]+?)\s*(<-|->|<=|=>)\s*(.+)$/)
      if (!parts) {
        unreadable(line)
        continue
      }
      lines.push({
        kind: 'inheritance', ...box, flags: inheritance[1]!.toUpperCase(), parent: parts[1]!.trim(), children: splitTopLevel(parts[3]!),
        discriminators: colon < 0 ? [] : splitTopLevel(body.slice(colon + 1)),
      })
      column++
      rowHasContent = true
      continue
    }
    const colon = topLevelColon(line)
    const head = colon < 0 ? line : line.slice(0, colon)
    const attributes = colon < 0 ? [] : splitTopLevel(line.slice(colon + 1)).map(readAttribute).filter((a): a is RawAttribute => a !== null)
    const [name, ...rest] = splitTopLevel(head)
    if (!name) {
      unreadable(line)
      continue
    }
    if (rest.length === 0) {
      if (colon < 0) {
        unreadable(line)
        continue
      }
      lines.push({ kind: 'entity', ...box, name, attributes })
    } else {
      const legs: RawLeg[] = []
      for (const part of rest) {
        const match = part.match(LEG)
        if (!match) {
          unreadable(`${name}, ${part}`)
          continue
        }
        legs.push({ prefix: match[1]!, card: match[2]!.toUpperCase(), arrow: match[3]!, entity: match[5]!.trim(), ...(match[4]?.trim() ? { role: match[4].trim() } : {}) })
      }
      if (legs.length === 0) {
        unreadable(line)
        continue
      }
      lines.push({ kind: 'association', ...box, name, legs, attributes })
    }
    column++
    rowHasContent = true
  }
  return lines
}

/** Écart entre deux cases de la grille de Mocodo. */
const COLUMN_WIDTH = 240
const ROW_HEIGHT = 220

export function mocodoToMcd(text: string): ModelProposal {
  const builder = new ProposalBuilder<Issue>('mysql')
  const mcd = builder.mcd
  const layout: McdLayout = {}
  const lines = readLines(text, (line) => builder.flag('unreadable', `« ${line.length > 40 ? `${line.slice(0, 40)}…` : line} »`))
  const place = (id: string, box: Box, isAssociation = false) => {
    layout[id] = {
      x: 80 + box.column * COLUMN_WIDTH + (isAssociation ? 20 : 0),
      y: 80 + box.row * ROW_HEIGHT + (isAssociation ? 40 - ASSOCIATION_SIZE.height / 2 : 0),
    }
  }

  const attributes = (raw: RawAttribute[], owner: string, kind: 'entity' | 'association'): PropertyRef[] =>
    raw.map((attribute, i) => {
      let spec = null
      if (attribute.type === undefined) builder.flag('no-type', `${owner}.${attribute.name}`)
      else {
        spec = readSqlType(attribute.type)
        if (!spec) builder.flag('unknown-type', `${owner}.${attribute.name} (${attribute.type})`)
      }
      const property = builder.addProperty(attribute.name, owner, spec)
      if (property.name !== attribute.name) builder.flag('renamed', `${owner}.${attribute.name} → ${property.name}`)
      // Mocodo : le premier attribut est l'identifiant, « _ » inverse ce choix.
      const isIdentifier = kind === 'entity' && (i === 0) !== attribute.underscored
      if (kind === 'association' && attribute.underscored) builder.flag('association-identifier', `${owner}.${attribute.name}`)
      return { propertyId: property.id, isIdentifier }
    })

  /* Entités déclarées. */
  const entities = new Map<string, Entity>()
  const key = (name: string) => name.toLowerCase()
  for (const line of lines) {
    if (line.kind !== 'entity') continue
    const name = builder.carrierName(line.name)
    if (name !== line.name) builder.flag('duplicate', line.name)
    const entity: Entity = { id: builder.id('ent'), name, attributes: attributes(line.attributes, name, 'entity') }
    mcd.entities.push(entity)
    if (!entities.has(key(line.name))) entities.set(key(line.name), entity)
    place(entity.id, line)
  }
  let phantoms = 0
  const entityNamed = (name: string): Entity => {
    const found = entities.get(key(name))
    if (found) return found
    // Entité citée mais jamais définie : Mocodo la devine avec un identifiant.
    const entity: Entity = { id: builder.id('ent'), name: builder.carrierName(name), attributes: [] }
    const property = builder.addProperty(`id. ${name.toLowerCase()}`, entity.name, null)
    entity.attributes.push({ propertyId: property.id, isIdentifier: true })
    mcd.entities.push(entity)
    entities.set(key(name), entity)
    builder.flag('phantom', entity.name)
    layout[entity.id] = { x: 80 + phantoms++ * COLUMN_WIDTH, y: 80 + (Math.max(-1, ...lines.map((l) => ('row' in l ? l.row : 0))) + 1) * ROW_HEIGHT }
    return entity
  }

  /* Associations. */
  const associations = new Map<string, Association>()
  for (const line of lines) {
    if (line.kind !== 'association') continue
    const name = builder.carrierName(line.name)
    if (/^DF\d*$/i.test(line.name)) builder.flag('df', name)
    else if (name !== line.name) builder.flag('duplicate', line.name)
    const legs: Leg[] = line.legs.map((raw) => {
      const entity = entityNamed(raw.entity)
      let cardinality = CARDINALITIES[raw.card]
      if (!cardinality) {
        builder.flag('cardinality', `${name} (${raw.card} ${raw.entity})`)
        cardinality = { min: 0, max: 'n' }
      }
      if (raw.arrow) builder.flag('arrow', `${name} (${raw.entity})`)
      if (raw.prefix === '/') builder.flag('aggregate', `${name} (${raw.entity})`)
      return {
        id: builder.id('leg'), entityId: entity.id, cardinality,
        ...(raw.role ? { role: raw.role } : {}), ...(raw.prefix === '_' ? { relative: true as const } : {}),
      }
    })
    const association: Association = { id: builder.id('asso'), name, attributes: attributes(line.attributes, name, 'association'), legs }
    mcd.associations.push(association)
    if (!associations.has(key(line.name))) associations.set(key(line.name), association)
    place(association.id, line, true)
  }

  /* Héritage : X exclusive, T totale. */
  for (const line of lines) {
    if (line.kind !== 'inheritance') continue
    const parent = entityNamed(line.parent)
    const children = [...new Set(line.children.map(entityNamed))].filter((child) => child !== parent)
    if (children.length === 0) continue
    let coverage: SpecializationCoverage = line.flags.includes('T') ? 'totale' : 'partielle'
    let disjunction: SpecializationDisjunction = line.flags.includes('X') ? 'exclusive' : 'recouvrement'
    if (children.length === 1 && (coverage !== 'partielle' || disjunction !== 'recouvrement')) {
      coverage = 'partielle'
      disjunction = 'recouvrement'
      builder.flag('single-child', parent.name)
    }
    for (const child of children) {
      if (child.attributes.some((a) => a.isIdentifier)) builder.flag('child-identifier', child.name)
      child.attributes = child.attributes.map((a) => ({ ...a, isIdentifier: false }))
    }
    if (line.discriminators.length) builder.flag('discriminator', `${parent.name} (${line.discriminators.join(', ')})`)
    mcd.specializations!.push({ id: builder.id('spec'), parentId: parent.id, childIds: children.map((child) => child.id), coverage, disjunction })
  }

  /* Contraintes : seules les CIF ont un sens dans Meriz. */
  for (const line of lines) {
    if (line.kind !== 'constraint') continue
    if (line.label.toUpperCase() !== 'CIF') {
      builder.flag('constraint', line.text)
      continue
    }
    const association = line.items.map((item) => associations.get(key(item.name))).find((a) => a !== undefined)
    const targets = line.items.filter((item) => item.arrow === '->' && !associations.has(key(item.name)))
    const legOf = (name: string) => association?.legs.find((leg) => leg.entityId === entities.get(key(name))?.id)
    const target = targets.length === 1 ? legOf(targets[0]!.name) : undefined
    const sources = line.items.filter((item) => item.arrow !== '->' && !associations.has(key(item.name))).map((item) => legOf(item.name))
    if (!association || !target || sources.length === 0 || sources.some((leg) => !leg)) {
      builder.flag('cif', line.text)
      continue
    }
    association.cifs = [...(association.cifs ?? []), { id: builder.id('cif'), targetLegId: target.id, sourceLegIds: sources.map((leg) => leg!.id) }]
  }

  for (const role of inventRoles(mcd)) builder.flag('role', role)
  return builder.finish(layout, builder.issueLines(issueText))
}
