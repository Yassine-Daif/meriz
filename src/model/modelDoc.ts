import { parseConventions, parseMpdSettings } from '../lib/persistence'
import { parseConventionsLog } from './conventionsLog'
import type { ConventionLogEntry } from './conventionsLog'
import * as Y from 'yjs'
import { Awareness } from 'y-protocols/awareness'
import { isPropertyStatus } from './mcd'
import type { Association, AttributeType, Cardinality, Entity, FunctionalConstraint, Leg, Mcd, ModelConventions, Property, PropertyRef, Specialization, SpecializationCoverage, SpecializationDisjunction } from './mcd'
import type { McdLayout, Position } from './layout'
import type { McdAction, McdEditorState } from './mcdReducer'
import { mcdReducer } from './mcdReducer'

/**
 * Le modèle porté par un document Yjs, un CRDT. C'est la source de
 * vérité de l'éditeur, et le socle de l'édition à plusieurs : cette
 * étape reste locale, le réseau viendra ensuite.
 *
 * Deux règles tiennent tout le fichier.
 *
 * D'abord, le reste de l'application ne voit jamais Yjs : `snapshot()`
 * rend un `McdEditorState` d'objets JS ordinaires, reconstruit dans un
 * ordre de champs fixe. La validation, le MLD, le MPD, le SQL, le
 * dictionnaire et la persistance continuent donc de travailler comme
 * avant, et un même contenu se sérialise toujours à l'identique.
 *
 * Ensuite, la logique métier n'est pas réécrite : `mcdReducer` calcule
 * l'état suivant, et la réconciliation ci-dessous l'inscrit dans le
 * document, identifiant par identifiant, en ne touchant que ce qui a
 * changé. Les écritures restent donc fines, ce qui fera de bonnes
 * fusions quand deux personnes travailleront ensemble.
 */

/** Origine des écritures de l'utilisateur : seules celles-là s'annulent. */
const LOCAL_ORIGIN = 'meriz-local'
/** Origine d'un instantané venu d'ailleurs : rien à annuler. */
const ADOPT_ORIGIN = 'meriz-adopt'
/** Origine d'une mise à jour reçue d'un pair : rien à annuler non plus. */
const REMOTE_ORIGIN = 'meriz-remote'

/** Profondeur d'historique, comme avant Yjs. */
const HISTORY_LIMIT = 100

/**
 * Yjs fusionne deux transactions suivies si elles se touchent dans ce
 * délai. On le met hors de portée, parce que le découpage des étapes
 * n'est pas une affaire de temps ici : il suit la cible de l'action,
 * et c'est `stopCapturing()` qui tranche.
 */
const MERGE_WINDOW_MS = Number.MAX_SAFE_INTEGER

/** Réglages à la création du document. */
export interface ModelDocOptions {
  /**
   * Faux : le document naît vide, prêt à recevoir la synchronisation
   * d'un pair. Vrai par défaut, l'état fourni est inscrit.
   */
  seed?: boolean
}

/**
 * Branchement du réseau. Le fournisseur de co-édition est le seul à
 * toucher à ces fils : le reste de l'application ne voit toujours que
 * des objets JS ordinaires.
 */
export interface ModelSync {
  /** Ce que nous avons déjà, pour qu'un pair n'envoie que le manque. */
  stateVector: () => Uint8Array
  /** Ce qui manque à qui nous a envoyé son vecteur. */
  diffSince: (vector: Uint8Array) => Uint8Array
  /** Mise à jour reçue : appliquée hors de l'historique local. */
  applyRemote: (update: Uint8Array) => void
  /** Chaque écriture locale, binaire, à diffuser telle quelle. */
  onLocalUpdate: (listener: (update: Uint8Array) => void) => () => void
  /** Présence Yjs : curseurs et sélections des participants. */
  awareness: Awareness
}

export interface ModelDoc {
  /** Le modèle en objets JS ordinaires, mis en cache entre deux changements. */
  snapshot: () => McdEditorState
  apply: (action: McdAction) => void
  undo: () => void
  redo: () => void
  canUndo: () => boolean
  canRedo: () => boolean
  /** Instantané venu d'ailleurs (observation en direct) : rien à annuler. */
  adopt: (state: McdEditorState) => void
  subscribe: (listener: () => void) => () => void
  /** Branchement du réseau, pour le fournisseur de co-édition. */
  sync: ModelSync
  destroy: () => void
}

/* ------------------------------------------------------------------ */
/* Lecture : du document vers des objets JS ordinaires                */

/*
 * L'ordre des champs est écrit à la main, et il suit celui des types de
 * `mcd.ts`. C'est ce qui rend la sérialisation déterministe, donc les
 * dédoublonnages de sauvegarde fiables. Un champ optionnel vide est
 * absent, jamais nul : la relecture d'un fichier l'exige.
 */

type YNode = Y.Map<unknown>

/**
 * Deux pairs qui ensemencent le même contenu avant de s'être parlé
 * insèrent chacun leurs éléments, et la fusion d'un CRDT de séquence
 * garde les deux. Le cas arrive sur un document de groupe, où personne
 * n'est propriétaire, par exemple quand le direct est en panne et que
 * chacun part du contenu du serveur.
 *
 * On ne supprime rien : effacer dépendrait de l'ordre vu au moment de
 * décider, et deux pairs pressés effaceraient des copies différentes,
 * donc tout. On lit seulement la première occurrence de chaque
 * identifiant, et l'écriture suit la même règle. Les copies en trop
 * restent invisibles, elles ne sont ni affichées ni enregistrées, et
 * elles disparaissent avec la session.
 */
function firstOfEachId(list: Y.Array<YNode>): YNode[] {
  const seen = new Set<string>()
  const nodes: YNode[] = []
  for (const node of list) {
    const id = node.get('id') as string
    if (!seen.has(id)) {
      seen.add(id)
      nodes.push(node)
    }
  }
  return nodes
}

function readProperty(node: YNode): Property {
  const property: Property = {
    id: node.get('id') as string,
    name: node.get('name') as string,
    type: node.get('type') as AttributeType,
  }
  const size = node.get('size')
  if (typeof size === 'number') {
    property.size = size
  }
  const status = node.get('status')
  if (isPropertyStatus(status)) {
    property.status = status
  }
  return property
}

function readRef(node: YNode): PropertyRef {
  return { propertyId: node.get('propertyId') as string, isIdentifier: node.get('isIdentifier') === true, ...(typeof node.get('order') === 'number' ? { order: node.get('order') as number } : {}) }
}

/*
 * Les références de propriétés portent aussi leur `propertyId` sous
 * `id` (voir REF_SHAPE), donc `firstOfEachId` les dédoublonne comme le
 * reste.
 */

function readRefs(node: YNode): PropertyRef[] {
  return firstOfEachId(node.get('attributes') as Y.Array<YNode>).map(readRef).map((ref, index) => ({ ref, rank: ref.order ?? index * 1024 })).sort((a, b) => a.rank - b.rank || a.ref.propertyId.localeCompare(b.ref.propertyId)).map(entry => entry.ref)
}

function readCardinality(node: YNode): Cardinality {
  const raw = node.get('cardinality') as Cardinality
  return { min: raw.min, max: raw.max }
}

function readLeg(node: YNode): Leg {
  const leg: Leg = {
    id: node.get('id') as string,
    entityId: node.get('entityId') as string,
    cardinality: readCardinality(node),
  }
  const role = node.get('role')
  if (typeof role === 'string') {
    leg.role = role
  }
  if (node.get('relative') === true) {
    leg.relative = true
  }
  return leg
}

function readEntity(node: YNode): Entity {
  return { id: node.get('id') as string, name: node.get('name') as string, attributes: readRefs(node) }
}

/* Les sources d'une CIF sont des nœuds `{ id: legId }`, comme les filles d'une spécialisation. */
function readCif(node: YNode): FunctionalConstraint {
  return {
    id: node.get('id') as string,
    sourceLegIds: firstOfEachId(node.get('sourceLegIds') as Y.Array<YNode>).map((source) => source.get('id') as string),
    targetLegId: node.get('targetLegId') as string,
  }
}

function readAssociation(node: YNode): Association {
  const association: Association = {
    id: node.get('id') as string,
    name: node.get('name') as string,
    attributes: readRefs(node),
    legs: firstOfEachId(node.get('legs') as Y.Array<YNode>).map(readLeg),
  }
  const cifs = node.get('cifs')
  if (cifs instanceof Y.Array && cifs.length > 0) {
    association.cifs = firstOfEachId(cifs as Y.Array<YNode>).map(readCif)
  }
  return association
}

/*
 * Les filles d'une spécialisation sont des nœuds `{ id: entityId }`,
 * pour que deux rattachements simultanés fusionnent au lieu de s'écraser.
 */
function readSpecialization(node: YNode): Specialization {
  return {
    id: node.get('id') as string,
    parentId: node.get('parentId') as string,
    childIds: firstOfEachId(node.get('childIds') as Y.Array<YNode>).map((child) => child.get('id') as string),
    coverage: node.get('coverage') as SpecializationCoverage,
    disjunction: node.get('disjunction') as SpecializationDisjunction,
  }
}

/** Les listes du modèle, chacune une racine du document. */
interface McdRoots {
  properties: Y.Array<YNode>
  entities: Y.Array<YNode>
  associations: Y.Array<YNode>
  specializations: Y.Array<YNode>
}

function readMcd(roots: McdRoots): Mcd {
  const mcd: Mcd = {
    properties: firstOfEachId(roots.properties).map(readProperty),
    entities: firstOfEachId(roots.entities).map(readEntity),
    associations: firstOfEachId(roots.associations).map(readAssociation),
  }
  // Absent quand il est vide : un modèle sans héritage garde sa forme d'avant.
  const specializations = firstOfEachId(roots.specializations).map(readSpecialization)
  if (specializations.length > 0) {
    mcd.specializations = specializations
  }
  return mcd
}

function readLayout(map: Y.Map<Position>): McdLayout {
  const layout: McdLayout = {}
  for (const [id, position] of map.entries()) {
    layout[id] = { x: position.x, y: position.y }
  }
  return layout
}

/* ------------------------------------------------------------------ */
/* Écriture : réconciliation du document avec l'état voulu            */

function setIfChanged(node: YNode, key: string, value: string | number | boolean): void {
  if (node.get(key) !== value) {
    node.set(key, value)
  }
}

/** Champ optionnel : absent du document quand il est absent du modèle. */
function setOptional(node: YNode, key: string, value: string | number | boolean | undefined): void {
  if (value === undefined) {
    if (node.has(key)) {
      node.delete(key)
    }
    return
  }
  setIfChanged(node, key, value)
}

/** Une liste du modèle, vue par la réconciliation. */
interface ListShape<T> {
  /** Ce qui identifie un élément d'un bout à l'autre de sa vie. */
  id: (item: T) => string
  create: (item: T) => YNode
  update: (node: YNode, item: T) => void
}

/**
 * Aligne une liste du document sur celle du modèle : les disparus sont
 * retirés, les nouveaux insérés à leur place, et d'un survivant on ne
 * touche que les champs qui ont bougé. Le réducteur n'ajoute qu'en fin
 * de liste et ne réordonne jamais, donc cet alignement reproduit chaque
 * action telle quelle.
 */
function reconcileList<T>(array: Y.Array<YNode>, items: readonly T[], shape: ListShape<T>): void {
  const wanted = new Set(items.map(shape.id))
  for (let index = array.length - 1; index >= 0; index -= 1) {
    if (!wanted.has(array.get(index).get('id') as string)) {
      array.delete(index, 1)
    }
  }

  // La première occurrence d'un identifiant gagne, comme pour le
  // dédoublonnage : une écriture locale ne doit pas atterrir sur un nœud
  // promis à l'effacement.
  const surviving = new Map<string, YNode>()
  for (const node of array) {
    const id = node.get('id') as string
    if (!surviving.has(id)) {
      surviving.set(id, node)
    }
  }

  items.forEach((item, position) => {
    const existing = surviving.get(shape.id(item))
    if (existing) {
      shape.update(existing, item)
      return
    }
    array.insert(position, [shape.create(item)])
  })
}

/*
 * Les références de propriétés n'ont pas de champ `id` : c'est la
 * propriété pointée qui les identifie. On l'écrit donc aussi sous `id`,
 * pour que la réconciliation générique s'y retrouve.
 */
const REF_SHAPE: ListShape<PropertyRef> = {
  id: (ref) => ref.propertyId,
  create: (ref) => {
    const node: YNode = new Y.Map()
    node.set('id', ref.propertyId)
    node.set('propertyId', ref.propertyId)
    node.set('isIdentifier', ref.isIdentifier)
    if (ref.order !== undefined) node.set('order', ref.order)
    return node
  },
  update: (node, ref) => {
    setIfChanged(node, 'isIdentifier', ref.isIdentifier)
    setOptional(node, 'order', ref.order)
  },
}

/**
 * Une liste neuve, remplie d'un coup. On n'écrit que par `push` : un
 * type Yjs encore détaché de son document ne se lit pas, Yjs le signale
 * à juste titre, et la réconciliation ne vaut que pour l'attaché.
 */
function freshList<T>(items: readonly T[], shape: ListShape<T>): Y.Array<YNode> {
  const array: Y.Array<YNode> = new Y.Array()
  array.push(items.map(shape.create))
  return array
}

function setCardinality(node: YNode, cardinality: Cardinality): void {
  const current = node.get('cardinality') as Cardinality | undefined
  if (!current || current.min !== cardinality.min || current.max !== cardinality.max) {
    node.set('cardinality', { min: cardinality.min, max: cardinality.max })
  }
}

const PROPERTY_SHAPE: ListShape<Property> = {
  id: (property) => property.id,
  create: (property) => {
    const node: YNode = new Y.Map()
    node.set('id', property.id)
    node.set('name', property.name)
    node.set('type', property.type)
    if (property.size !== undefined) {
      node.set('size', property.size)
    }
    if (property.status !== undefined) {
      node.set('status', property.status)
    }
    return node
  },
  update: (node, property) => {
    setIfChanged(node, 'name', property.name)
    setIfChanged(node, 'type', property.type)
    setOptional(node, 'size', property.size)
    setOptional(node, 'status', property.status)
  },
}

const LEG_SHAPE: ListShape<Leg> = {
  id: (leg) => leg.id,
  create: (leg) => {
    const node: YNode = new Y.Map()
    node.set('id', leg.id)
    node.set('entityId', leg.entityId)
    node.set('cardinality', { min: leg.cardinality.min, max: leg.cardinality.max })
    if (leg.role !== undefined) {
      node.set('role', leg.role)
    }
    if (leg.relative) {
      node.set('relative', true)
    }
    return node
  },
  update: (node, leg) => {
    setIfChanged(node, 'entityId', leg.entityId)
    setCardinality(node, leg.cardinality)
    setOptional(node, 'role', leg.role)
    setOptional(node, 'relative', leg.relative)
  },
}

const ENTITY_SHAPE: ListShape<Entity> = {
  id: (entity) => entity.id,
  create: (entity) => {
    const node: YNode = new Y.Map()
    node.set('id', entity.id)
    node.set('name', entity.name)
    node.set('attributes', freshList(entity.attributes, REF_SHAPE))
    return node
  },
  update: (node, entity) => {
    setIfChanged(node, 'name', entity.name)
    reconcileList(node.get('attributes') as Y.Array<YNode>, entity.attributes, REF_SHAPE)
  },
}

const CHILD_SHAPE: ListShape<string> = {
  id: (entityId) => entityId,
  create: (entityId) => {
    const node: YNode = new Y.Map()
    node.set('id', entityId)
    return node
  },
  update: () => {},
}

const CIF_SHAPE: ListShape<FunctionalConstraint> = {
  id: (cif) => cif.id,
  create: (cif) => {
    const node: YNode = new Y.Map()
    node.set('id', cif.id)
    node.set('sourceLegIds', freshList(cif.sourceLegIds, CHILD_SHAPE))
    node.set('targetLegId', cif.targetLegId)
    return node
  },
  update: (node, cif) => {
    reconcileList(node.get('sourceLegIds') as Y.Array<YNode>, cif.sourceLegIds, CHILD_SHAPE)
    setIfChanged(node, 'targetLegId', cif.targetLegId)
  },
}

const ASSOCIATION_SHAPE: ListShape<Association> = {
  id: (association) => association.id,
  create: (association) => {
    const node: YNode = new Y.Map()
    node.set('id', association.id)
    node.set('name', association.name)
    node.set('attributes', freshList(association.attributes, REF_SHAPE))
    node.set('legs', freshList(association.legs, LEG_SHAPE))
    if (association.cifs) node.set('cifs', freshList(association.cifs, CIF_SHAPE))
    return node
  },
  update: (node, association) => {
    setIfChanged(node, 'name', association.name)
    reconcileList(node.get('attributes') as Y.Array<YNode>, association.attributes, REF_SHAPE)
    reconcileList(node.get('legs') as Y.Array<YNode>, association.legs, LEG_SHAPE)
    // Une association d'avant les CIF n'a pas encore de liste : elle naît à la première.
    const cifs = node.get('cifs')
    if (cifs instanceof Y.Array) reconcileList(cifs as Y.Array<YNode>, association.cifs ?? [], CIF_SHAPE)
    else if (association.cifs) node.set('cifs', freshList(association.cifs, CIF_SHAPE))
  },
}

const SPECIALIZATION_SHAPE: ListShape<Specialization> = {
  id: (specialization) => specialization.id,
  create: (specialization) => {
    const node: YNode = new Y.Map()
    node.set('id', specialization.id)
    node.set('parentId', specialization.parentId)
    node.set('childIds', freshList(specialization.childIds, CHILD_SHAPE))
    node.set('coverage', specialization.coverage)
    node.set('disjunction', specialization.disjunction)
    return node
  },
  update: (node, specialization) => {
    setIfChanged(node, 'parentId', specialization.parentId)
    reconcileList(node.get('childIds') as Y.Array<YNode>, specialization.childIds, CHILD_SHAPE)
    setIfChanged(node, 'coverage', specialization.coverage)
    setIfChanged(node, 'disjunction', specialization.disjunction)
  },
}

function reconcileLayout(map: Y.Map<Position>, layout: McdLayout): void {
  for (const id of [...map.keys()]) {
    if (!(id in layout)) {
      map.delete(id)
    }
  }
  for (const [id, position] of Object.entries(layout)) {
    const current = map.get(id)
    if (!current || current.x !== position.x || current.y !== position.y) {
      map.set(id, { x: position.x, y: position.y })
    }
  }
}

/* ------------------------------------------------------------------ */
/* Fusion des étapes d'historique                                     */

/**
 * Les actions continues (frappe dans un champ, déplacement aux flèches)
 * se fondent en une seule étape tant qu'elles visent la même cible. La
 * règle est celle d'avant Yjs, mot pour mot.
 *
 * Un geste de souris, lui, porte un jeton : toutes ses images partagent
 * alors une seule étape, quelles que soient les cibles touchées, et
 * annuler recule du geste entier. Le préfixe évite toute collision avec
 * l'identifiant d'un nœud.
 */
function actionSignature(action: McdAction): string | null {
  switch (action.type) {
    case 'RENAME_ENTITY':
    case 'RENAME_ASSOCIATION':
      return `${action.type}:${action.id}`
    case 'UPDATE_PROPERTY':
      return `${action.type}:${action.propertyId}`
    case 'SET_LEG_ROLE':
      return `${action.type}:${action.legId}`
    case 'MOVE_NODE':
      return action.gesture === undefined ? `${action.type}:${action.id}` : `GESTURE:${action.gesture}`
    case 'MOVE_NODES':
      return action.gesture === undefined ? null : `GESTURE:${action.gesture}`
    case 'MOVE_UML_NODES':
      if (action.gesture !== undefined) return `GESTURE:${action.gesture}`
      return action.moves.length === 1 ? `${action.type}:${action.moves[0]!.id}` : null
    default:
      return null
  }
}

/* ------------------------------------------------------------------ */

/**
 * Aligne l'historique Yjs sur celui de l'état : le début commun reste,
 * la suite est remplacée. On n'ajoute qu'en fin, donc deux pairs qui
 * notent chacun un changement gardent les deux.
 */
function reconcileLog(array: Y.Array<ConventionLogEntry>, log: readonly ConventionLogEntry[]): void {
  const current = array.toArray()
  let shared = 0
  while (shared < current.length && shared < log.length && JSON.stringify(current[shared]) === JSON.stringify(log[shared])) shared += 1
  if (shared < current.length) array.delete(shared, current.length - shared)
  if (shared < log.length) array.insert(shared, log.slice(shared).map((entry) => ({ ...entry, changes: entry.changes.map((change) => ({ ...change })) })))
}

export function createModelDoc(initial: McdEditorState, options: ModelDocOptions = {}): ModelDoc {
  const doc = new Y.Doc()
  /*
   * Chaque liste est une racine du document, nommée. C'est ce qui rend
   * la co-édition possible : une racine est la même chez tous les pairs,
   * sans que personne ait à la créer. Des listes rangées dans une Y.Map
   * seraient créées par chacun, et la fusion n'en garderait qu'une, donc
   * jetterait le modèle de l'autre.
   */
  const roots: McdRoots = {
    properties: doc.getArray<YNode>('properties'),
    entities: doc.getArray<YNode>('entities'),
    associations: doc.getArray<YNode>('associations'),
    specializations: doc.getArray<YNode>('specializations'),
  }
  const layoutMap = doc.getMap<Position>('layout')
  // Disposition de la vue UML : une racine à part, qu'un pair d'avant ignore.
  const umlLayoutMap = doc.getMap<Position>('umlLayout')
  const physicalMap = doc.getMap<string | boolean>('physical')
  // Actions des clés et style du script (2.1) : une racine à part, qu'un
  // pair plus ancien n'efface pas en réécrivant `physical`.
  const sqlOptionsMap = doc.getMap<string>('sqlOptions')
  const placements = doc.getMap<string | null>('placements')
  // Conventions du modèle : une racine à part, qu'un pair d'avant ignore
  // sans l'effacer.
  const conventionsMap = doc.getMap<string | boolean>('conventions')
  // Règles de nommage (révision 2) : encore une racine à part. Un pair en
  // 2.0.14 efface de `conventions` les clés qu'il ne connaît pas, il
  // ignore celle-ci.
  const namingMap = doc.getMap<string | boolean>('namingConventions')
  // Historique des conventions : une racine de plus, qu'un ancien pair ignore.
  const conventionsLogArray = doc.getArray<ConventionLogEntry>('conventionsLog')
  function readConventionsLog(): ConventionLogEntry[] | undefined {
    const log = parseConventionsLog(conventionsLogArray.toArray())
    return log.length > 0 ? log : undefined
  }
  function readConventions(): ModelConventions | undefined {
    const tableNames: Record<string, string> = {}
    for (const [key, value] of conventionsMap) {
      if (key.startsWith('table:') && typeof value === 'string') tableNames[key.slice(6)] = value
    }
    const keyNames: Record<string, string> = {}
    for (const [key, value] of namingMap) {
      if (key.startsWith('key:') && typeof value === 'string') keyNames[key.slice(4)] = value
    }
    return parseConventions({
      sharedAttributeNames: conventionsMap.get('sharedAttributeNames'),
      customTableNames: conventionsMap.get('customTableNames'),
      pluralTables: conventionsMap.get('pluralTables'),
      tableNames,
      revision: namingMap.get('revision') === true ? 2 : undefined,
      foreignKeyFormat: namingMap.get('foreignKeyFormat'),
      singularKeys: namingMap.get('singularKeys'),
      tableCase: namingMap.get('tableCase'),
      tablePrefix: namingMap.get('tablePrefix'),
      junctionNames: namingMap.get('junctionNames'),
      columnCase: namingMap.get('columnCase'),
      mldNotation: namingMap.get('mldNotation'),
      keyNames,
    })
  }
  function readPhysical() {
    const dialect = physicalMap.get('dialect')
    if (!dialect) return undefined
    const overrides: Record<string, string> = {}, identity: Record<string, boolean> = {}
    for (const [key, value] of physicalMap) {
      if (key.startsWith('type:') && typeof value === 'string') overrides[key.slice(5)] = value
      if (key.startsWith('identity:') && typeof value === 'boolean') identity[key.slice(9)] = value
    }
    const foreignKeyActions: Record<string, Record<string, string>> = {}
    for (const [key, value] of sqlOptionsMap) {
      const [side, group] = key.startsWith('delete:') ? ['onDelete', key.slice(7)] : key.startsWith('update:') ? ['onUpdate', key.slice(7)] : [null, '']
      if (side) foreignKeyActions[group] = { ...foreignKeyActions[group], [side]: value }
    }
    const sqlStyle = { quoting: sqlOptionsMap.get('quoting'), keywords: sqlOptionsMap.get('keywords'), constraintNames: sqlOptionsMap.get('constraintNames') }
    return parseMpdSettings({ dialect, overrides, identity, inheritance: physicalMap.get('inheritance'), foreignKeyActions, sqlStyle }) ?? undefined
  }
  /** Vide : absente de l'état, comme dans un document d'avant. */
  function readUmlLayout(): McdLayout | undefined {
    return umlLayoutMap.size > 0 ? readLayout(umlLayoutMap) : undefined
  }
  function normalizedMcd() {
    const mcd = readMcd(roots), used = new Set<string>()
    const conventions = readConventions()
    if (conventions) mcd.conventions = conventions
    const owners = [...mcd.entities, ...mcd.associations]
    for (const owner of owners) owner.attributes = owner.attributes.filter(ref => {
      const claim = placements.get(ref.propertyId)
      if (claim !== undefined && claim !== owner.id) return false
      if (used.has(ref.propertyId)) return false
      used.add(ref.propertyId); return true
    })
    return mcd
  }
  const awareness = new Awareness(doc)

  // Document rempli par le réseau : il naît vide et se remplit à la
  // synchronisation. Deux pairs qui sèmeraient le même contenu
  // insèreraient chacun leurs éléments, et la fusion doublerait tout.
  if (options.seed !== false) {
    doc.transact(() => write(initial), ADOPT_ORIGIN)
  }

  function write(state: McdEditorState): void {
    reconcileList(roots.properties, state.mcd.properties, PROPERTY_SHAPE)
    reconcileList(roots.entities, state.mcd.entities, ENTITY_SHAPE)
    reconcileList(roots.associations, state.mcd.associations, ASSOCIATION_SHAPE)
    reconcileList(roots.specializations, state.mcd.specializations ?? [], SPECIALIZATION_SHAPE)
    reconcileLayout(layoutMap, state.layout)
    reconcileLayout(umlLayoutMap, state.umlLayout ?? {})
    const conventions = state.mcd.conventions ?? {}
    const conventionValues = new Map<string, string | boolean>()
    if (conventions.sharedAttributeNames) conventionValues.set('sharedAttributeNames', true)
    if (conventions.customTableNames) conventionValues.set('customTableNames', true)
    if (conventions.pluralTables) conventionValues.set('pluralTables', conventions.pluralTables)
    for (const [id, name] of Object.entries(conventions.tableNames ?? {})) conventionValues.set('table:' + id, name)
    for (const key of conventionsMap.keys()) if (!conventionValues.has(key)) conventionsMap.delete(key)
    for (const [key, value] of conventionValues) if (conventionsMap.get(key) !== value) conventionsMap.set(key, value)
    const namingValues = new Map<string, string | boolean>()
    if (conventions.revision === 2) namingValues.set('revision', true)
    if (conventions.foreignKeyFormat) namingValues.set('foreignKeyFormat', conventions.foreignKeyFormat)
    if (conventions.singularKeys) namingValues.set('singularKeys', true)
    if (conventions.tableCase) namingValues.set('tableCase', conventions.tableCase)
    if (conventions.tablePrefix) namingValues.set('tablePrefix', conventions.tablePrefix)
    if (conventions.junctionNames) namingValues.set('junctionNames', conventions.junctionNames)
    if (conventions.columnCase) namingValues.set('columnCase', conventions.columnCase)
    if (conventions.mldNotation) namingValues.set('mldNotation', conventions.mldNotation)
    for (const [id, name] of Object.entries(conventions.keyNames ?? {})) namingValues.set('key:' + id, name)
    for (const key of namingMap.keys()) if (!namingValues.has(key)) namingMap.delete(key)
    for (const [key, value] of namingValues) if (namingMap.get(key) !== value) namingMap.set(key, value)
    reconcileLog(conventionsLogArray, state.conventionsLog ?? [])
    if (state.mpd) {
      const values = new Map<string, string | boolean>([['dialect', state.mpd.dialect]])
      if (state.mpd.inheritance) values.set('inheritance', state.mpd.inheritance)
      for (const [id, value] of Object.entries(state.mpd.overrides)) values.set('type:' + id, value)
      for (const [id, value] of Object.entries(state.mpd.identity ?? {})) values.set('identity:' + id, value)
      for (const key of physicalMap.keys()) if (!values.has(key)) physicalMap.delete(key)
      for (const [key, value] of values) if (physicalMap.get(key) !== value) physicalMap.set(key, value)
      const options = new Map<string, string>()
      for (const [group, actions] of Object.entries(state.mpd.foreignKeyActions ?? {})) {
        if (actions.onDelete) options.set('delete:' + group, actions.onDelete)
        if (actions.onUpdate) options.set('update:' + group, actions.onUpdate)
      }
      for (const [key, value] of Object.entries(state.mpd.sqlStyle ?? {})) if (value) options.set(key, value)
      for (const key of sqlOptionsMap.keys()) if (!options.has(key)) sqlOptionsMap.delete(key)
      for (const [key, value] of options) if (sqlOptionsMap.get(key) !== value) sqlOptionsMap.set(key, value)
    }
  }

  const undoManager = new Y.UndoManager(
    [roots.properties, roots.entities, roots.associations, roots.specializations, layoutMap, umlLayoutMap, physicalMap, sqlOptionsMap, placements, conventionsMap, namingMap, conventionsLogArray],
    {
      trackedOrigins: new Set([LOCAL_ORIGIN]),
      captureTimeout: MERGE_WINDOW_MS,
    },
  )

  // Deux moitiés mises en cache à part : un déplacement de nœud ne doit
  // pas faire revalider le modèle, comme avant Yjs.
  let cachedMcd: Mcd = normalizedMcd()
  let cachedLayout: McdLayout = readLayout(layoutMap)
  let cachedUmlLayout = readUmlLayout()
  let cachedPhysical = readPhysical()
  let cachedLog = readConventionsLog()
  let logDirty = false
  const assemble = (): McdEditorState => ({ mcd: cachedMcd, layout: cachedLayout, ...(cachedPhysical ? { mpd: cachedPhysical } : {}), ...(cachedUmlLayout ? { umlLayout: cachedUmlLayout } : {}), ...(cachedLog ? { conventionsLog: cachedLog } : {}) })
  let cachedState: McdEditorState = assemble()
  let mcdDirty = false
  let layoutDirty = false
  let umlLayoutDirty = false
  let physicalDirty = false
  let changed = false
  let lastSignature: string | null = null

  const listeners = new Set<() => void>()

  for (const root of [roots.properties, roots.entities, roots.associations, roots.specializations]) {
    root.observeDeep(() => {
      mcdDirty = true
      changed = true
    })
  }
  layoutMap.observe(() => {
    layoutDirty = true
    changed = true
  })
  physicalMap.observe(() => { physicalDirty = true; changed = true })
  sqlOptionsMap.observe(() => { physicalDirty = true; changed = true })
  umlLayoutMap.observe(() => { umlLayoutDirty = true; changed = true })
  placements.observe(() => { mcdDirty = true; changed = true })
  conventionsMap.observe(() => { mcdDirty = true; changed = true })
  namingMap.observe(() => { mcdDirty = true; changed = true })
  conventionsLogArray.observe(() => { logDirty = true; changed = true })
  // Une transaction, un avertissement : les observateurs se contentent
  // de marquer ce qui a bougé.
  doc.on('afterTransaction', () => {
    if (!changed) {
      return
    }
    changed = false
    for (const listener of [...listeners]) {
      listener()
    }
  })

  const snapshot = (): McdEditorState => {
    if (!mcdDirty && !layoutDirty && !physicalDirty && !umlLayoutDirty && !logDirty) {
      return cachedState
    }
    if (mcdDirty) {
      cachedMcd = normalizedMcd()
      mcdDirty = false
    }
    if (layoutDirty) {
      cachedLayout = readLayout(layoutMap)
      layoutDirty = false
    }
    if (physicalDirty) cachedPhysical = readPhysical()
    if (umlLayoutDirty) { cachedUmlLayout = readUmlLayout(); umlLayoutDirty = false }
    if (logDirty) { cachedLog = readConventionsLog(); logDirty = false }
    cachedState = assemble(); physicalDirty = false
    return cachedState
  }

  /** Yjs n'offre pas de limite de pile : on la tient à la main. */
  const trimHistory = (): void => {
    const excess = undoManager.undoStack.length - HISTORY_LIMIT
    if (excess > 0) {
      undoManager.undoStack.splice(0, excess)
    }
  }

  return {
    snapshot,

    apply: (action) => {
      const signature = actionSignature(action)
      // Cible différente, ou action qui ne se fond jamais : on referme
      // l'étape en cours avant d'écrire la suivante.
      if (signature === null || signature !== lastSignature) {
        undoManager.stopCapturing()
      }
      lastSignature = signature
      const next = mcdReducer(snapshot(), action)
      doc.transact(() => {
        write(next)
        if (action.type === 'MOVE_PROPERTY' && next !== cachedState) placements.set(action.propertyId, action.ownerId)
        if (action.type === 'PLACE_PROPERTY' && next !== cachedState) placements.set(action.propertyId, action.ownerId)
        if (action.type === 'REMOVE_ATTRIBUTE' && [...cachedState.mcd.entities, ...cachedState.mcd.associations].find(o => o.id === action.ownerId)?.attributes.some(a => a.propertyId === action.propertyId)) placements.set(action.propertyId, null)
      }, LOCAL_ORIGIN)
      trimHistory()
    },

    undo: () => {
      undoManager.undo()
      lastSignature = null
    },

    redo: () => {
      undoManager.redo()
      lastSignature = null
    },

    canUndo: () => undoManager.undoStack.length > 0,
    canRedo: () => undoManager.redoStack.length > 0,

    adopt: (state) => {
      doc.transact(() => write(state), ADOPT_ORIGIN)
      // Ce n'est pas une modification de l'utilisateur : il n'y a rien à
      // annuler, ni avant ni après.
      undoManager.clear()
      lastSignature = null
    },

    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    sync: {
      stateVector: () => Y.encodeStateVector(doc),
      diffSince: (vector) => Y.encodeStateAsUpdate(doc, vector),
      applyRemote: (update) => {
        Y.applyUpdate(doc, update, REMOTE_ORIGIN)
      },
      onLocalUpdate: (listener) => {
        const handler = (update: Uint8Array, origin: unknown) => {
          // Ce qui vient du réseau ne repart pas sur le réseau.
          if (origin !== REMOTE_ORIGIN) {
            listener(update)
          }
        }
        doc.on('update', handler)
        return () => doc.off('update', handler)
      },
      awareness,
    },

    destroy: () => {
      awareness.destroy()
      undoManager.destroy()
      doc.destroy()
    },
  }
}
