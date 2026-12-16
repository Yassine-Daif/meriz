import { t } from '../i18n/runtime'
import type { Mcd } from '../model/mcd'
import type { ConventionValue } from '../model/conventionsLog'

/**
 * Les mots des conventions, à un seul endroit : les listes de l'écran
 * des conventions et l'historique des changements les partagent.
 */

/** Choix d'une liste : la valeur et son libellé, traduit à l'affichage. */
export interface NamingOption {
  value: string
  label: () => string
}

export const TABLE_CASE_OPTIONS: readonly NamingOption[] = [
  { value: 'snake', label: () => t("Minuscules : order_lines") },
  { value: 'upper', label: () => t("Majuscules : ORDER_LINES") },
  { value: 'pascal', label: () => t("Collé, majuscules : OrderLines") },
]
export const JUNCTION_OPTIONS: readonly NamingOption[] = [
  { value: 'tables', label: () => t("Les deux tables : people_places") },
  { value: 'entities-sorted', label: () => t("Les deux entités, ordre alphabétique : place_person") },
]
export const FOREIGN_KEY_OPTIONS: readonly NamingOption[] = [
  { value: 'entity_key', label: () => t("Entité puis identifiant : place_id") },
  { value: 'key_entity', label: () => t("Identifiant puis entité : id_place") },
  { value: 'camel', label: () => t("Collé : placeId") },
  { value: 'pascal', label: () => t("Collé, majuscules : PlaceId") },
]
export const MLD_NOTATION_OPTIONS: readonly NamingOption[] = [
  { value: 'pk-fk', label: () => t("Étiquettes PK et FK : id PK, place_id FK") },
]
export const COLUMN_CASE_OPTIONS: readonly NamingOption[] = [
  { value: 'snake', label: () => t("Minuscules : first_name") },
  { value: 'camel', label: () => t("Collé : firstName") },
]
const PLURAL_OPTIONS: readonly NamingOption[] = [
  { value: 'fr', label: () => t("Français (client → clients)") },
  { value: 'en', label: () => t("Anglais (customer → customers)") },
]

/** Libellé de la valeur « éteinte » d'une liste. */
export const OFF_LABELS = {
  tableCase: () => t("Comme le nom de l'entité"),
  junctionNames: () => t("Nom de l'association (Merise)"),
  foreignKeyFormat: () => t("Nom de l'identifiant, l'entité en cas de doublon"),
  columnCase: () => t("Comme dans le dictionnaire"),
  mldNotation: () => t("Souligné et # (notation française)"),
}

const RULE_LABELS: Record<string, () => string> = {
  sharedAttributeNames: () => t("Noms d'attributs partagés"),
  customTableNames: () => t("Nom de table au choix"),
  pluralTables: () => t("Tables au pluriel"),
  tableCase: () => t("Écriture des noms de table"),
  tablePrefix: () => t("Préfixe des tables"),
  junctionNames: () => t("Tables de jonction"),
  foreignKeyFormat: () => t("Nom des clés étrangères"),
  singularKeys: () => t("Entité au singulier dans les clés"),
  columnCase: () => t("Écriture des colonnes"),
  mldNotation: () => t("Notation du MLD"),
}

const LIST_OPTIONS: Record<string, readonly NamingOption[]> = {
  tableCase: TABLE_CASE_OPTIONS,
  junctionNames: JUNCTION_OPTIONS,
  foreignKeyFormat: FOREIGN_KEY_OPTIONS,
  columnCase: COLUMN_CASE_OPTIONS,
  mldNotation: MLD_NOTATION_OPTIONS,
  pluralTables: PLURAL_OPTIONS,
}

function ownerName(mcd: Mcd, id: string): string {
  return mcd.entities.find((entity) => entity.id === id)?.name ?? mcd.associations.find((association) => association.id === id)?.name ?? t("élément supprimé")
}

/** Le réglage changé, en mots : « Nom des clés étrangères », « Nom de la table de Client ». */
export function ruleLabel(rule: string, mcd: Mcd): string {
  if (rule.startsWith('tableName:')) return t("Nom de la table de {0}", [ownerName(mcd, rule.slice(10))])
  if (rule.startsWith('keyName:')) return t("Nom de {0} dans les clés", [ownerName(mcd, rule.slice(8))])
  return RULE_LABELS[rule]?.() ?? rule
}

/** Une valeur, en mots : « Oui », « Non », « place_id », « (vide) ». */
export function valueLabel(rule: string, value: ConventionValue): string {
  if (value === true) return t("Oui")
  const options = LIST_OPTIONS[rule]
  if (value === null || value === false || value === '') {
    if (rule in OFF_LABELS) return OFF_LABELS[rule as keyof typeof OFF_LABELS]()
    return rule.includes(':') || rule === 'tablePrefix' ? t("(vide)") : t("Non")
  }
  return options?.find((option) => option.value === value)?.label() ?? value
}
