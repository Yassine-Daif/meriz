/**
 * Modèle conceptuel de données (MCD) Merise.
 *
 * Source de vérité unique de l'application. Structure pure :
 * aucune dépendance à React Flow, aucune coordonnée de dessin
 * (les positions vivent dans `layout.ts`). Tout est sérialisable
 * en JSON sans perte.
 *
 * Les invariants de validité sont listés dans `invariants.md`.
 */

/**
 * Vocabulaire fermé des types d'attributs, au niveau conceptuel.
 * Le mapping vers les types SQL se fera plus tard, au niveau MPD.
 * La liste runtime sert aux contrôles d'édition ; le type en dérive,
 * les deux restent donc toujours synchronisés.
 */
export const ATTRIBUTE_TYPES = [
  'texte',
  'entier',
  'decimal',
  'booleen',
  'date',
  'datetime',
  'heure',
] as const

export type AttributeType = (typeof ATTRIBUTE_TYPES)[number]

/**
 * Cardinalité d'une patte : couple (min, max).
 * Seules combinaisons possibles : (0,1), (1,1), (0,n), (1,n).
 */
export interface Cardinality {
  min: 0 | 1
  max: 1 | 'n'
}

/**
 * Propriété du dictionnaire central : un nom et un type conceptuel,
 * définis une seule fois. Les entités et les associations la
 * référencent au lieu de la redéfinir. Une propriété peut exister
 * dans le dictionnaire sans être placée nulle part.
 */
export interface Property {
  id: string
  name: string
  type: AttributeType
  /**
   * Longueur (nombre de caractères), surtout utile pour `texte` :
   * elle dimensionnera le VARCHAR au MPD. Absente = défaut (255).
   */
  size?: number
  /**
   * Statut de relecture pendant l'épuration du dictionnaire. Une aide
   * pour l'élève, jamais une règle : il ne change pas la validité du
   * modèle. Absent = propriété pas encore relue.
   */
  status?: PropertyStatus
}

/**
 * Épuration du dictionnaire : on chasse les synonymes (deux noms, une
 * information), les polysèmes (un nom, plusieurs sens) et les
 * redondances (une information déjà là, ou calculable).
 */
export const PROPERTY_STATUSES = ['a-verifier', 'synonyme', 'polyseme', 'redondance', 'propre'] as const
export type PropertyStatus = (typeof PROPERTY_STATUSES)[number]

export function isPropertyStatus(value: unknown): value is PropertyStatus {
  return typeof value === 'string' && (PROPERTY_STATUSES as readonly string[]).includes(value)
}

/**
 * Référence d'une propriété placée dans une entité ou une association.
 * Règle d'unicité Merise : une propriété est placée dans au plus un
 * porteur. `isIdentifier` est un rôle du placement, pas une nature de
 * la propriété ; il vaut toujours false côté association.
 * Plusieurs références marquées forment un identifiant composé.
 */
export interface PropertyRef {
  /** Position stable dans le porteur, optionnelle pour les anciens fichiers. */
  order?: number
  propertyId: string
  isIdentifier: boolean
}

/** Entité : objet du domaine, porte des attributs (références). */
export interface Entity {
  id: string
  name: string
  attributes: PropertyRef[]
}

/**
 * Patte : connexion entre une association et une entité.
 * `role` nomme le rôle joué par l'entité, indispensable pour une
 * association réflexive (plusieurs pattes vers la même entité).
 */
export interface Leg {
  id: string
  entityId: string
  cardinality: Cardinality
  role?: string
  /**
   * Identification relative : l'entité au bout de cette patte est
   * identifiée en partie par l'entité en face (une ligne de commande par
   * sa commande, plus son numéro de ligne). La patte est alors (1,1),
   * sur une association binaire. Absent quand la patte est ordinaire.
   */
  relative?: true
}

/**
 * Contrainte d'intégrité fonctionnelle (CIF) sur une association d'au
 * moins trois pattes : une occurrence de chaque entité source détermine
 * au plus une occurrence de l'entité cible. Dans livrer(Fournisseur,
 * Produit, Magasin), {Produit, Magasin} → Fournisseur dit qu'un produit
 * est livré dans un magasin par un seul fournisseur. Les pattes sont
 * désignées par leur id, ce qui distingue les rôles d'un réflexif.
 */
export interface FunctionalConstraint {
  id: string
  sourceLegIds: string[]
  targetLegId: string
}

/**
 * Association : lien entre entités (au moins deux pattes).
 * Peut porter des attributs (`attributes` éventuellement vide).
 * `cifs` est absent d'une association sans CIF, ce qui garde intacte la
 * forme des fichiers écrits avant elles.
 */
export interface Association {
  id: string
  name: string
  attributes: PropertyRef[]
  legs: Leg[]
  cifs?: FunctionalConstraint[]
}

/**
 * Couverture d'une spécialisation : totale si toute occurrence de la
 * mère est aussi une occurrence d'au moins une fille, partielle sinon.
 */
export type SpecializationCoverage = 'totale' | 'partielle'

/**
 * Disjonction d'une spécialisation : exclusive si une occurrence de la
 * mère appartient à au plus une fille, recouvrement si elle peut
 * appartenir à plusieurs.
 */
export type SpecializationDisjunction = 'exclusive' | 'recouvrement'

/**
 * Spécialisation (héritage) : une entité mère se spécialise en entités
 * filles. Une fille hérite des attributs et de l'identifiant de sa mère,
 * elle ne déclare pas d'identifiant propre. Les deux contraintes donnent
 * les notations usuelles : XT (exclusive et totale, une partition),
 * X (exclusive et partielle), T (recouvrement et totale), et aucune
 * notation pour le recouvrement partiel.
 */
export interface Specialization {
  id: string
  parentId: string
  childIds: string[]
  coverage: SpecializationCoverage
  disjunction: SpecializationDisjunction
}

/**
 * Racine du modèle : le dictionnaire central des propriétés (liste
 * maîtresse) puis les entités et associations qui les référencent.
 * `specializations` est absent d'un modèle sans héritage, ce qui garde
 * intacte la forme des fichiers écrits avant lui.
 */
export interface Mcd {
  properties: Property[]
  entities: Entity[]
  associations: Association[]
  specializations?: Specialization[]
  /**
   * Conventions du document. Absentes : Merise classique, comme avant.
   * Voir `conventions.ts`.
   */
  conventions?: ModelConventions
}

/** Langue de la règle de pluriel des noms de table. */
export const PLURAL_LANGUAGES = ['fr', 'en'] as const
export type PluralLanguage = (typeof PLURAL_LANGUAGES)[number]

/**
 * Habitudes de modélisation choisies pour un document. Meriz part de
 * Merise, mais toutes les écoles n'enseignent pas pareil : chaque règle
 * assouplit un point précis, et rien n'est actif par défaut. Le code
 * teste les règles, jamais le nom d'un style.
 */
export interface ModelConventions {
  /**
   * Deux propriétés du dictionnaire peuvent porter le même nom (`id`,
   * `createdAt`), chacune placée dans son porteur. Une propriété reste
   * placée au plus une fois.
   */
  sharedAttributeNames?: true
  /** Un nom de table au choix, par entité et par association. */
  customTableNames?: true
  /** Tables d'entité au pluriel, selon la règle de cette langue. */
  pluralTables?: PluralLanguage
  /** Noms de table choisis, par id de porteur. Lus si `customTableNames`. */
  tableNames?: Record<string, string>
  /**
   * Révision des conventions. Posée par un client qui connaît les règles
   * de nommage ci-dessous : sans elle, un document Souple d'avant reçoit
   * les nouveaux défauts du style Souple à la lecture.
   */
  revision?: 2
  /** Écriture des clés étrangères : toujours le nom de l'entité visée, dans ce format. */
  foreignKeyFormat?: ForeignKeyFormat
  /** Le nom de l'entité passe au singulier dans les clés (Places → place). */
  singularKeys?: true
  /** Nom choisi dans les clés, par id d'entité. Gagne sur le calcul. */
  keyNames?: Record<string, string>
  /** Écriture des noms de table calculés. Un nom choisi reste tel quel. */
  tableCase?: TableCase
  /** Préfixe des noms de table calculés (`tbl_`). */
  tablePrefix?: string
  /** Nom des tables de jonction. Absent : le nom de l'association. */
  junctionNames?: JunctionNames
  /** Écriture des colonnes venues des attributs. */
  columnCase?: ColumnCase
  /** Notation du MLD : étiquettes PK et FK. Absente : souligné et # (notation française). */
  mldNotation?: MldNotation
}

/** place_id, id_place, placeId, PlaceId. */
export const FOREIGN_KEY_FORMATS = ['entity_key', 'key_entity', 'camel', 'pascal'] as const
export type ForeignKeyFormat = (typeof FOREIGN_KEY_FORMATS)[number]
/** people, PEOPLE, People. */
export const TABLE_CASES = ['snake', 'upper', 'pascal'] as const
export type TableCase = (typeof TABLE_CASES)[number]
/** people_places, ou les entités au singulier par ordre alphabétique (place_person). */
export const JUNCTION_NAMES = ['tables', 'entities-sorted'] as const
export type JunctionNames = (typeof JUNCTION_NAMES)[number]
/** first_name, firstName. */
export const COLUMN_CASES = ['snake', 'camel'] as const
export type ColumnCase = (typeof COLUMN_CASES)[number]
/** PK et FK écrits en toutes lettres, plutôt que souligné et #. */
export const MLD_NOTATIONS = ['pk-fk'] as const
export type MldNotation = (typeof MLD_NOTATIONS)[number]
