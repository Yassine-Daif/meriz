import { t } from '../i18n/runtime'
import type { McdLayout } from './layout'
import type { Cardinality, Leg, PropertyRef } from './mcd'
import { LOO_MAX_VERSION, LOO_MIN_VERSION, LooError, parseLooFile } from './looFile'
import type { LooObject, LooParam } from './looFile'
import { ASSOCIATION_SIZE, inventRoles, placeNodes, ProposalBuilder } from './proposal'
import type { ModelProposal } from './proposal'
import { readSqlType } from './sqlImport'
import { parseSqlType } from './sqlTypes'
import type { SqlTypeSpec } from './sqlTypes'

/**
 * Traduction d'un fichier Looping (.loo) en proposition de MCD. Looping
 * dessine en Merise comme Meriz : entités, associations, pattes et
 * cardinalités passent telles quelles. Ce que Meriz ne sait pas relire
 * dans le fichier (héritage, CIF, contraintes) est signalé, à refaire.
 */

export type LoopingResult = ModelProposal | { ok: false; error: string }

type Issue =
  | 'unknown-type' | 'renamed' | 'no-identifier' | 'association-identifier' | 'cardinality' | 'role'
  | 'heritage' | 'cif' | 'constraint' | 'other-link' | 'odd-link' | 'unnamed'

function issueText(issue: Issue, items: string): string {
  switch (issue) {
    case 'unknown-type': return t("Types sans équivalent dans Meriz, lus comme du texte : {0}.", [items])
    case 'renamed': return t("Attributs renommés, car le dictionnaire veut des noms uniques : {0}.", [items])
    case 'no-identifier': return t("Entités sans identifiant : {0}.", [items])
    case 'association-identifier': return t("Attributs d'association marqués identifiants, gardés en attributs simples : {0}.", [items])
    case 'cardinality': return t("Cardinalités illisibles, mises à (0,n) : {0}.", [items])
    case 'role': return t("Rôles inventés pour des liens réflexifs : {0}.", [items])
    case 'heritage': return t("Héritages présents dans Looping, à refaire dans Meriz : {0}.", [items])
    case 'cif': return t("CIF présentes dans Looping, à refaire dans Meriz : {0}.", [items])
    case 'constraint': return t("Contraintes présentes dans Looping, sans équivalent dans Meriz : {0}.", [items])
    case 'other-link': return t("Liens graphiques ignorés (objets libres, règles) : {0}.", [items])
    case 'odd-link': return t("Liens qui ne relient pas une entité à une association, ignorés : {0}.", [items])
    case 'unnamed': return t("Éléments sans nom, nommés d'office : {0}.", [items])
  }
}

function errorText(error: LooError): string {
  switch (error.reason) {
    case 'truncated': return t("Le fichier s'arrête avant la fin attendue. Il est peut-être incomplet. Rien n'a été importé.")
    case 'version': return t("Ce fichier vient d'une version de Looping que Meriz ne lit pas (format {0}). Meriz lit les formats {1} à {2}. Ouvrez et enregistrez ce fichier avec un Looping récent, puis réessayez.", [error.detail, LOO_MIN_VERSION, LOO_MAX_VERSION])
    case 'unknown-class': return t("Ce fichier contient un élément que Meriz ne sait pas lire ({0}). Rien n'a été importé.", [error.detail])
    case 'corrupt': return t("Ce fichier n'est pas un fichier Looping lisible, ou il est abîmé. Rien n'a été importé.")
  }
}

const INTEGERS = ['TINYINT', 'SMALLINT', 'INT', 'BIGINT'] as const
const CARDINALITIES: Record<number, Cardinality> = {
  0: { min: 0, max: 1 },
  1: { min: 1, max: 1 },
  2: { min: 0, max: 'n' },
  3: { min: 1, max: 'n' },
}

/** Type SQL d'un attribut Looping, ou `null` s'il n'a pas d'équivalent. */
function looType(p: LooParam): SqlTypeSpec | null {
  const n = (key: string) => p.int[key] ?? 0
  let text: string | null = null
  switch (n('i_20')) {
    case 0: text = ['CHAR', 'VARCHAR', 'TEXT'][n('i_24')] ?? null
      if (text && text !== 'TEXT') text += `(${n('i_70')})`
      break
    case 1: text = [INTEGERS[n('i_30')] ?? 'INT', `DECIMAL(${n('i_7c')},${n('i_80')})`, n('i_34') === 0 ? 'FLOAT' : 'DOUBLE', 'DECIMAL(19,4)', 'INT'][n('i_2c')] ?? null
      break
    case 2: text = ['DATE', 'TIME', 'DATETIME'][n('i_38')] ?? null
      break
    case 3: text = 'BOOLEAN'
      break
    // Type libre : le texte SQL saisi dans Looping.
    case 4: return readSqlType(p.text.s_40 ?? '')
  }
  return text ? parseSqlType(text) : null
}

const LOO_TYPE_NAMES: Record<number, string> = { 5: 'XML', 6: 'GEOGRAPHY', 7: 'GEOMETRY' }

export function readLoopingFile(bytes: Uint8Array): LoopingResult {
  let objects: LooObject[]
  try {
    objects = parseLooFile(bytes).objects
  } catch (error) {
    if (error instanceof LooError) return { ok: false, error: errorText(error) }
    throw error
  }
  const byId = new Map(objects.map((object) => [object.id, object]))
  const builder = new ProposalBuilder<Issue>('mysql')
  const mcd = builder.mcd
  const known: McdLayout = {}
  const textOf = (id: number) => {
    const object = byId.get(id)
    return object?.cls === 'CDrawTexte' ? object : undefined
  }
  const nameOf = (object: LooObject, fallback: string) => {
    const name = textOf(object.links.t1)?.lines[0]?.trim()
    if (name) return name
    builder.flag('unnamed', fallback)
    return fallback
  }

  const attributes = (object: LooObject, owner: string, isEntity: boolean): PropertyRef[] =>
    (textOf(object.links.t2)?.params ?? []).filter((p) => p.name.trim()).map((p) => {
      const spec = looType(p)
      const name = p.name.trim()
      if (!spec) {
        const category = p.int.i_20 ?? 0
        builder.flag('unknown-type', `${owner}.${name}${category === 4 ? ` (${p.text.s_40 || '?'})` : LOO_TYPE_NAMES[category] ? ` (${LOO_TYPE_NAMES[category]})` : ''}`)
      }
      const property = builder.addProperty(name, owner, spec)
      if (property.name !== name) builder.flag('renamed', `${owner}.${name} → ${property.name}`)
      const identifier = p.int.i_08 === 1
      if (identifier && !isEntity) builder.flag('association-identifier', `${owner}.${name}`)
      return { propertyId: property.id, isIdentifier: identifier && isEntity }
    })

  /* Entités et associations. */
  const entityIds = new Map<number, string>()
  const associationIds = new Map<number, string>()
  for (const object of objects) {
    if (object.cls === 'CDrawEntite' || object.cls === 'CDrawEntiteUML') {
      const id = builder.id('ent')
      const name = builder.carrierName(nameOf(object, t("Entité {0}", [mcd.entities.length + 1])))
      const refs = attributes(object, name, true)
      if (!refs.some((ref) => ref.isIdentifier)) builder.flag('no-identifier', name)
      mcd.entities.push({ id, name, attributes: refs })
      entityIds.set(object.id, id)
      known[id] = { x: object.rect[0], y: object.rect[1] }
    } else if (object.cls === 'CDrawRelation') {
      const id = builder.id('asso')
      const name = builder.carrierName(nameOf(object, t("Association {0}", [mcd.associations.length + 1])))
      mcd.associations.push({ id, name, attributes: attributes(object, name, false), legs: [] })
      associationIds.set(object.id, id)
      known[id] = { x: object.centre[0] - ASSOCIATION_SIZE.width / 2, y: object.centre[1] - ASSOCIATION_SIZE.height / 2 }
    }
  }
  const nameById = (id: number) => {
    const meriz = entityIds.get(id) ?? associationIds.get(id)
    return [...mcd.entities, ...mcd.associations].find((item) => item.id === meriz)?.name ?? '?'
  }

  /* Liens : une chaîne d'arcs, de la tête (sans précédent) à la queue. */
  const heritageNames = new Set<string>()
  for (const head of objects) {
    if (head.cls !== 'arc' || head.links.prev !== 0) continue
    let tail = head
    const seen = new Set([head.id])
    for (let next = byId.get(tail.links.next); next?.cls === 'arc' && !seen.has(next.id); next = byId.get(tail.links.next)) {
      seen.add(next.id)
      tail = next
    }
    const ends = [head.links.owner, tail.links.owner]
    const label = ends.map(nameById).join(' et ')
    if (head.arcClass === 'CDrawArcHeritage' || head.arcClass === 'CDrawArcHeritageUML') {
      heritageNames.add(ends.filter((id) => entityIds.has(id)).map(nameById).join(', ') || '?')
      continue
    }
    if (head.arcClass === 'CDrawArcCif') { builder.flag('cif', label); continue }
    if (head.arcClass === 'CDrawArcContrainte') { builder.flag('constraint', label); continue }
    if (head.arcClass !== 'CDrawArc') { builder.flag('other-link', label); continue }
    const entityEnd = ends.find((id) => entityIds.has(id))
    const associationEnd = ends.find((id) => associationIds.has(id))
    if (entityEnd === undefined || associationEnd === undefined) { builder.flag('odd-link', label); continue }
    const association = mcd.associations.find((a) => a.id === associationIds.get(associationEnd))!
    const params = textOf(head.links.t2)?.params ?? []
    const code = params.find((p) => p.int.i_d4 === 1)?.int.i_d8
    let cardinality = code === undefined ? undefined : CARDINALITIES[code]
    if (!cardinality) {
      builder.flag('cardinality', label)
      cardinality = { min: 0, max: 'n' }
    }
    const role = params.find((p) => p.int.i_d4 === 2)?.text.s_f0?.trim()
    const leg: Leg = { id: builder.id('leg'), entityId: entityIds.get(entityEnd)!, cardinality, ...(role ? { role } : {}) }
    association.legs.push(leg)
  }
  for (const name of heritageNames) builder.flag('heritage', name)
  if (objects.some((object) => object.cls === 'CDrawHeritage') && heritageNames.size === 0) builder.flag('heritage', '?')
  for (const role of inventRoles(mcd)) builder.flag('role', role)

  return builder.finish(placeNodes(mcd, shifted(known)), builder.issueLines(issueText))
}

/** Les positions de Looping, ramenées près de l'origine du canvas. */
function shifted(layout: McdLayout): McdLayout {
  const points = Object.values(layout)
  if (points.length === 0) return layout
  const dx = 80 - Math.min(...points.map((p) => p.x))
  const dy = 80 - Math.min(...points.map((p) => p.y))
  return Object.fromEntries(Object.entries(layout).map(([id, p]) => [id, { x: p.x + dx, y: p.y + dy }]))
}
