import { t } from '../i18n/runtime'
import type { Mcd, Property, PropertyStatus } from './mcd'
import { words } from './names'

/**
 * Aide à l'épuration du dictionnaire. Elle repère des cas probables de
 * synonymes, de polysèmes et de redondances, pour guider la relecture.
 * Elle ne décide rien : l'élève tranche et pose le statut. Elle ne
 * touche ni au modèle ni à sa validité.
 *
 * Les règles sont prudentes : mieux vaut manquer un cas que noyer la
 * relecture sous de fausses alertes.
 */

export type SuggestionKind = Extract<PropertyStatus, 'synonyme' | 'polyseme' | 'redondance'>

export type SuggestionReason =
  /** Mêmes mots, à l'accent, à la casse ou à l'écriture près. */
  | 'same-words'
  /** L'un abrège l'autre, mot par mot. */
  | 'abbreviation'
  /** Une lettre d'écart. */
  | 'near-spelling'
  /** Un nom générique seul : nom de quoi ? */
  | 'generic'
  /** L'information est déjà portée par une autre entité. */
  | 'other-entity'
  /** L'information se calcule à partir d'autres. */
  | 'computed'

export interface ReviewSuggestion {
  kind: SuggestionKind
  reason: SuggestionReason
  /** La propriété en cause de l'autre côté, s'il y en a une. */
  relatedId: string | null
  relatedName: string | null
}

/** Mots qui, seuls, ne disent pas de quoi ils parlent. */
const GENERIC_WORDS = new Set([
  'nom', 'libelle', 'date', 'code', 'numero', 'num', 'type', 'etat', 'statut',
  'montant', 'description', 'adresse', 'prix', 'quantite', 'titre',
])

/** Mots complets courts : « nom » n'abrège pas « nombre ». */
const FULL_SHORT_WORDS = new Set(['nom', 'date', 'code', 'type', 'prix', 'etat', 'mot', 'rue', 'age', 'note', 'taux', 'jour', 'mois', 'an'])

/** Premiers mots d'une donnée qui se calcule. */
const COMPUTED_PREFIXES = new Set(['total', 'nb', 'nombre', 'somme', 'moyenne', 'cumul'])

const MIN_ABBREVIATION = 3
const MIN_NEAR_SPELLING = 6

function keyWords(name: string): string[] {
  return words(name).map((word) => word.toLowerCase())
}

/** Distance d'édition, bornée à 2 : au-delà, on ne compare plus. */
function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return false
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  let j = 0
  let edits = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++
      j++
      continue
    }
    edits++
    if (edits > 1) return false
    if (a.length > b.length) i++
    else if (b.length > a.length) j++
    else {
      i++
      j++
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1
}

/** Lettres de l'abréviation retrouvées dans l'ordre : cde dans commande, qte dans quantite. */
function isSubsequence(short: string, long: string): boolean {
  let index = 0
  for (const letter of long) {
    if (letter === short[index]) index++
    if (index === short.length) return true
  }
  return false
}

function abbreviates(short: string, long: string): boolean {
  return (
    short.length >= MIN_ABBREVIATION &&
    short.length < long.length &&
    short[0] === long[0] &&
    isSubsequence(short, long) &&
    !FULL_SHORT_WORDS.has(short)
  )
}

/** Les deux noms disent-ils la même chose ? */
function synonymReason(a: string[], b: string[]): SuggestionReason | null {
  if (a.length === 0 || b.length === 0) return null
  if (a.join(' ') === b.join(' ')) return 'same-words'
  const left = a.join('')
  const right = b.join('')
  // adresse1 et adresse2 se distinguent par leur chiffre : pas un synonyme.
  if (/\d/.test(left) || /\d/.test(right)) return null
  if (left.length >= MIN_NEAR_SPELLING && right.length >= MIN_NEAR_SPELLING && editDistanceAtMostOne(left, right)) {
    return 'near-spelling'
  }
  if (a.length === b.length) {
    let shortened = false
    for (let index = 0; index < a.length; index++) {
      const word = a[index]!
      const other = b[index]!
      if (word === other) continue
      if (abbreviates(word, other) || abbreviates(other, word)) {
        shortened = true
        continue
      }
      shortened = false
      break
    }
    if (shortened) return 'abbreviation'
  }
  return null
}

function sameWords(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((word, index) => word === b[index])
}

/** Porteur (entité) de chaque propriété placée. */
function entityOf(mcd: Mcd): Map<string, string> {
  const owners = new Map<string, string>()
  for (const entity of mcd.entities) {
    for (const ref of entity.attributes) owners.set(ref.propertyId, entity.id)
  }
  return owners
}

/**
 * Les suggestions de chaque propriété. Une propriété déjà relue (tout
 * statut sauf « à vérifier ») n'en reçoit plus : l'élève a tranché.
 */
export function reviewSuggestions(mcd: Mcd): Map<string, ReviewSuggestion[]> {
  const result = new Map<string, ReviewSuggestion[]>()
  const keys = new Map(mcd.properties.map((property) => [property.id, keyWords(property.name)]))
  const byId = new Map(mcd.properties.map((property) => [property.id, property]))
  const owners = entityOf(mcd)
  const reviewed = (property: Property) => property.status !== undefined && property.status !== 'a-verifier'
  // Noms d'attributs partagés : `id` dans chaque entité est voulu, ce
  // n'est ni un synonyme ni un polysème à épurer.
  const sharedNames = mcd.conventions?.sharedAttributeNames === true

  const add = (property: Property, suggestion: ReviewSuggestion) => {
    if (reviewed(property)) return
    const list = result.get(property.id) ?? []
    if (!list.some((known) => known.kind === suggestion.kind && known.relatedId === suggestion.relatedId)) {
      list.push(suggestion)
    }
    result.set(property.id, list)
  }

  // Synonymes : comparés deux à deux. Un dictionnaire reste petit.
  const properties = mcd.properties
  for (let i = 0; i < properties.length; i++) {
    for (let j = i + 1; j < properties.length; j++) {
      const a = properties[i]!
      const b = properties[j]!
      if (sharedNames && a.name.trim().toLowerCase() === b.name.trim().toLowerCase()) continue
      const reason = synonymReason(keys.get(a.id)!, keys.get(b.id)!)
      if (reason === null) continue
      add(a, { kind: 'synonyme', reason, relatedId: b.id, relatedName: b.name })
      add(b, { kind: 'synonyme', reason, relatedId: a.id, relatedName: a.name })
    }
  }

  const birthDate = properties.find((property) => sameWords(keys.get(property.id)!, ['date', 'naissance']))
  const entityKeys = mcd.entities.map((entity) => ({ id: entity.id, key: keyWords(entity.name) }))

  for (const property of properties) {
    const key = keys.get(property.id)!

    // Polysème : un nom générique seul, dans un modèle à plusieurs entités.
    if (!sharedNames && key.length === 1 && GENERIC_WORDS.has(key[0]!) && mcd.entities.length >= 2) {
      add(property, { kind: 'polyseme', reason: 'generic', relatedId: null, relatedName: null })
    }

    // Donnée calculable.
    if (key.length >= 2 && COMPUTED_PREFIXES.has(key[0]!)) {
      add(property, { kind: 'redondance', reason: 'computed', relatedId: null, relatedName: null })
    }
    if (sameWords(key, ['age']) && birthDate) {
      add(property, { kind: 'redondance', reason: 'computed', relatedId: birthDate.id, relatedName: birthDate.name })
    }

    // Information d'une autre entité : nom_client dans Commande, quand
    // Client porte déjà nom (ou nom_client).
    const owner = owners.get(property.id)
    if (owner === undefined || key.length < 2) continue
    for (const other of entityKeys) {
      if (other.id === owner || other.key.length !== 1) continue
      const position = key.indexOf(other.key[0]!)
      if (position === -1) continue
      const rest = key.filter((_, index) => index !== position)
      const match = mcd.entities
        .find((entity) => entity.id === other.id)
        ?.attributes.map((ref) => byId.get(ref.propertyId))
        .find((candidate): candidate is Property => {
          if (!candidate) return false
          const candidateKey = keys.get(candidate.id)!
          return sameWords(candidateKey, rest) || sameWords(candidateKey, key)
        })
      if (match) {
        add(property, { kind: 'redondance', reason: 'other-entity', relatedId: match.id, relatedName: match.name })
      }
    }
  }

  return result
}

/** Nombre de propriétés qui ont au moins une suggestion. */
export function suggestionCount(suggestions: Map<string, ReviewSuggestion[]>): number {
  let count = 0
  for (const list of suggestions.values()) if (list.length > 0) count++
  return count
}

/* ------------------------------------------------------------------ */
/* Affichage                                                          */

export function propertyStatusLabel(status: PropertyStatus | undefined): string {
  switch (status) {
    case undefined: return t('Non relue')
    case 'a-verifier': return t('À vérifier')
    case 'synonyme': return t('Synonyme')
    case 'polyseme': return t('Polysème')
    case 'redondance': return t('Redondance')
    case 'propre': return t('Propre')
  }
}

export function suggestionText(suggestion: ReviewSuggestion): string {
  const other = suggestion.relatedName ?? ''
  switch (suggestion.reason) {
    case 'same-words': return t('Synonyme probable de « {0} » : mêmes mots.', [other])
    case 'abbreviation': return t('Synonyme probable de « {0} » : l’un abrège l’autre.', [other])
    case 'near-spelling': return t('Synonyme probable de « {0} » : une lettre d’écart.', [other])
    case 'generic': return t('Polysème possible : nom trop général. De quoi parle-t-il ?')
    case 'other-entity': return t('Redondance probable : déjà porté par « {0} » dans une autre entité.', [other])
    case 'computed': return suggestion.relatedName
      ? t('Redondance probable : se calcule à partir de « {0} ».', [other])
      : t('Redondance probable : une donnée qui se calcule.')
  }
}

export function markLabel(kind: SuggestionKind): string {
  switch (kind) {
    case 'synonyme': return t('Marquer synonyme')
    case 'polyseme': return t('Marquer polysème')
    case 'redondance': return t('Marquer redondance')
  }
}
