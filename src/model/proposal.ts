import type { McdLayout, Position } from './layout'
import type { AttributeType, Mcd, Property } from './mcd'
import type { McdEditorState } from './mcdReducer'
import { uniqueName } from './mld'
import { proposedSqlType } from './mpd'
import type { MpdSettings, SqlDialect } from './mpd'
import { conceptualTypeFor, formatSqlType, parseSqlType, sqlTypeForDialect } from './sqlTypes'
import type { SqlTypeSpec } from './sqlTypes'

/**
 * Socle commun des imports (SQL, Looping, Mocodo) : un MCD proposé, sa
 * mise en place et le rapport de ce qui reste à relire. Une proposition
 * n'est jamais un modèle sûr : l'utilisateur la relit avant de l'ouvrir.
 */

export interface ProposalReport {
  reconstructed: { entities: number; associations: number; specializations: number; relatives: number }
  /** Phrases à relire, une par sujet, chacune avec les éléments concernés. */
  toCheck: string[]
}

export interface ModelProposal {
  state: McdEditorState
  mpdSettings: MpdSettings
  report: ProposalReport
}

const lower = (name: string) => name.toLowerCase()

/**
 * Construit le MCD d'une proposition : identifiants stables (`ent-1`…),
 * noms uniques, propriétés du dictionnaire avec leur type physique gardé
 * en surcharge du MPD, et sujets du rapport regroupés.
 */
export class ProposalBuilder<Issue extends string> {
  readonly mcd: Mcd = { properties: [], entities: [], associations: [], specializations: [] }
  readonly overrides: Record<string, string> = {}
  private readonly issues = new Map<Issue, string[]>()
  private readonly propertyNames = new Set<string>()
  private readonly carrierNames = new Set<string>()
  private nextId = 1
  readonly dialect: SqlDialect

  constructor(dialect: SqlDialect) {
    this.dialect = dialect
  }

  id(prefix: string): string {
    return `${prefix}-${this.nextId++}`
  }

  flag(issue: Issue, item: string) {
    const list = this.issues.get(issue) ?? []
    if (!list.includes(item)) list.push(item)
    this.issues.set(issue, list)
  }

  /** Nom unique parmi les entités et les associations. */
  carrierName(name: string): string {
    return uniqueName(name, this.carrierNames)
  }

  /**
   * Ajoute une propriété au dictionnaire. Un nom déjà pris devient
   * `nom_Porteur`. Le type physique lu (`spec`) donne le type conceptuel,
   * et il est gardé en surcharge du MPD s'il diffère du type proposé.
   * Sans `spec`, la propriété prend `fallback`.
   */
  addProperty(name: string, owner: string, spec: SqlTypeSpec | null, fallback: AttributeType = 'texte'): Property {
    const type = spec ? conceptualTypeFor(spec) : fallback
    const size = spec && (spec.name === 'VARCHAR' || spec.name === 'CHAR') ? spec.length : undefined
    const unique = this.propertyNames.has(lower(name)) ? uniqueName(`${name}_${owner}`, this.propertyNames) : uniqueName(name, this.propertyNames)
    const property: Property = { id: this.id('prop'), name: unique, type, ...(size !== undefined ? { size } : {}) }
    this.mcd.properties.push(property)
    if (spec) {
      const actual = formatSqlType(sqlTypeForDialect(spec, this.dialect) ?? spec)
      const proposedSpec = parseSqlType(proposedSqlType(type, size, this.dialect))
      if (!proposedSpec || formatSqlType(proposedSpec) !== actual) this.overrides[property.id] = actual
    }
    return property
  }

  /** Les sujets du rapport, dans l'ordre où ils sont apparus. */
  issueLines(text: (issue: Issue, items: string) => string): string[] {
    return [...this.issues].map(([issue, items]) => text(issue, items.join(', ')))
  }

  finish(layout: McdLayout, toCheck: string[]): ModelProposal {
    const mcd = this.mcd
    if (mcd.specializations!.length === 0) delete mcd.specializations
    return {
      state: { mcd, layout },
      mpdSettings: { dialect: this.dialect, overrides: this.overrides },
      report: {
        reconstructed: {
          entities: mcd.entities.length,
          associations: mcd.associations.length,
          specializations: mcd.specializations?.length ?? 0,
          relatives: mcd.associations.filter((association) => association.legs.some((leg) => leg.relative)).length,
        },
        toCheck,
      },
    }
  }
}

/** Tailles approchées des nœuds, pour centrer une association entre ses entités. */
export const ENTITY_SIZE = { width: 180, height: 100 }
export const ASSOCIATION_SIZE = { width: 140, height: 36 }

/**
 * Mise en place par défaut : les entités en grille, chaque association au
 * barycentre de ses entités, et dessous si elle tombe sur une entité.
 * Les positions déjà connues (`known`) sont gardées.
 */
export function placeNodes(mcd: Mcd, known: McdLayout = {}): McdLayout {
  const layout: McdLayout = { ...known }
  const COLUMNS = 4
  mcd.entities.forEach((entity, i) => {
    layout[entity.id] ??= { x: 80 + (i % COLUMNS) * 420, y: 80 + Math.floor(i / COLUMNS) * 340 }
  })
  const taken = new Set<string>()
  for (const association of mcd.associations) {
    if (layout[association.id]) continue
    const centres = association.legs
      .map((leg) => layout[leg.entityId])
      .filter((p): p is Position => p !== undefined)
      .map((p) => ({ x: p.x + ENTITY_SIZE.width / 2, y: p.y + ENTITY_SIZE.height / 2 }))
    const x = centres.reduce((sum, p) => sum + p.x, 0) / Math.max(centres.length, 1)
    let y = centres.reduce((sum, p) => sum + p.y, 0) / Math.max(centres.length, 1)
    // Sur une entité (lien réflexif, ternaire alignée) : l'association passe dessous.
    const overlaps = () =>
      mcd.entities.some((entity) => {
        const p = layout[entity.id]!
        return Math.abs(p.x + ENTITY_SIZE.width / 2 - x) < (ENTITY_SIZE.width + ASSOCIATION_SIZE.width) / 2 && Math.abs(p.y + ENTITY_SIZE.height / 2 - y) < (ENTITY_SIZE.height + ASSOCIATION_SIZE.height) / 2
      })
    if (overlaps()) y += ENTITY_SIZE.height + 60
    while (taken.has(`${Math.round(x)}:${Math.round(y)}`)) y += 60
    taken.add(`${Math.round(x)}:${Math.round(y)}`)
    layout[association.id] = { x: x - ASSOCIATION_SIZE.width / 2, y: y - ASSOCIATION_SIZE.height / 2 }
  }
  return layout
}

/**
 * Deux pattes sur la même entité demandent deux rôles distincts (règle
 * 16). Les pattes sans rôle d'une association réflexive en reçoivent un,
 * tiré du nom de l'entité et numéroté. Renvoie les rôles inventés.
 */
export function inventRoles(mcd: Mcd): string[] {
  const invented: string[] = []
  for (const association of mcd.associations) {
    const counts = new Map<string, number>()
    for (const leg of association.legs) counts.set(leg.entityId, (counts.get(leg.entityId) ?? 0) + 1)
    const used = new Set(association.legs.flatMap((leg) => (leg.role ? [lower(leg.role)] : [])))
    association.legs.forEach((leg, i) => {
      if ((counts.get(leg.entityId) ?? 0) < 2 || leg.role) return
      const entity = mcd.entities.find((e) => e.id === leg.entityId)?.name ?? 'patte'
      let role = `${lower(entity)}${i + 1}`
      while (used.has(role)) role += '_'
      used.add(role)
      leg.role = role
      invented.push(`${association.name} (${role})`)
    })
  }
  return invented
}
