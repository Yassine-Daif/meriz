import { t } from '../i18n/runtime'
import { counted } from '../lib/plural'
import type { Edge, Node } from '@xyflow/react'
import type { McdLayout, Position } from '../model/layout'
import type { UmlAssociation, UmlClass, UmlDiagram, UmlEnd } from '../model/uml'
import type { AnchorSide } from './anchors'

/**
 * Le diagramme de classes en nœuds et liens React Flow. Les positions
 * viennent du layout du MCD : chaque classe à la place de son entité,
 * chaque point ou losange à la place de son association. Une position
 * choisie dans la vue UML (`umlLayout`) prime sur ce calcul.
 */

export type UmlClassFlowNode = Node<{ umlClass: UmlClass }, 'umlClass'>
export type UmlHubFlowNode = Node<{ association: UmlAssociation }, 'umlHub'>
export type UmlFlowNode = UmlClassFlowNode | UmlHubFlowNode

export interface UmlEdgeData extends Record<string, unknown> {
  sourceLabel?: string
  targetLabel?: string
  centerLabel?: string
  dashed?: boolean
}
export type UmlFlowEdge = Edge<UmlEdgeData, 'uml'>

/** Marqueurs SVG définis une fois dans la vue. */
export const UML_MARKERS = { triangle: 'uml-triangle', diamond: 'uml-diamond' } as const

/** Tailles approchées, pour choisir le côté d'accroche avant la mesure. */
const CLASS_WIDTH = 190
const HUB_SIZE = 24
const classHeight = (umlClass: UmlClass) => 44 + Math.max(1, umlClass.attributes.length) * 24
/** Centre d'une association au MCD, dont la capsule mesure environ 152 × 48. */
const ASSOCIATION_CENTRE = { x: 76, y: 24 }

/**
 * Écartement des positions du MCD. Une classe UML est plus large qu'une
 * entité (chaque attribut porte « : type »), et une classe-association
 * s'ajoute sous son point. Le même facteur partout garde la disposition.
 */
export const UML_SPREAD = 1.4
const spread = (p: Position): Position => ({ x: p.x * UML_SPREAD, y: p.y * UML_SPREAD })

const endLabel = (end: UmlEnd) => (end.role ? `${end.role}\n${end.multiplicity}` : end.multiplicity)

/** Côté par lequel un segment quitte une boîte, selon l'axe dominant. */
function side(from: Position, to: Position): AnchorSide {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left'
  return dy >= 0 ? 'bottom' : 'top'
}
const OPPOSITE: Record<AnchorSide, AnchorSide> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }
/** Le côté voisin, pour écarter deux traits qui tomberaient l'un sur l'autre. */
const NEXT: Record<AnchorSide, AnchorSide> = { left: 'top', top: 'right', right: 'bottom', bottom: 'left' }

export function umlToFlow(diagram: UmlDiagram, layout: McdLayout, umlLayout: McdLayout = {}): { nodes: UmlFlowNode[]; edges: UmlFlowEdge[] } {
  const nodes: UmlFlowNode[] = []
  const centres = new Map<string, Position>()
  const classById = new Map(diagram.classes.map((umlClass) => [umlClass.id, umlClass]))

  const addClass = (umlClass: UmlClass, computed: Position) => {
    const position = umlLayout[umlClass.id] ?? computed
    nodes.push({
      id: umlClass.id,
      type: 'umlClass',
      position,
      data: { umlClass },
      ariaLabel: classLabel(umlClass),
    })
    centres.set(umlClass.id, { x: position.x + CLASS_WIDTH / 2, y: position.y + classHeight(umlClass) / 2 })
  }

  diagram.classes.forEach((umlClass, i) => {
    if (umlClass.associationOf) return
    const known = layout[umlClass.id]
    addClass(umlClass, known ? spread(known) : { x: (i % 4) * 320, y: Math.floor(i / 4) * 280 })
  })

  const edges: UmlFlowEdge[] = []
  /**
   * `slot` écarte les bouts d'un lien réflexif sur le même côté (a, b).
   * Au-delà de deux bouts vers la même classe, le côté voisin prend le relais.
   */
  const edge = (id: string, source: string, target: string, data: UmlEdgeData, extra: Partial<UmlFlowEdge>, slot?: { index: number; used: Set<string> }) => {
    const from = centres.get(source) ?? { x: 0, y: 0 }
    const to = centres.get(target) ?? { x: 0, y: 0 }
    const sourceSide = side(from, to)
    let targetHandle = `target-${OPPOSITE[sourceSide]}`
    if (slot) {
      if (slot.index < 2) targetHandle += slot.index === 0 ? '-a' : '-b'
      else {
        let targetSide = NEXT[OPPOSITE[sourceSide]]
        while (slot.used.has(targetSide)) targetSide = NEXT[targetSide]
        slot.used.add(targetSide)
        targetHandle = `target-${targetSide}`
      }
    }
    edges.push({
      id,
      type: 'uml',
      source,
      target,
      sourceHandle: `source-${sourceSide}`,
      targetHandle,
      data,
      ...extra,
    })
  }

  // Deux associations entre les mêmes classes : la seconde passe par un point, sinon les traits se confondent.
  const pairs = new Set<string>()
  for (const association of diagram.associations) {
    const name = (end: UmlEnd) => classById.get(end.classId)?.name ?? '?'
    const pair = association.ends.map((end) => end.classId).sort().join('|')
    const direct = association.hub === 'direct' && !pairs.has(pair)
    pairs.add(pair)
    if (direct) {
      const [a, b] = association.ends as [UmlEnd, UmlEnd]
      edge(`uml-${association.id}`, a.classId, b.classId, { sourceLabel: endLabel(a), targetLabel: endLabel(b), centerLabel: association.name }, {
        ...(a.composite ? { markerStart: UML_MARKERS.diamond } : {}),
        ...(b.composite ? { markerEnd: UML_MARKERS.diamond } : {}),
        ariaLabel: binaryLabel(association, name(a), name(b)),
      })
      continue
    }
    const known = layout[association.id]
    const mcdPosition = known ? spread(known) : undefined
    const meanOfEnds = association.ends.map((end) => centres.get(end.classId) ?? { x: 0, y: 0 })
    const chosen = umlLayout[association.id]
    const centre = chosen
      ? { x: chosen.x + HUB_SIZE / 2, y: chosen.y + HUB_SIZE / 2 }
      : mcdPosition
        ? { x: mcdPosition.x + ASSOCIATION_CENTRE.x, y: mcdPosition.y + ASSOCIATION_CENTRE.y }
        : { x: meanOfEnds.reduce((s, p) => s + p.x, 0) / meanOfEnds.length, y: meanOfEnds.reduce((s, p) => s + p.y, 0) / meanOfEnds.length + 60 }
    nodes.push({
      id: association.id,
      type: 'umlHub',
      position: { x: centre.x - HUB_SIZE / 2, y: centre.y - HUB_SIZE / 2 },
      data: { association },
      ariaLabel: association.hub === 'diamond'
        ? t("Association n-aire {0}, entre {1}", [association.name, association.ends.map(name).join(', ')])
        : t("Association {0}, entre {1}", [association.name, association.ends.map(name).join(' et ')]),
    })
    centres.set(association.id, centre)
    const seen = new Map<string, number>()
    const used = new Set<string>()
    association.ends.forEach((end) => {
      const index = seen.get(end.classId) ?? 0
      seen.set(end.classId, index + 1)
      const twice = association.ends.filter((other) => other.classId === end.classId).length > 1
      edge(`uml-${association.id}-${end.legId}`, association.id, end.classId, { targetLabel: endLabel(end) }, {
        ariaLabel: t("Association {0}, bout {1} : multiplicité {2}", [association.name, end.role ? `${name(end)} (${end.role})` : name(end), end.multiplicity]),
        ...(end.composite ? { markerEnd: UML_MARKERS.diamond } : {}),
      }, twice ? { index, used } : undefined)
    })
    const associationClass = association.associationClassId ? classById.get(association.associationClassId) : undefined
    if (associationClass) {
      addClass(associationClass, { x: centre.x - CLASS_WIDTH / 2, y: centre.y + 56 })
      edge(`uml-${associationClass.id}`, associationClass.id, association.id, { dashed: true }, {
        ariaLabel: t("Classe-association {0}, rattachée à l'association", [associationClass.name]),
      })
    }
  }

  for (const generalization of diagram.generalizations) {
    const parent = classById.get(generalization.parentId)?.name ?? '?'
    // Les filles partagent la pointe de la mère, comme en UML. La contrainte se lit sur le premier trait.
    generalization.childIds.forEach((childId, i) => {
      const child = classById.get(childId)?.name ?? '?'
      edge(`uml-${generalization.id}-${childId}`, childId, generalization.parentId, i === 0 ? { centerLabel: generalization.constraint } : {}, {
        markerEnd: UML_MARKERS.triangle,
        ariaLabel: t("Généralisation : {0} est une sorte de {1}, {2}", [child, parent, generalization.constraint]),
      })
    })
  }

  return { nodes, edges }
}

function classLabel(umlClass: UmlClass): string {
  const identifiers = umlClass.attributes.filter((a) => a.isIdentifier).map((a) => a.name)
  const base = umlClass.associationOf
    ? t("Classe-association {0}, {1}", [umlClass.name, counted(umlClass.attributes.length, 'attribut', 'attributs')])
    : t("Classe {0}, {1}", [umlClass.name, counted(umlClass.attributes.length, 'attribut', 'attributs')])
  return identifiers.length ? t("{0}, identifiant {1}", [base, identifiers.join(', ')]) : base
}

function binaryLabel(association: UmlAssociation, a: string, b: string): string {
  const [endA, endB] = association.ends as [UmlEnd, UmlEnd]
  const text = t("Association {0} : un objet {1} est lié à {2} {3}, un objet {3} est lié à {4} {1}", [association.name, a, endB.multiplicity, b, endA.multiplicity])
  if (endA.composite) return t("{0}. Composition : {1} fait partie de {2}", [text, b, a])
  if (endB.composite) return t("{0}. Composition : {1} fait partie de {2}", [text, a, b])
  return text
}
