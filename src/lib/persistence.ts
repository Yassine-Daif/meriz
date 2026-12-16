import { t } from "../i18n/runtime"
import type {
  Association,
  PropertyRef,
  Cardinality,
  Entity,
  FunctionalConstraint,
  Leg,
  Mcd,
  ModelConventions,
  Property,
  Specialization,
} from '../model/mcd'
import { ATTRIBUTE_TYPES, COLUMN_CASES, FOREIGN_KEY_FORMATS, JUNCTION_NAMES, MLD_NOTATIONS, PLURAL_LANGUAGES, TABLE_CASES, isPropertyStatus } from '../model/mcd'
import { normalizeConventions, upgradeConventions } from '../model/conventions'
import { parseConventionsLog } from '../model/conventionsLog'
import type { ConventionLogEntry } from '../model/conventionsLog'
import type { McdLayout, Position } from '../model/layout'
import type { McdEditorState } from '../model/mcdReducer'
import type { ForeignKeyActions, MpdSettings, SqlStyle } from '../model/mpd'
import { FOREIGN_KEY_ACTIONS, INHERITANCE_STRATEGIES } from '../model/mpd'

/**
 * Format de fichier Meriz : le modèle et ses positions, plus un champ
 * `format` et un champ `version` pour le contrôle de forme à
 * l'ouverture et les évolutions futures.
 *
 * Version 2 : dictionnaire central des propriétés (`properties`),
 * les entités et associations portent des références. Champ optionnel
 * `mpd` : la seule partie éditable du MPD (dialecte et surcharges de
 * types), la structure restant dérivée du MCD. Champ optionnel `name` :
 * le nom du document, conservé d'un export à une réimportation.
 * Version 3 : la version 2 plus la modélisation avancée, l'héritage
 * (`mcd.specializations`, facultatif), l'identification relative
 * (`relative` sur une patte) et les CIF (`cifs` sur une association). Elle n'est écrite que pour un modèle qui
 * s'en sert : sinon le fichier reste en version 2, lisible par les
 * versions de Meriz d'avant. Une version d'avant refuse alors un fichier
 * en version 3 au lieu d'en perdre le sens sans le dire.
 * Champ optionnel `mcd.conventions` (même version) : les conventions du
 * modèle. Une version d'avant l'ignore et affiche l'erreur d'homonymie.
 * Version 1 (attributs définis en ligne) : encore ouvrable, migrée
 * automatiquement à la lecture.
 */
export const MERIZ_FORMAT = 'meriz-mcd'
export const MERIZ_VERSION = 3
const MERIZ_VERSION_WITHOUT_INHERITANCE = 2

export interface MerizFile {
  format: typeof MERIZ_FORMAT
  version: typeof MERIZ_VERSION | typeof MERIZ_VERSION_WITHOUT_INHERITANCE
  name?: string
  mcd: Mcd
  layout: McdLayout
  mpd?: MpdSettings
  /**
   * Positions de la vue UML, écrites seulement si on en a choisi. La
   * version ne change pas : une version d'avant ignore le champ.
   */
  umlLayout?: McdLayout
  /** Historique des conventions, écrit seulement s'il y en a un. Même version. */
  conventionsLog?: ConventionLogEntry[]
}

/**
 * Réglages MPD absents ou mal formés : null, sans faire échouer
 * l'ouverture. Nom absent ou vide : null.
 */
export type ParseResult =
  | { ok: true; state: McdEditorState; mpdSettings: MpdSettings | null; name: string | null }
  | { ok: false; error: string }

/** Le modèle utilise-t-il ce que seule la version 3 sait porter ? */
function needsVersion3(mcd: Mcd): boolean {
  return (
    (mcd.specializations?.length ?? 0) > 0 ||
    mcd.associations.some((a) => (a.cifs?.length ?? 0) > 0 || a.legs.some((leg) => leg.relative))
  )
}

/** Sérialise l'état complet (nom, modèle, positions, réglages MPD) en JSON indenté. */
export function serializeModel(
  state: McdEditorState,
  mpdSettings: MpdSettings,
  name?: string,
): string {
  const file: MerizFile = {
    format: MERIZ_FORMAT,
    version: needsVersion3(state.mcd) ? MERIZ_VERSION : MERIZ_VERSION_WITHOUT_INHERITANCE,
    name,
    mcd: state.mcd,
    layout: state.layout,
    mpd: mpdSettings,
    ...(state.umlLayout && Object.keys(state.umlLayout).length > 0 ? { umlLayout: state.umlLayout } : {}),
    ...(state.conventionsLog && state.conventionsLog.length > 0 ? { conventionsLog: state.conventionsLog } : {}),
  }
  return JSON.stringify(file, null, 2)
}

const MERIZ_EXTENSION = '.meriz.json'

/**
 * Nom de fichier proposé à l'export : le nom du document, sans les
 * caractères interdits par les systèmes de fichiers.
 */
export function fileNameFor(name: string): string {
  const safe = name.replace(/[\\/:*?"<>|]/g, '-').trim()
  return `${safe === '' ? 'modele' : safe}${MERIZ_EXTENSION}`
}

/** Nom de document déduit d'un nom de fichier importé. */
export function nameFromFileName(fileName: string): string {
  const base = fileName.replace(/\.meriz\.json$/i, '').replace(/\.json$/i, '').trim()
  return base === '' ? t("Document importé") : base
}

function parseName(raw: unknown): string | null {
  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Contrôle de forme des réglages MPD : dialecte connu, surcharges texte. */
export function parseMpdSettings(raw: unknown): MpdSettings | null {
  if (!isRecord(raw) || (raw.dialect !== 'mysql' && raw.dialect !== 'postgresql' && raw.dialect !== 'sqlite')) {
    return null
  }
  const overrides: Record<string, string> = {}
  if (isRecord(raw.overrides)) {
    for (const [key, value] of Object.entries(raw.overrides)) {
      if (typeof value === 'string') {
        overrides[key] = value
      }
    }
  }
  const identity: Record<string, boolean> = {}
  if (isRecord(raw.identity)) for (const [key, value] of Object.entries(raw.identity)) if (typeof value === 'boolean') identity[key] = value
  const inheritance = INHERITANCE_STRATEGIES.find((strategy) => strategy === raw.inheritance)
  // Actions des clés et style du script : une valeur inconnue est écartée.
  const action = (value: unknown) => FOREIGN_KEY_ACTIONS.find((candidate) => candidate === value)
  const foreignKeyActions: Record<string, ForeignKeyActions> = {}
  if (isRecord(raw.foreignKeyActions)) {
    for (const [group, value] of Object.entries(raw.foreignKeyActions)) {
      if (!isRecord(value)) continue
      const onDelete = action(value.onDelete), onUpdate = action(value.onUpdate)
      if (onDelete || onUpdate) foreignKeyActions[group] = { ...(onDelete ? { onDelete } : {}), ...(onUpdate ? { onUpdate } : {}) }
    }
  }
  const style = isRecord(raw.sqlStyle) ? raw.sqlStyle : {}
  const sqlStyle: SqlStyle = {
    ...(style.quoting === 'needed' ? { quoting: 'needed' } : {}),
    ...(style.keywords === 'lower' ? { keywords: 'lower' } : {}),
    ...(style.constraintNames === 'laravel' ? { constraintNames: 'laravel' } : {}),
  }
  return {
    dialect: raw.dialect, overrides,
    ...(Object.keys(identity).length ? { identity } : {}),
    ...(inheritance ? { inheritance } : {}),
    ...(Object.keys(foreignKeyActions).length ? { foreignKeyActions } : {}),
    ...(Object.keys(sqlStyle).length ? { sqlStyle } : {}),
  }
}

/**
 * Conventions du modèle : une aide de confort, jamais une raison de
 * refuser un fichier. Une valeur inconnue (version plus récente) est
 * ignorée, et rien de valable : Merise classique. Un document Souple
 * d'avant la révision 2 reçoit les nouveaux défauts du style Souple.
 */
export function parseConventions(raw: unknown): ModelConventions | undefined {
  if (!isRecord(raw)) return undefined
  const names = (value: unknown): Record<string, string> => {
    const result: Record<string, string> = {}
    if (isRecord(value)) for (const [id, name] of Object.entries(value)) if (typeof name === 'string') result[id] = name
    return result
  }
  const pick = <T extends string>(values: readonly T[], value: unknown): T | undefined => values.find((candidate) => candidate === value)
  const pluralTables = pick(PLURAL_LANGUAGES, raw.pluralTables)
  const foreignKeyFormat = pick(FOREIGN_KEY_FORMATS, raw.foreignKeyFormat)
  const tableCase = pick(TABLE_CASES, raw.tableCase)
  const junctionNames = pick(JUNCTION_NAMES, raw.junctionNames)
  const columnCase = pick(COLUMN_CASES, raw.columnCase)
  const mldNotation = pick(MLD_NOTATIONS, raw.mldNotation)
  const parsed = normalizeConventions({
    ...(raw.sharedAttributeNames === true ? { sharedAttributeNames: true } : {}),
    ...(raw.customTableNames === true ? { customTableNames: true } : {}),
    ...(pluralTables ? { pluralTables } : {}),
    ...(foreignKeyFormat ? { foreignKeyFormat } : {}),
    ...(raw.singularKeys === true ? { singularKeys: true } : {}),
    ...(tableCase ? { tableCase } : {}),
    ...(typeof raw.tablePrefix === 'string' ? { tablePrefix: raw.tablePrefix.slice(0, 20) } : {}),
    ...(junctionNames ? { junctionNames } : {}),
    ...(columnCase ? { columnCase } : {}),
    ...(mldNotation ? { mldNotation } : {}),
    tableNames: names(raw.tableNames),
    keyNames: names(raw.keyNames),
  })
  if (!parsed) return undefined
  // La révision lue dans le fichier, pas celle que normalize vient de poser.
  const read: ModelConventions = { ...parsed }
  if (raw.revision !== 2) delete read.revision
  return normalizeConventions(upgradeConventions(read))
}

function isAttributeType(value: unknown): boolean {
  return typeof value === 'string' && (ATTRIBUTE_TYPES as readonly string[]).includes(value)
}

function isProperty(value: unknown): value is Property {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    isAttributeType(value.type) &&
    (value.size === undefined ||
      (typeof value.size === 'number' && Number.isInteger(value.size) && value.size > 0))
  )
}

function isPropertyRef(value: unknown): value is PropertyRef {
  return (
    isRecord(value) &&
    typeof value.propertyId === 'string' &&
    typeof value.isIdentifier === 'boolean' &&
    (value.order === undefined || (typeof value.order === 'number' && Number.isFinite(value.order)))
  )
}

/**
 * Revérification à l'exécution de l'invariant sur les cardinalités :
 * seules (0,1), (1,1), (0,n), (1,n) sont acceptées à l'import.
 */
function isCardinality(value: unknown): value is Cardinality {
  return (
    isRecord(value) && (value.min === 0 || value.min === 1) && (value.max === 1 || value.max === 'n')
  )
}

function isLeg(value: unknown): value is Leg {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.entityId === 'string' &&
    isCardinality(value.cardinality) &&
    (value.role === undefined || typeof value.role === 'string') &&
    (value.relative === undefined || value.relative === true)
  )
}

function isEntity(value: unknown): value is Entity {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    Array.isArray(value.attributes) &&
    value.attributes.every(isPropertyRef)
  )
}

function isCif(value: unknown): value is FunctionalConstraint {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.targetLegId === 'string' &&
    Array.isArray(value.sourceLegIds) &&
    value.sourceLegIds.every((id) => typeof id === 'string')
  )
}

function isAssociation(value: unknown): value is Association {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    Array.isArray(value.attributes) &&
    value.attributes.every(isPropertyRef) &&
    Array.isArray(value.legs) &&
    value.legs.every(isLeg) &&
    (value.cifs === undefined || (Array.isArray(value.cifs) && value.cifs.every(isCif)))
  )
}

function isSpecialization(value: unknown): value is Specialization {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.parentId === 'string' &&
    Array.isArray(value.childIds) &&
    value.childIds.every((id) => typeof id === 'string') &&
    (value.coverage === 'totale' || value.coverage === 'partielle') &&
    (value.disjunction === 'exclusive' || value.disjunction === 'recouvrement')
  )
}

function isPosition(value: unknown): value is Position {
  return (
    isRecord(value) &&
    typeof value.x === 'number' &&
    Number.isFinite(value.x) &&
    typeof value.y === 'number' &&
    Number.isFinite(value.y)
  )
}

function isLayout(value: unknown): value is McdLayout {
  return isRecord(value) && Object.values(value).every(isPosition)
}

/* ------------------------------------------------------------------ */
/* Version 1 : attributs définis en ligne, migrés vers le dictionnaire */

interface LegacyAttribute {
  id: string
  name: string
  type: Property['type']
  isIdentifier: boolean
}

function isLegacyAttribute(value: unknown): value is LegacyAttribute {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    isAttributeType(value.type) &&
    typeof value.isIdentifier === 'boolean'
  )
}

interface LegacyOwner {
  id: string
  name: string
  attributes: LegacyAttribute[]
}

function isLegacyEntity(value: unknown): value is LegacyOwner {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    Array.isArray(value.attributes) &&
    value.attributes.every(isLegacyAttribute)
  )
}

function isLegacyAssociation(value: unknown): value is LegacyOwner & { legs: Leg[] } {
  if (!isRecord(value)) {
    return false
  }
  const legs = value.legs
  return Array.isArray(legs) && legs.every(isLeg) && isLegacyEntity(value)
}

/**
 * Migration v1 → v2 : chaque attribut en ligne devient une propriété
 * du dictionnaire (id conservé) référencée par son porteur d'origine.
 * Deux attributs homonymes ne peuvent pas fusionner (une propriété se
 * place au plus une fois) : le second est suffixé du nom du porteur.
 */
function migrateV1(entities: LegacyOwner[], associations: (LegacyOwner & { legs: Leg[] })[]): Mcd {
  const properties: Property[] = []
  const usedNames = new Set<string>()
  const uniquePropertyName = (name: string, ownerName: string): string => {
    let candidate = name
    if (usedNames.has(candidate.toLowerCase())) {
      candidate = `${name}_${ownerName}`
    }
    let n = 2
    while (usedNames.has(candidate.toLowerCase())) {
      candidate = `${name}_${ownerName}${n}`
      n += 1
    }
    usedNames.add(candidate.toLowerCase())
    return candidate
  }
  const toRefs = (attributes: LegacyAttribute[], ownerName: string): PropertyRef[] =>
    attributes.map((attribute) => {
      properties.push({
        id: attribute.id,
        name: uniquePropertyName(attribute.name, ownerName),
        type: attribute.type,
      })
      return { propertyId: attribute.id, isIdentifier: attribute.isIdentifier }
    })

  const migratedEntities: Entity[] = entities.map((e) => ({
    id: e.id,
    name: e.name,
    attributes: toRefs(e.attributes, e.name),
  }))
  const migratedAssociations: Association[] = associations.map((a) => ({
    id: a.id,
    name: a.name,
    attributes: toRefs(a.attributes, a.name),
    legs: a.legs,
  }))

  return { properties, entities: migratedEntities, associations: migratedAssociations }
}

/* ------------------------------------------------------------------ */

/**
 * Contrôle de forme d'un fichier ouvert. Ne lève jamais d'exception :
 * retourne soit l'état prêt à charger, soit un message d'erreur clair.
 * La validation Merise (invariants) n'est pas faite ici : un modèle
 * bien formé mais invalide se charge, et le panneau de validation
 * affiche ses problèmes.
 */
export function parseModelFile(text: string): ParseResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: t("Ce fichier n'est pas un JSON lisible.") }
  }

  if (!isRecord(raw)) {
    return { ok: false, error: t("Ce fichier n'a pas la structure d'un modèle Meriz.") }
  }
  if (raw.format !== MERIZ_FORMAT) {
    return {
      ok: false,
      error: t("Ce fichier n'est pas un modèle Meriz (champ « format » attendu : « {0} »).", [MERIZ_FORMAT]),
    }
  }

  const rawMcd = raw.mcd
  if (!isRecord(rawMcd) || !Array.isArray(rawMcd.entities) || !Array.isArray(rawMcd.associations)) {
    return {
      ok: false,
      error: t("Le modèle du fichier est mal formé (entités ou associations manquantes)."),
    }
  }
  if (!isLayout(raw.layout)) {
    return { ok: false, error: t("Les positions du fichier (layout) sont mal formées.") }
  }

  if (raw.version === 1) {
    // Ancien format : attributs en ligne, migrés vers le dictionnaire.
    const entities: LegacyOwner[] = []
    for (const value of rawMcd.entities) {
      if (!isLegacyEntity(value)) {
        return { ok: false, error: t("Le fichier (version 1) contient une entité mal formée.") }
      }
      entities.push(value)
    }
    const associations: (LegacyOwner & { legs: Leg[] })[] = []
    for (const value of rawMcd.associations) {
      if (!isLegacyAssociation(value)) {
        return { ok: false, error: t("Le fichier (version 1) contient une association mal formée.") }
      }
      associations.push(value)
    }
    return {
      ok: true,
      state: { mcd: migrateV1(entities, associations), layout: raw.layout },
      mpdSettings: null,
      name: null,
    }
  }

  if (raw.version !== MERIZ_VERSION && raw.version !== MERIZ_VERSION_WITHOUT_INHERITANCE) {
    return {
      ok: false,
      error: t("Version de fichier non prise en charge (attendu : 1, 2 ou 3)."),
    }
  }

  if (!Array.isArray(rawMcd.properties)) {
    return { ok: false, error: t("Le dictionnaire des propriétés est manquant ou mal formé.") }
  }
  const properties: Property[] = []
  for (const value of rawMcd.properties) {
    if (!isProperty(value)) {
      return { ok: false, error: t("Le fichier contient une propriété mal formée.") }
    }
    // Statut de relecture : une aide, jamais une raison de refuser un
    // fichier. Une valeur inconnue (version plus récente) est retirée.
    if (value.status !== undefined && !isPropertyStatus(value.status)) {
      const copy = { ...value }
      delete copy.status
      properties.push(copy)
    } else {
      properties.push(value)
    }
  }

  const entities: Entity[] = []
  for (const value of rawMcd.entities) {
    if (!isEntity(value)) {
      return { ok: false, error: t("Le fichier contient une entité mal formée.") }
    }
    entities.push(value)
  }

  const associations: Association[] = []
  for (const value of rawMcd.associations) {
    if (!isAssociation(value)) {
      return {
        ok: false,
        error:
          t("Le fichier contient une association mal formée (attributs, pattes ou cardinalités invalides)."),
      }
    }
    // Les CIF ne se lisent qu'en version 3, et une liste vide disparaît.
    const { cifs, ...association } = value
    associations.push(
      raw.version === MERIZ_VERSION && cifs && cifs.length > 0
        ? { ...association, cifs: cifs.map((cif) => ({ id: cif.id, sourceLegIds: [...cif.sourceLegIds], targetLegId: cif.targetLegId })) }
        : association,
    )
  }

  // Spécialisations et identification relative n'existent qu'en version 3.
  const specializations: Specialization[] = []
  if (raw.version === MERIZ_VERSION) {
    if (rawMcd.specializations !== undefined && !Array.isArray(rawMcd.specializations)) {
      return { ok: false, error: t("Les spécialisations du fichier sont manquantes ou mal formées.") }
    }
    for (const value of rawMcd.specializations ?? []) {
      if (!isSpecialization(value)) {
        return { ok: false, error: t("Le fichier contient une spécialisation mal formée.") }
      }
      specializations.push({ id: value.id, parentId: value.parentId, childIds: [...value.childIds], coverage: value.coverage, disjunction: value.disjunction })
    }
  }

  if (raw.version !== MERIZ_VERSION) {
    for (const association of associations) {
      association.legs = association.legs.map(({ relative: _relative, ...leg }) => {
        void _relative
        return leg
      })
    }
  }

  // Conventions : facultatives, lues quelle que soit la version 2 ou 3.
  const conventions = parseConventions(rawMcd.conventions)
  const conventionsLog = parseConventionsLog(raw.conventionsLog)

  return {
    ok: true,
    state: {
      mcd: { properties, entities, associations, ...(specializations.length > 0 ? { specializations } : {}), ...(conventions ? { conventions } : {}) },
      layout: raw.layout,
      // Positions UML mal formées : ignorées, le fichier s'ouvre quand même.
      ...(isLayout(raw.umlLayout) && Object.keys(raw.umlLayout).length > 0 ? { umlLayout: raw.umlLayout } : {}),
      ...(conventionsLog.length > 0 ? { conventionsLog } : {}),
    },
    mpdSettings: parseMpdSettings(raw.mpd),
    name: parseName(raw.name),
  }
}
