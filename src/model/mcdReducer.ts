import { parseSqlType, conceptualTypeFor } from './sqlTypes'
import type { ForeignKeyAction, InheritanceStrategy, MpdSettings, SqlDialect, SqlStyle } from './mpd'
import { DEFAULT_MPD_SETTINGS } from './mpd'
import { t } from "../i18n/runtime"
import type {
  Association,
  PropertyRef,
  AttributeType,
  Cardinality,
  Entity,
  FunctionalConstraint,
  Leg,
  Mcd,
  ModelConventions,
  Property,
  PropertyStatus,
  Specialization,
  SpecializationCoverage,
  SpecializationDisjunction,
} from './mcd'
import type { McdLayout, Position } from './layout'
import { findEntity, findPlacement, findProperty, findSpecialization, specializationOfChild, specializationsOf } from './queries'
import { newId } from '../lib/id'
import { normalizeConventions } from './conventions'
import { appendToLog, diffConventions, restoreConvention } from './conventionsLog'
import type { ConventionLogEntry, ConventionStamp, ConventionValue } from './conventionsLog'

/**
 * État applicatif : le MCD (source de vérité) et le layout (positions).
 * Toute action utilisateur passe par ce reducer pur ; l'affichage
 * React Flow est ensuite recalculé à partir de cet état.
 */
export interface McdEditorState {
  mcd: Mcd
  layout: McdLayout
  /** Réglages physiques, hors du MCD mais partagés dans le même document. */
  mpd?: MpdSettings
  /**
   * Positions choisies dans la vue UML, à part de celles du MCD. Absente :
   * chaque classe prend la place de son entité, comme avant.
   */
  umlLayout?: McdLayout
  /** Historique des changements de conventions (`conventionsLog.ts`). Absent : aucun changement noté. */
  conventionsLog?: ConventionLogEntry[]
}

/** Modification partielle d'une propriété du dictionnaire. */
export interface PropertyPatch {
  name?: string
  type?: AttributeType
  size?: number | undefined
  status?: PropertyStatus | undefined
}

export type McdAction =
  | { type: 'ADD_ENTITY'; position: Position }
  | { type: 'ADD_ASSOCIATION'; position: Position }
  | { type: 'ADD_LEG'; associationId: string; entityId: string }
  /*
   * `gesture` n'appartient pas au modèle : c'est le jeton du geste en
   * cours, qui sert au seul découpage de l'historique. Le réducteur
   * l'ignore, et il ne part jamais dans le fichier enregistré.
   */
  | { type: 'MOVE_NODE'; id: string; position: Position; gesture?: string }
  | { type: 'MOVE_NODES'; moves: { id: string; position: Position }[]; gesture?: string }
  | { type: 'DELETE_ENTITY'; id: string }
  | { type: 'DELETE_DICTIONARY_TABLE'; id: string }
  | { type: 'DELETE_ASSOCIATION'; id: string }
  | { type: 'DELETE_LEG'; id: string }
  | { type: 'RENAME_ENTITY'; id: string; name: string }
  | { type: 'RENAME_ASSOCIATION'; id: string; name: string }
  // Dictionnaire central : la propriété est définie une seule fois.
  | { type: 'SET_DIALECT'; dialect: SqlDialect }
  | { type: 'SET_SQL_TYPE'; propertyId: string; value: string }
  | { type: 'SET_IDENTITY'; propertyId: string; value: boolean }
  | { type: 'MOVE_PROPERTY'; propertyId: string; ownerId: string | null; beforeId?: string }
  | { type: 'ADD_PROPERTY' }
  | { type: 'UPDATE_PROPERTY'; propertyId: string; patch: PropertyPatch }
  | { type: 'DELETE_PROPERTY'; propertyId: string }
  // Placements : une propriété dans au plus un porteur.
  | { type: 'ADD_ATTRIBUTE'; ownerId: string }
  | { type: 'PLACE_PROPERTY'; ownerId: string; propertyId: string }
  | { type: 'REMOVE_ATTRIBUTE'; ownerId: string; propertyId: string }
  | { type: 'SET_ATTRIBUTE_IDENTIFIER'; entityId: string; propertyId: string; isIdentifier: boolean }
  | { type: 'SET_LEG_CARDINALITY'; legId: string; cardinality: Cardinality }
  | { type: 'SET_LEG_ROLE'; legId: string; role: string | undefined }
  | { type: 'SET_LEG_RELATIVE'; legId: string; relative: boolean }
  // CIF d'une association n-aire : l'identifiant vient de l'appelant.
  | { type: 'ADD_CIF'; associationId: string; id: string; targetLegId: string; sourceLegIds: string[] }
  | { type: 'SET_CIF'; associationId: string; id: string; targetLegId: string; sourceLegIds: string[] }
  | { type: 'DELETE_CIF'; associationId: string; id: string }
  // Spécialisation : une mère, des filles, deux contraintes.
  /*
   * L'identifiant vient de l'appelant, qui peut ainsi sélectionner le
   * symbole créé. Sans position au layout, le symbole se dessine sous sa
   * mère et la suit, jusqu'à ce qu'on le déplace.
   */
  | { type: 'ADD_SPECIALIZATION'; id: string; parentId: string }
  | { type: 'DELETE_SPECIALIZATION'; id: string }
  | { type: 'ATTACH_SPECIALIZATION_CHILD'; id: string; entityId: string }
  | { type: 'DETACH_SPECIALIZATION_CHILD'; id: string; entityId: string }
  | { type: 'SET_SPECIALIZATION_CONSTRAINT'; id: string; coverage: SpecializationCoverage; disjunction: SpecializationDisjunction }
  | { type: 'SET_INHERITANCE_STRATEGY'; strategy: InheritanceStrategy }
  /** ON DELETE ou ON UPDATE d'une clé étrangère (groupe de la patte). null : NO ACTION. */
  | { type: 'SET_FOREIGN_KEY_ACTION'; group: string; side: 'onDelete' | 'onUpdate'; action: ForeignKeyAction | null }
  /** Écriture du script SQL : guillemets, casse des mots-clés, noms de contraintes. */
  | { type: 'SET_SQL_STYLE'; style: SqlStyle }
  // Conventions : `stamp` (qui, quand) inscrit le changement dans l'historique.
  | { type: 'SET_CONVENTIONS'; conventions: ModelConventions; stamp?: ConventionStamp }
  | { type: 'SET_TABLE_NAME'; ownerId: string; name: string; stamp?: ConventionStamp }
  /** Nom d'une entité dans ses clés étrangères (conventions). Vide : le calcul. */
  | { type: 'SET_KEY_NAME'; entityId: string; name: string; stamp?: ConventionStamp }
  /** Remet un réglage précis à une valeur, depuis l'historique. */
  | { type: 'RESTORE_CONVENTION'; rule: string; value: ConventionValue; stamp?: ConventionStamp }
  // Vue UML : la disposition seule, jamais le modèle.
  | { type: 'MOVE_UML_NODES'; moves: { id: string; position: Position }[]; gesture?: string }
  | { type: 'RESET_UML_LAYOUT' }

/** Premier nom « base N » non encore utilisé. */
function nextName(base: string, usedNames: string[]): string {
  let n = 1
  while (usedNames.includes(`${base} ${n}`)) {
    n += 1
  }
  return `${base} ${n}`
}

/** Nouvelle propriété au nom unique dans le dictionnaire. */
function newProperty(mcd: Mcd, base: string, type: AttributeType): Property {
  return {
    id: newId(),
    name: nextName(
      base,
      mcd.properties.map((p) => p.name),
    ),
    type,
  }
}

function withEntity(
  state: McdEditorState,
  id: string,
  update: (entity: Entity) => Entity,
): McdEditorState {
  return {
    ...state,
    mcd: {
      ...state.mcd,
      entities: state.mcd.entities.map((e) => (e.id === id ? update(e) : e)),
    },
  }
}

function withAssociation(
  state: McdEditorState,
  id: string,
  update: (association: Association) => Association,
): McdEditorState {
  return {
    ...state,
    mcd: {
      ...state.mcd,
      associations: state.mcd.associations.map((a) => (a.id === id ? update(a) : a)),
    },
  }
}

/** Applique une transformation aux références du porteur (entité ou association). */
function withOwnerAttributes(
  state: McdEditorState,
  ownerId: string,
  update: (attributes: PropertyRef[]) => PropertyRef[],
): McdEditorState {
  if (state.mcd.entities.some((e) => e.id === ownerId)) {
    return withEntity(state, ownerId, (e) => ({ ...e, attributes: update(e.attributes) }))
  }
  return withAssociation(state, ownerId, (a) => ({ ...a, attributes: update(a.attributes) }))
}

function withLeg(
  state: McdEditorState,
  legId: string,
  update: (leg: Leg) => Leg,
): McdEditorState {
  return {
    ...state,
    mcd: {
      ...state.mcd,
      associations: state.mcd.associations.map((a) =>
        a.legs.some((l) => l.id === legId)
          ? { ...a, legs: a.legs.map((l) => (l.id === legId ? update(l) : l)) }
          : a,
      ),
    },
  }
}

/** Remplace les CIF d'une association, champ absent quand il n'y en a plus. */
function withCifs(association: Association, cifs: FunctionalConstraint[]): Association {
  const { cifs: _cifs, ...rest } = association
  void _cifs
  return cifs.length > 0 ? { ...rest, cifs } : rest
}

/**
 * Garde les pattes retenues. Les CIF suivent : une patte retirée quitte
 * les sources, et une CIF sans cible ou sans source disparaît.
 */
function keepLegs(association: Association, keep: (leg: Leg) => boolean): Association {
  const legs = association.legs.filter(keep)
  const ids = new Set(legs.map((leg) => leg.id))
  const cifs = (association.cifs ?? [])
    .map((cif) => ({ ...cif, sourceLegIds: cif.sourceLegIds.filter((id) => ids.has(id)) }))
    .filter((cif) => ids.has(cif.targetLegId) && cif.sourceLegIds.length > 0)
  return withCifs({ ...association, legs }, cifs)
}

/** Remplace la liste des spécialisations, absente quand elle est vide. */
function withSpecializations(mcd: Mcd, specializations: Specialization[]): Mcd {
  const rest: Mcd = { properties: mcd.properties, entities: mcd.entities, associations: mcd.associations }
  return specializations.length > 0 ? { ...rest, specializations } : rest
}

function updateSpecialization(
  state: McdEditorState,
  id: string,
  update: (specialization: Specialization) => Specialization,
): McdEditorState {
  if (!findSpecialization(state.mcd, id)) return state
  return {
    ...state,
    mcd: withSpecializations(
      state.mcd,
      specializationsOf(state.mcd).map((s) => (s.id === id ? update(s) : s)),
    ),
  }
}

function reduceModel(state: McdEditorState, action: McdAction): McdEditorState {
  switch (action.type) {
    // Disposition UML : traitée par `mcdReducer`, avant le modèle.
    case 'MOVE_UML_NODES': case 'RESET_UML_LAYOUT': return state
    case 'SET_INHERITANCE_STRATEGY': return { ...state, mpd: { ...(state.mpd ?? DEFAULT_MPD_SETTINGS), inheritance: action.strategy } }
    case 'SET_FOREIGN_KEY_ACTION': {
      const mpd = state.mpd ?? DEFAULT_MPD_SETTINGS
      const actions = { ...mpd.foreignKeyActions?.[action.group] }
      if (action.action) actions[action.side] = action.action
      else delete actions[action.side]
      const all = { ...mpd.foreignKeyActions, [action.group]: actions }
      if (!actions.onDelete && !actions.onUpdate) delete all[action.group]
      const { foreignKeyActions: _previous, ...rest } = mpd
      void _previous
      return { ...state, mpd: Object.keys(all).length > 0 ? { ...rest, foreignKeyActions: all } : rest }
    }
    case 'SET_SQL_STYLE': {
      const { sqlStyle: _previous, ...rest } = state.mpd ?? DEFAULT_MPD_SETTINGS
      void _previous
      const style = Object.fromEntries(Object.entries(action.style).filter(([, value]) => value !== undefined))
      return { ...state, mpd: Object.keys(style).length > 0 ? { ...rest, sqlStyle: style } : rest }
    }
    case 'SET_CONVENTIONS': return changeConventions(state, action.conventions, action.stamp)
    case 'SET_KEY_NAME': {
      const current = state.mcd.conventions ?? {}
      return changeConventions(state, { ...current, keyNames: { ...current.keyNames, [action.entityId]: action.name } }, action.stamp)
    }
    case 'SET_TABLE_NAME': {
      const current = state.mcd.conventions ?? {}
      return changeConventions(state, { ...current, tableNames: { ...current.tableNames, [action.ownerId]: action.name } }, action.stamp)
    }
    case 'RESTORE_CONVENTION':
      return changeConventions(state, restoreConvention(state.mcd.conventions, action.rule, action.value), action.stamp)
    case 'ADD_SPECIALIZATION': {
      if (!findEntity(state.mcd, action.parentId) || findSpecialization(state.mcd, action.id)) return state
      // Contrainte par défaut : X, exclusive et partielle, la plus courante.
      const specialization: Specialization = {
        id: action.id,
        parentId: action.parentId,
        childIds: [],
        coverage: 'partielle',
        disjunction: 'exclusive',
      }
      return {
        ...state,
        mcd: withSpecializations(state.mcd, [...specializationsOf(state.mcd), specialization]),
      }
    }
    case 'DELETE_SPECIALIZATION': {
      if (!findSpecialization(state.mcd, action.id)) return state
      const layout = { ...state.layout }
      delete layout[action.id]
      return {
        ...state,
        mcd: withSpecializations(state.mcd, specializationsOf(state.mcd).filter((s) => s.id !== action.id)),
        layout,
      }
    }
    case 'ATTACH_SPECIALIZATION_CHILD': {
      // Refus silencieux : la mère elle-même, une entité inconnue, ou une
      // entité déjà fille quelque part (pas d'héritage multiple).
      const specialization = findSpecialization(state.mcd, action.id)
      if (
        !specialization ||
        specialization.parentId === action.entityId ||
        !findEntity(state.mcd, action.entityId) ||
        specializationOfChild(state.mcd, action.entityId)
      ) {
        return state
      }
      return updateSpecialization(state, action.id, (s) => ({ ...s, childIds: [...s.childIds, action.entityId] }))
    }
    case 'DETACH_SPECIALIZATION_CHILD':
      return updateSpecialization(state, action.id, (s) => ({ ...s, childIds: s.childIds.filter((id) => id !== action.entityId) }))
    case 'SET_SPECIALIZATION_CONSTRAINT':
      return updateSpecialization(state, action.id, (s) => ({ ...s, coverage: action.coverage, disjunction: action.disjunction }))
    case 'SET_DIALECT': return { ...state, mpd: { ...(state.mpd ?? DEFAULT_MPD_SETTINGS), dialect: action.dialect } }
    case 'SET_SQL_TYPE': {
      const settings = state.mpd ?? DEFAULT_MPD_SETTINGS
      const overrides = { ...settings.overrides }
      if (action.value.trim()) overrides[action.propertyId] = action.value.trim()
      else delete overrides[action.propertyId]
      const spec = parseSqlType(action.value)
      const mcd = spec ? { ...state.mcd, properties: state.mcd.properties.map(p => p.id === action.propertyId ? { ...p, type: conceptualTypeFor(spec) } : p) } : state.mcd
      return { ...state, mcd, mpd: { ...settings, overrides } }
    }
    case 'SET_IDENTITY': return { ...state, mpd: { ...(state.mpd ?? DEFAULT_MPD_SETTINGS), identity: { ...state.mpd?.identity, [action.propertyId]: action.value } } }
    case 'MOVE_PROPERTY': {
      if (!findProperty(state.mcd, action.propertyId)) return state
      const owners = [...state.mcd.entities, ...state.mcd.associations]
      if (action.ownerId !== null && !owners.some(o => o.id === action.ownerId)) return state
      const placement = findPlacement(state.mcd, action.propertyId)
      const identifier = placement?.owner.attributes.find(a => a.propertyId === action.propertyId)?.isIdentifier ?? false
      const update = <T extends Entity | Association>(owner: T): T => {
        if (owner.id !== placement?.owner.id && owner.id !== action.ownerId) return owner
        const attributes = owner.attributes.map((a, index) => ({ ...a, order: a.order ?? index * 1024 })).filter(a => a.propertyId !== action.propertyId)
        if (owner.id === action.ownerId) {
          const at = action.beforeId ? attributes.findIndex(a => a.propertyId === action.beforeId) : -1
          const position = at < 0 ? attributes.length : at
          const left = attributes[position - 1]?.order ?? ((attributes[position]?.order ?? 0) - 2048)
          const right = attributes[position]?.order ?? (left + 2048)
          attributes.splice(position, 0, { order: (left + right) / 2, propertyId: action.propertyId, isIdentifier: state.mcd.entities.some(e => e.id === owner.id) && identifier })
        }
        return { ...owner, attributes }
      }
      return { ...state, mcd: { ...state.mcd, entities: state.mcd.entities.map(update), associations: state.mcd.associations.map(update) } }
    }
    case 'ADD_ENTITY': {
      // Une entité naît avec une propriété identifiant placée, pour
      // respecter les invariants (au moins un attribut, un identifiant).
      const property = newProperty(state.mcd, 'id', 'entier')
      const entity: Entity = {
        id: newId(),
        name: nextName(
          t("Entite"),
          state.mcd.entities.map((e) => e.name),
        ),
        attributes: [{ propertyId: property.id, isIdentifier: true }],
      }
      return {
        mcd: {
          ...state.mcd,
          properties: [...state.mcd.properties, property],
          entities: [...state.mcd.entities, entity],
        },
        layout: { ...state.layout, [entity.id]: action.position },
      }
    }

    case 'ADD_ASSOCIATION': {
      const association: Association = {
        id: newId(),
        name: nextName(
          t("Association"),
          state.mcd.associations.map((a) => a.name),
        ),
        attributes: [],
        legs: [],
      }
      return {
        mcd: { ...state.mcd, associations: [...state.mcd.associations, association] },
        layout: { ...state.layout, [association.id]: action.position },
      }
    }

    case 'ADD_LEG': {
      // Cardinalité par défaut (1,1), éditable dans l'inspecteur.
      return {
        ...state,
        mcd: {
          ...state.mcd,
          associations: state.mcd.associations.map((a) =>
            a.id === action.associationId
              ? {
                  ...a,
                  legs: [
                    ...a.legs,
                    {
                      id: newId(),
                      entityId: action.entityId,
                      cardinality: { min: 1, max: 1 },
                    },
                  ],
                }
              : a,
          ),
        },
      }
    }

    case 'MOVE_NODE': {
      // Le déplacement ne touche que le layout, jamais le modèle.
      return {
        ...state,
        layout: { ...state.layout, [action.id]: action.position },
      }
    }

    case 'MOVE_NODES': {
      // Glisser groupé : une seule action, et toutes les images d'un
      // même geste se fondent en une seule étape d'undo.
      const layout = { ...state.layout }
      for (const move of action.moves) {
        layout[move.id] = move.position
      }
      return { ...state, layout }
    }

    case 'DELETE_DICTIONARY_TABLE': {
      const entity = state.mcd.entities.find(e => e.id === action.id)
      if (!entity) return state
      // On prend les propriétés encore présentes dans la table au moment de confirmer.
      const removed = new Set(entity.attributes.map(a => a.propertyId))
      const next = reduceModel(state, { type: 'DELETE_ENTITY', id: action.id })
      const settings = state.mpd
      const mpd = settings ? { ...settings, overrides: Object.fromEntries(Object.entries(settings.overrides).filter(([id]) => !removed.has(id))), ...(settings.identity ? { identity: Object.fromEntries(Object.entries(settings.identity).filter(([id]) => !removed.has(id))) } : {}) } : undefined
      return { ...next, mcd: { ...next.mcd, properties: next.mcd.properties.filter(p => !removed.has(p.id)) }, ...(mpd ? { mpd } : {}) }
    }
    case 'DELETE_ENTITY': {
      // Retire aussi les pattes qui référencent l'entité (pas de lien
      // orphelin). Ses propriétés restent au dictionnaire, non placées.
      const layout = { ...state.layout }
      delete layout[action.id]
      // Les positions d'étiquettes des pattes supprimées partent aussi.
      for (const association of state.mcd.associations) {
        for (const leg of association.legs) {
          if (leg.entityId === action.id) {
            delete layout[leg.id]
          }
        }
      }
      // Une spécialisation sans sa mère disparaît, une fille supprimée est détachée.
      const specializations = specializationsOf(state.mcd)
        .filter((s) => {
          if (s.parentId !== action.id) return true
          delete layout[s.id]
          return false
        })
        .map((s) => (s.childIds.includes(action.id) ? { ...s, childIds: s.childIds.filter((id) => id !== action.id) } : s))
      return {
        mcd: withSpecializations({
          ...state.mcd,
          entities: state.mcd.entities.filter((e) => e.id !== action.id),
          associations: state.mcd.associations.map((a) =>
            a.legs.some((l) => l.entityId === action.id) ? keepLegs(a, (l) => l.entityId !== action.id) : a,
          ),
        }, specializations),
        layout,
      }
    }

    case 'DELETE_ASSOCIATION': {
      const layout = { ...state.layout }
      delete layout[action.id]
      const association = state.mcd.associations.find((a) => a.id === action.id)
      for (const leg of association?.legs ?? []) {
        delete layout[leg.id]
      }
      return {
        mcd: {
          ...state.mcd,
          associations: state.mcd.associations.filter((a) => a.id !== action.id),
        },
        layout,
      }
    }

    case 'DELETE_LEG': {
      const layout = { ...state.layout }
      delete layout[action.id]
      return {
        mcd: {
          ...state.mcd,
          associations: state.mcd.associations.map((a) =>
            a.legs.some((l) => l.id === action.id) ? keepLegs(a, (l) => l.id !== action.id) : a,
          ),
        },
        layout,
      }
    }

    case 'RENAME_ENTITY': {
      return withEntity(state, action.id, (e) => ({ ...e, name: action.name }))
    }

    case 'RENAME_ASSOCIATION': {
      return withAssociation(state, action.id, (a) => ({ ...a, name: action.name }))
    }

    case 'ADD_PROPERTY': {
      return {
        ...state,
        mcd: {
          ...state.mcd,
          properties: [...state.mcd.properties, newProperty(state.mcd, t("propriete"), 'texte')],
        },
      }
    }

    case 'UPDATE_PROPERTY': {
      return {
        ...state,
        mcd: {
          ...state.mcd,
          properties: state.mcd.properties.map((p) =>
            p.id === action.propertyId ? { ...p, ...action.patch } : p,
          ),
        },
      }
    }

    case 'DELETE_PROPERTY': {
      // Suppression définitive : la propriété quitte le dictionnaire
      // et son placement éventuel disparaît avec elle.
      const dropRef = (refs: PropertyRef[]) =>
        refs.filter((ref) => ref.propertyId !== action.propertyId)
      return {
        ...state,
        mcd: {
          ...state.mcd,
          properties: state.mcd.properties.filter((p) => p.id !== action.propertyId),
          entities: state.mcd.entities.map((e) => ({ ...e, attributes: dropRef(e.attributes) })),
          associations: state.mcd.associations.map((a) => ({
            ...a,
            attributes: dropRef(a.attributes),
          })),
        },
      }
    }

    case 'ADD_ATTRIBUTE': {
      // Crée une propriété au dictionnaire et la place dans le porteur.
      const property = newProperty(state.mcd, t("propriete"), 'texte')
      const placed = withOwnerAttributes(
        { ...state, mcd: { ...state.mcd, properties: [...state.mcd.properties, property] } },
        action.ownerId,
        (attributes) => [...attributes, { propertyId: property.id, isIdentifier: false }],
      )
      return placed
    }

    case 'PLACE_PROPERTY': {
      // Unicité par construction : refus silencieux si la propriété
      // n'existe pas ou est déjà placée quelque part.
      if (
        !findProperty(state.mcd, action.propertyId) ||
        findPlacement(state.mcd, action.propertyId)
      ) {
        return state
      }
      return withOwnerAttributes(state, action.ownerId, (attributes) => [
        ...attributes,
        { propertyId: action.propertyId, isIdentifier: false },
      ])
    }

    case 'REMOVE_ATTRIBUTE': {
      // Retire le placement ; la propriété reste au dictionnaire.
      return withOwnerAttributes(state, action.ownerId, (attributes) =>
        attributes.filter((ref) => ref.propertyId !== action.propertyId),
      )
    }

    case 'SET_ATTRIBUTE_IDENTIFIER': {
      return withEntity(state, action.entityId, (e) => ({
        ...e,
        attributes: e.attributes.map((ref) =>
          ref.propertyId === action.propertyId
            ? { ...ref, isIdentifier: action.isIdentifier }
            : ref,
        ),
      }))
    }

    case 'SET_LEG_CARDINALITY': {
      return withLeg(state, action.legId, (l) => ({ ...l, cardinality: action.cardinality }))
    }

    case 'SET_LEG_RELATIVE': {
      // Faux : le champ disparait, la patte redevient ordinaire.
      return withLeg(state, action.legId, ({ relative: _relative, ...leg }) => {
        void _relative
        return action.relative ? { ...leg, relative: true } : leg
      })
    }

    case 'ADD_CIF': {
      const cif: FunctionalConstraint = { id: action.id, sourceLegIds: action.sourceLegIds, targetLegId: action.targetLegId }
      // Un identifiant déjà pris : l'action est sans effet, pas de doublon.
      return withAssociation(state, action.associationId, (a) =>
        a.cifs?.some((existing) => existing.id === action.id) ? a : withCifs(a, [...(a.cifs ?? []), cif]),
      )
    }

    case 'SET_CIF': {
      // La cible ne peut pas être sa propre source.
      const sourceLegIds = action.sourceLegIds.filter((id) => id !== action.targetLegId)
      return withAssociation(state, action.associationId, (a) =>
        withCifs(a, (a.cifs ?? []).map((cif) => (cif.id === action.id ? { ...cif, targetLegId: action.targetLegId, sourceLegIds } : cif))),
      )
    }

    case 'DELETE_CIF': {
      return withAssociation(state, action.associationId, (a) => withCifs(a, (a.cifs ?? []).filter((cif) => cif.id !== action.id)))
    }

    case 'SET_LEG_ROLE': {
      return withLeg(state, action.legId, (l) => ({ ...l, role: action.role }))
    }
  }
}

/** Les actions du MCD conservent les réglages physiques, y compris lors d'une création. */
export function mcdReducer(state: McdEditorState, action: McdAction): McdEditorState {
  if (action.type === 'MOVE_UML_NODES') {
    const umlLayout = { ...state.umlLayout }
    for (const move of action.moves) umlLayout[move.id] = move.position
    return { ...state, umlLayout }
  }
  if (action.type === 'RESET_UML_LAYOUT') {
    if (!state.umlLayout) return state
    const { umlLayout: _cleared, ...rest } = state
    void _cleared
    return rest
  }
  const reduced = reduceModel(state, action)
  const next = state.mpd && !reduced.mpd ? { ...reduced, mpd: state.mpd } : reduced
  return state.umlLayout ? withUmlLayout(next, state.umlLayout, next.mcd !== state.mcd) : next
}

/**
 * Garde la disposition UML après une action du MCD. Si le modèle a changé,
 * les positions d'un élément disparu s'en vont : entité, association, ou
 * classe-association (`<association>-classe`, voir `uml.ts`).
 */
function withUmlLayout(next: McdEditorState, umlLayout: McdLayout, modelChanged: boolean): McdEditorState {
  if (!modelChanged) return next.umlLayout === umlLayout ? next : { ...next, umlLayout }
  const known = new Set<string>()
  for (const entity of next.mcd.entities) known.add(entity.id)
  for (const association of next.mcd.associations) { known.add(association.id); known.add(`${association.id}-classe`) }
  const kept = Object.entries(umlLayout).filter(([id]) => known.has(id))
  if (kept.length === Object.keys(umlLayout).length) return { ...next, umlLayout }
  if (kept.length === 0) {
    const { umlLayout: _gone, ...rest } = next
    void _gone
    return rest
  }
  return { ...next, umlLayout: Object.fromEntries(kept) }
}

/** Nouvelles conventions, et leur trace dans l'historique quand on sait qui change. */
function changeConventions(state: McdEditorState, conventions: ModelConventions, stamp: ConventionStamp | undefined): McdEditorState {
  const mcd = withConventions(state.mcd, conventions)
  const changes = stamp ? diffConventions(state.mcd.conventions, mcd.conventions) : []
  if (!stamp || changes.length === 0) return { ...state, mcd }
  const conventionsLog = appendToLog(state.conventionsLog ?? [], { ...stamp, changes })
  if (conventionsLog.length > 0) return { ...state, mcd, conventionsLog }
  const { conventionsLog: _empty, ...rest } = state
  void _empty
  return { ...rest, mcd }
}

/** Conventions vides : le champ disparaît, le document reste en Merise classique. */
function withConventions(mcd: Mcd, conventions: ModelConventions): Mcd {
  const normalized = normalizeConventions(conventions)
  const { conventions: _previous, ...rest } = mcd
  void _previous
  return normalized ? { ...rest, conventions: normalized } : rest
}
