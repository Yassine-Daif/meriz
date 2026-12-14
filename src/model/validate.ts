import { t } from "../i18n/runtime"
import type { Leg, Mcd } from './mcd'
import { cifLabel, isWellFormedCif, junctionKey, legLabel } from './cif'
import { findProperty, resolveAttributes, specializationsOf } from './queries'
import { conventionsOf, tableNameFor } from './conventions'

/**
 * Un problème du modèle, selon les règles d'invariants.md.
 * Deux niveaux : les erreurs bloquent la génération MLD/MPD/SQL,
 * les avertissements informent sans bloquer.
 * `elementId` pointe l'élément sélectionnable concerné : une entité,
 * une association ou une patte. Pour un problème de propriété ou de
 * référence, c'est l'id du porteur quand il existe (l'unité visible
 * au canvas) ; une propriété non placée n'a pas d'élément cible.
 */
export interface ValidationProblem {
  severity: 'error' | 'warning'
  message: string
  elementId?: string
}

export function validationErrors(problems: ValidationProblem[]): ValidationProblem[] {
  return problems.filter((p) => p.severity === 'error')
}

export function validationWarnings(problems: ValidationProblem[]): ValidationProblem[] {
  return problems.filter((p) => p.severity === 'warning')
}

/** Nom affichable dans un message, même quand il est vide. */
function displayName(name: string): string {
  return name.trim() === '' ? t("(sans nom)") : name.trim()
}

/** Mots réservés SQL courants (MySQL et PostgreSQL confondus). */
const SQL_RESERVED_WORDS = new Set(
  [
    'add', 'all', 'alter', 'and', 'as', 'asc', 'between', 'by', 'case', 'check',
    'column', 'constraint', 'create', 'cross', 'current_date', 'current_time',
    'database', 'date', 'default', 'delete', 'desc', 'distinct', 'drop', 'else',
    'end', 'exists', 'foreign', 'from', 'group', 'having', 'in', 'index', 'inner',
    'insert', 'int', 'integer', 'into', 'is', 'join', 'key', 'left', 'like',
    'limit', 'not', 'null', 'on', 'or', 'order', 'outer', 'primary', 'references',
    'right', 'select', 'set', 'table', 'then', 'time', 'timestamp', 'to', 'union',
    'unique', 'update', 'user', 'using', 'values', 'when', 'where',
  ],
)

/**
 * Vérifie le modèle et retourne erreurs et avertissements, en français
 * clair. Aucune erreur = le modèle est prêt à être transformé.
 * (L'invariant sur les cardinalités est garanti par le type
 * `Cardinality` et revérifié à l'import JSON dans persistence.ts.)
 */
export function validate(mcd: Mcd): ValidationProblem[] {
  const problems: ValidationProblem[] = []
  const error = (message: string, elementId?: string) =>
    problems.push({ severity: 'error', message, elementId })
  const warning = (message: string, elementId?: string) =>
    problems.push({ severity: 'warning', message, elementId })

  /* ----------------------------- Erreurs ----------------------------- */

  // Unicité de tous les ids techniques.
  const seenIds = new Set<string>()
  const allIds: string[] = [...mcd.properties.map((p) => p.id)]
  for (const entity of mcd.entities) {
    allIds.push(entity.id)
  }
  for (const association of mcd.associations) {
    allIds.push(association.id, ...association.legs.map((l) => l.id))
  }
  for (const specialization of specializationsOf(mcd)) {
    allIds.push(specialization.id)
  }
  // Une fille hérite de l'identifiant de sa mère (règle 23).
  const childIds = new Set(specializationsOf(mcd).flatMap((s) => s.childIds))
  for (const id of allIds) {
    if (seenIds.has(id)) {
      error(t("Identifiant technique utilisé plusieurs fois : « {0} ».", [id]))
    }
    seenIds.add(id)
  }

  // Dictionnaire : noms de propriétés non vides, et uniques en Merise
  // classique. Avec la convention « noms d'attributs partagés », deux
  // propriétés peuvent porter le même nom (voir plus bas, par porteur).
  const conventions = conventionsOf(mcd)
  const seenPropertyNames = new Set<string>()
  for (const property of mcd.properties) {
    const name = property.name.trim()
    if (name === '') {
      error(t("Une propriété du dictionnaire n'a pas de nom."))
      continue
    }
    const key = name.toLowerCase()
    if (seenPropertyNames.has(key) && !conventions.sharedAttributeNames) {
      error(
        t("Deux propriétés du dictionnaire portent le même nom « {0} ». Pour garder ce nom dans plusieurs entités, activez « Noms d'attributs partagés » dans les conventions du modèle (inspecteur, sans sélection).", [name]),
        findPlacementOwnerId(mcd, property.id),
      )
    }
    seenPropertyNames.add(key)
  }

  // Noms partagés, mais jamais deux fois dans le même porteur : ce
  // seraient deux colonnes homonymes dans une table.
  if (conventions.sharedAttributeNames) {
    for (const owner of [...mcd.entities, ...mcd.associations]) {
      const seen = new Set<string>()
      for (const attribute of resolveAttributes(mcd, owner.attributes)) {
        const key = attribute.name.trim().toLowerCase()
        if (key === '') continue
        if (seen.has(key)) {
          error(t("{0} porte deux attributs nommés « {1} ».", [displayName(owner.name), attribute.name.trim()]), owner.id)
        }
        seen.add(key)
      }
    }
  }

  // Noms de table choisis ou mis au pluriel : deux tables ne peuvent pas
  // finir avec le même nom.
  if (conventions.customTableNames || conventions.pluralTables) {
    const seenTables = new Map<string, string>()
    for (const owner of [...mcd.entities, ...mcd.associations]) {
      const table = tableNameFor(mcd, owner.id, owner.name).trim()
      if (table === '') continue
      const key = table.toLowerCase()
      const other = seenTables.get(key)
      if (other !== undefined) {
        error(t("{0} et {1} donneraient deux tables nommées « {2} ». Choisissez un autre nom de table.", [displayName(other), displayName(owner.name), table]), owner.id)
      }
      seenTables.set(key, owner.name)
    }
  }

  // Règle d'unicité Merise : une propriété placée dans au plus un
  // porteur, et au plus une fois. On compte tous les placements.
  const placements = new Map<string, string[]>()
  const owners = [
    ...mcd.entities.map((e) => ({
      id: e.id,
      label: t("l'entité {0}", [displayName(e.name)]),
      refs: e.attributes,
    })),
    ...mcd.associations.map((a) => ({
      id: a.id,
      label: `l'association ${displayName(a.name)}`,
      refs: a.attributes,
    })),
  ]
  for (const owner of owners) {
    for (const ref of owner.refs) {
      if (!findProperty(mcd, ref.propertyId)) {
        error(t("Dans {0}, un attribut référence une propriété inexistante.", [owner.label]), owner.id)
        continue
      }
      const list = placements.get(ref.propertyId)
      if (list) {
        list.push(owner.id)
      } else {
        placements.set(ref.propertyId, [owner.id])
      }
    }
  }
  for (const [propertyId, ownerIds] of placements) {
    if (ownerIds.length > 1) {
      const property = findProperty(mcd, propertyId)
      error(
        t("La propriété « {0} » est placée plusieurs fois : une propriété appartient à au plus une entité ou association.", [displayName(property?.name ?? propertyId)]),
        ownerIds[1],
      )
    }
  }

  // Entités.
  const seenEntityNames = new Set<string>()
  for (const entity of mcd.entities) {
    const name = entity.name.trim()
    if (name === '') {
      error(t("Une entité n'a pas de nom."), entity.id)
    } else {
      const key = name.toLowerCase()
      if (seenEntityNames.has(key)) {
        error(t("Deux entités portent le même nom « {0} ».", [name]), entity.id)
      }
      seenEntityNames.add(key)
    }

    if (entity.attributes.length === 0 && !childIds.has(entity.id)) {
      error(t("L'entité {0} n'a aucun attribut.", [displayName(entity.name)]), entity.id)
    } else if (!childIds.has(entity.id) && !entity.attributes.some((ref) => ref.isIdentifier)) {
      error(t("L'entité {0} n'a pas d'identifiant.", [displayName(entity.name)]), entity.id)
    }
  }

  // Associations et pattes.
  const entityIds = new Set(mcd.entities.map((e) => e.id))
  const seenAssociationNames = new Set<string>()
  for (const association of mcd.associations) {
    const name = association.name.trim()
    const label = displayName(association.name)

    if (name === '') {
      error(t("Une association n'a pas de nom."), association.id)
    } else {
      const key = name.toLowerCase()
      if (seenAssociationNames.has(key)) {
        error(t("Deux associations portent le même nom « {0} ».", [name]), association.id)
      }
      seenAssociationNames.add(key)
    }

    if (association.legs.length < 2) {
      error(t("L'association {0} doit relier au moins deux entités.", [label]), association.id)
    }

    for (const ref of association.attributes) {
      if (ref.isIdentifier) {
        const property = findProperty(mcd, ref.propertyId)
        error(
          t("L'attribut « {0} » de l'association {1} ne peut pas être identifiant.", [displayName(property?.name ?? ref.propertyId), label]),
          association.id,
        )
      }
    }

    // Chaque patte pointe vers une entité existante.
    const legsByEntity = new Map<string, Leg[]>()
    for (const leg of association.legs) {
      if (!entityIds.has(leg.entityId)) {
        error(t("Une patte de l'association {0} pointe vers une entité inexistante.", [label]), leg.id)
        continue
      }
      const group = legsByEntity.get(leg.entityId)
      if (group) {
        group.push(leg)
      } else {
        legsByEntity.set(leg.entityId, [leg])
      }
    }

    // Réflexif → rôles obligatoires et distincts.
    for (const [entityId, legs] of legsByEntity) {
      if (legs.length < 2) {
        continue
      }
      const roles = legs.map((l) => l.role?.trim() ?? '')
      const rolesAreDistinct =
        !roles.includes('') && new Set(roles.map((r) => r.toLowerCase())).size === roles.length
      if (!rolesAreDistinct) {
        const entityName = mcd.entities.find((e) => e.id === entityId)?.name ?? entityId
        error(
          t("Les pattes de l'association {0} vers l'entité {1} doivent chacune porter un rôle, et des rôles distincts.", [label, displayName(entityName)]),
          association.id,
        )
      }
    }
  }

  validateSpecializations(mcd, error, warning)
  validateRelativeIdentification(mcd, error)
  validateCifs(mcd, error, warning)

  /* -------------------------- Avertissements -------------------------- */

  // Entité isolée : reliée à aucune association ni spécialisation.
  const linkedEntityIds = new Set([
    ...mcd.associations.flatMap((a) => a.legs.map((l) => l.entityId)),
    ...specializationsOf(mcd).flatMap((s) => [s.parentId, ...s.childIds]),
  ])
  for (const entity of mcd.entities) {
    if (!linkedEntityIds.has(entity.id)) {
      warning(
        t("L'entité {0} est isolée : elle n'est reliée à aucune association.", [displayName(entity.name)]),
        entity.id,
      )
    }
  }

  // Noms qui sont des mots réservés SQL.
  // Pour une entité ou une association, c'est le nom de sa table qui
  // compte : « Order » mis au pluriel devient « Orders », qui est libre.
  const named: { label: string; name: string; elementId?: string }[] = [
    ...mcd.entities.map((e) => ({ label: t("l'entité"), name: tableNameFor(mcd, e.id, e.name), elementId: e.id })),
    ...mcd.associations.map((a) => ({ label: t("l'association"), name: tableNameFor(mcd, a.id, a.name), elementId: a.id })),
    ...mcd.properties.map((p) => ({
      label: t("la propriété"),
      name: p.name,
      elementId: findPlacementOwnerId(mcd, p.id),
    })),
  ]
  for (const item of named) {
    const word = item.name.trim().toLowerCase()
    if (SQL_RESERVED_WORDS.has(word)) {
      warning(
        t("Le nom de {0} « {1} » est un mot réservé SQL ({2}) : il devra être renommé ou échappé.", [item.label, item.name.trim(), word.toUpperCase()]),
        item.elementId,
      )
    }
  }

  for (const association of mcd.associations) {
    const label = displayName(association.name)
    const legs = association.legs.filter((l) => entityIds.has(l.entityId))

    // Binaire un à un : le sens de la clé étrangère suivra la
    // convention (côté minimum 1, sinon première patte).
    if (legs.length === 2 && legs.every((l) => l.cardinality.max === 1)) {
      warning(
        t("L'association {0} est un « un à un » (deux pattes à maximum 1) : la clé étrangère ira du côté de cardinalité (1,1), ou du premier côté si les minima sont égaux.", [label]),
        association.id,
      )
    }

    // Ternaire et plus : deviendra une table de liaison.
    if (legs.length >= 3) {
      warning(
        junctionKey(association, legs).key.size < legs.length
          ? t("L'association {0} relie {1} entités : elle deviendra une table de liaison, dont la clé primaire est réduite par ses CIF.", [label, legs.length])
          : t("L'association {0} relie {1} entités : elle deviendra une table de liaison à clé primaire composée.", [label, legs.length]),
        association.id,
      )
    }

    // Collision de colonne après migration de clé (règle 2) : la PK de
    // l'entité visée porte le même nom qu'une propriété déjà présente
    // chez le porteur de la clé étrangère.
    if (legs.length === 2 && legs.some((l) => l.cardinality.max === 1)) {
      const [a, b] = legs as [Leg, Leg]
      const maxOne = legs.filter((l) => l.cardinality.max === 1)
      const fkLeg = maxOne.length === 2 ? (maxOne.find((l) => l.cardinality.min === 1) ?? maxOne[0]!) : maxOne[0]!
      const targetLeg = fkLeg === a ? b : a
      if (fkLeg.role?.trim() || targetLeg.role?.trim()) {
        continue // le rôle préfixera la colonne, pas de collision
      }
      if (conventions.sharedAttributeNames) {
        continue // `id` partout : le renommage est attendu, pas besoin de le signaler
      }
      const holder = mcd.entities.find((e) => e.id === fkLeg.entityId)
      const target = mcd.entities.find((e) => e.id === targetLeg.entityId)
      if (!holder || !target) {
        continue
      }
      const holderNames = new Set(
        resolveAttributes(mcd, holder.attributes).map((attr) => attr.name.toLowerCase()),
      )
      for (const pk of resolveAttributes(mcd, target.attributes).filter((x) => x.isIdentifier)) {
        if (holderNames.has(pk.name.toLowerCase())) {
          warning(
            t("Après migration de clé, la colonne « {0} » (clé de {1}) entrera en collision avec une propriété de {2} : elle sera renommée automatiquement.", [pk.name, displayName(target.name), displayName(holder.name)]),
            association.id,
          )
        }
      }
    }
  }

  return problems
}

type Report = (message: string, elementId?: string) => void

/** Règles 18 à 24 d'invariants.md : la spécialisation. */
function validateSpecializations(mcd: Mcd, error: Report, warning: Report): void {
  const entityName = (id: string) => displayName(mcd.entities.find((e) => e.id === id)?.name ?? id)
  const entityIds = new Set(mcd.entities.map((e) => e.id))
  const parentOf = new Map<string, string>()

  for (const specialization of specializationsOf(mcd)) {
    const id = specialization.id
    if (!entityIds.has(specialization.parentId)) {
      error(t("Une spécialisation a pour mère une entité inexistante."), id)
      continue
    }
    const parent = entityName(specialization.parentId)

    if (specialization.childIds.length === 0) {
      error(t("La spécialisation de {0} n'a aucune fille.", [parent]), id)
    }
    const seen = new Set<string>()
    for (const childId of specialization.childIds) {
      if (!entityIds.has(childId)) {
        error(t("Une fille de la spécialisation de {0} est une entité inexistante.", [parent]), id)
        continue
      }
      if (childId === specialization.parentId) {
        error(t("L'entité {0} ne peut pas être sa propre fille.", [parent]), id)
        continue
      }
      if (seen.has(childId)) {
        error(t("L'entité {0} est rattachée deux fois comme fille de {1}.", [entityName(childId), parent]), id)
        continue
      }
      seen.add(childId)
      const otherParent = parentOf.get(childId)
      if (otherParent !== undefined) {
        error(t("L'entité {0} est fille de deux spécialisations ({1} et {2}) : une fille n'a qu'une mère.", [entityName(childId), entityName(otherParent), parent]), id)
        continue
      }
      parentOf.set(childId, specialization.parentId)
    }

    // Une seule fille : ni l'exclusion ni la totalité n'ont de sens.
    if (seen.size === 1 && (specialization.disjunction === 'exclusive' || specialization.coverage === 'totale')) {
      error(t("La spécialisation de {0} n'a qu'une fille : une contrainte d'exclusion ou de totalité demande au moins deux filles.", [parent]), id)
    }
  }

  // Une fille hérite de l'identifiant de sa mère, elle n'en déclare pas.
  for (const childId of parentOf.keys()) {
    const child = mcd.entities.find((e) => e.id === childId)
    if (child?.attributes.some((ref) => ref.isIdentifier)) {
      error(t("L'entité {0} est une fille : elle hérite de l'identifiant de {1} et ne doit pas déclarer le sien.", [entityName(childId), entityName(parentOf.get(childId)!)]), childId)
    }
  }

  // Cycle : une entité ne peut pas descendre d'elle-même.
  const reported = new Set<string>()
  for (const start of parentOf.keys()) {
    const path = new Set<string>()
    let current: string | undefined = start
    while (current !== undefined && !path.has(current)) {
      path.add(current)
      current = parentOf.get(current)
    }
    if (current === start && !reported.has(start)) {
      for (const id of path) reported.add(id)
      error(t("La hiérarchie de spécialisation qui passe par {0} forme un cycle.", [entityName(start)]), start)
    }
  }

  // Une association ordinaire entre une fille et sa mère double le lien « est un ».
  for (const association of mcd.associations) {
    const linked = new Set(association.legs.map((l) => l.entityId))
    for (const [childId, parentId] of parentOf) {
      if (linked.has(childId) && linked.has(parentId)) {
        warning(t("L'association {0} relie {1} à sa mère {2} : la spécialisation exprime déjà ce lien.", [displayName(association.name), entityName(childId), entityName(parentId)]), association.id)
      }
    }
  }
}

/** Règles 25 à 29 d'invariants.md : l'identification relative. */
function validateRelativeIdentification(mcd: Mcd, error: Report): void {
  const entityName = (id: string) => displayName(mcd.entities.find((e) => e.id === id)?.name ?? id)
  const childIds = new Set(specializationsOf(mcd).flatMap((s) => s.childIds))
  /** Entité faible vers ses entités fortes. */
  const strongOf = new Map<string, string[]>()

  for (const association of mcd.associations) {
    for (const leg of association.legs) {
      if (!leg.relative) continue
      const weak = entityName(leg.entityId)
      if (leg.cardinality.min !== 1 || leg.cardinality.max !== 1) {
        error(t("L'identification relative de {0} dans l'association {1} demande une cardinalité (1,1).", [weak, displayName(association.name)]), leg.id)
      }
      if (association.legs.length !== 2) {
        error(t("L'identification relative de {0} n'est possible que dans une association binaire, pas dans {1}.", [weak, displayName(association.name)]), leg.id)
        continue
      }
      const strong = association.legs.find((other) => other.id !== leg.id)
      if (strong) {
        strongOf.set(leg.entityId, [...(strongOf.get(leg.entityId) ?? []), strong.entityId])
      }
    }
  }

  for (const weakId of strongOf.keys()) {
    const weak = mcd.entities.find((e) => e.id === weakId)
    if (!weak) continue
    // L'identifiant propre complète la clé de l'entité forte : le numéro de ligne.
    if (!weak.attributes.some((ref) => ref.isIdentifier)) {
      error(t("L'entité faible {0} doit garder un identifiant propre qui complète celui de l'entité forte, comme un numéro de ligne.", [entityName(weakId)]), weakId)
    }
    if (childIds.has(weakId)) {
      error(t("L'entité {0} est une fille de spécialisation : elle hérite déjà sa clé et ne peut pas être identifiée relativement.", [entityName(weakId)]), weakId)
    }
  }

  // Cycle : une entité faible ne peut pas dépendre, de proche en proche,
  // d'elle-même. Chaque entité du cycle est signalée.
  const reaches = (from: string, target: string, seen: Set<string>): boolean =>
    (strongOf.get(from) ?? []).some((next) => next === target || (!seen.has(next) && reaches(next, target, seen.add(next))))
  for (const weakId of strongOf.keys()) {
    if (reaches(weakId, weakId, new Set())) {
      error(t("L'identification relative qui passe par {0} forme un cycle : aucune clé ne peut être construite.", [entityName(weakId)]), weakId)
    }
  }
}

/** Règles 30 à 34 d'invariants.md : les CIF. */
function validateCifs(mcd: Mcd, error: Report, warning: Report): void {
  for (const association of mcd.associations) {
    const cifs = association.cifs ?? []
    if (cifs.length === 0) continue
    const label = displayName(association.name)
    if (association.legs.length < 3) {
      error(t("L'association {0} porte une CIF, mais une CIF demande au moins trois pattes. En binaire, la cardinalité maximale 1 dit déjà la dépendance.", [label]), association.id)
      continue
    }
    const seen = new Set<string>()
    for (const cif of cifs) {
      if (!isWellFormedCif(association, cif)) {
        error(t("Une CIF de l'association {0} est incomplète : il lui faut une patte cible et au moins une patte source, toutes dans l'association, la cible hors des sources.", [label]), association.id)
        continue
      }
      const text = cifLabel(mcd, association, cif)
      const signature = `${[...cif.sourceLegIds].sort().join(',')}>${cif.targetLegId}`
      if (seen.has(signature)) {
        error(t("L'association {0} porte deux fois la même CIF ({1}).", [label, text]), association.id)
      }
      seen.add(signature)
      for (const id of cif.sourceLegIds) {
        const leg = association.legs.find((l) => l.id === id)
        if (leg?.cardinality.max === 1) {
          warning(t("Dans la CIF {1} de l'association {0}, {2} a une cardinalité maximale 1 : cette entité détermine déjà toute l'association. La CIF n'ajoute rien, et l'association gagnerait à être découpée.", [label, text, legLabel(mcd, leg)]), association.id)
        }
      }
    }
    for (const cif of junctionKey(association, association.legs).ignored) {
      warning(t("La CIF {1} de l'association {0} reste sans effet sur la clé : une autre CIF en a déjà retiré la cible ou une source.", [label, cifLabel(mcd, association, cif)]), association.id)
    }
  }
}

/** Porteur éventuel d'une propriété, pour rendre un problème cliquable. */
function findPlacementOwnerId(mcd: Mcd, propertyId: string): string | undefined {
  for (const entity of mcd.entities) {
    if (entity.attributes.some((ref) => ref.propertyId === propertyId)) {
      return entity.id
    }
  }
  for (const association of mcd.associations) {
    if (association.attributes.some((ref) => ref.propertyId === propertyId)) {
      return association.id
    }
  }
  return undefined
}
