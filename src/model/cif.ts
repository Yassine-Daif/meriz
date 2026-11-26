import type { Association, FunctionalConstraint, Leg, Mcd } from './mcd'

/**
 * Contraintes d'intégrité fonctionnelle (CIF) : lecture commune au MLD,
 * à la validation et au canvas.
 */

/** Une CIF bien formée : au moins une source, cible et sources dans l'association, sans doublon. */
export function isWellFormedCif(association: Association, cif: FunctionalConstraint): boolean {
  const legIds = new Set(association.legs.map((leg) => leg.id))
  return (
    cif.sourceLegIds.length > 0 &&
    legIds.has(cif.targetLegId) &&
    cif.sourceLegIds.every((id) => legIds.has(id)) &&
    !cif.sourceLegIds.includes(cif.targetLegId) &&
    new Set(cif.sourceLegIds).size === cif.sourceLegIds.length
  )
}

/**
 * Clé d'une table de jonction. Une CIF dit que ses sources déterminent
 * sa cible : la cible quitte la clé, à condition que toutes ses sources
 * y restent. Les CIF s'appliquent dans l'ordre, et la clé garde toujours
 * au moins une patte. `ignored` liste les CIF bien formées restées sans
 * effet, parce qu'une CIF précédente a déjà retiré leur cible ou une source.
 */
export function junctionKey(association: Association, legs: readonly Leg[]): { key: Set<string>; ignored: FunctionalConstraint[] } {
  const key = new Set(legs.map((leg) => leg.id))
  const ignored: FunctionalConstraint[] = []
  if (legs.length < 3) return { key, ignored }
  for (const cif of association.cifs ?? []) {
    if (!isWellFormedCif(association, cif)) continue
    if (key.has(cif.targetLegId) && cif.sourceLegIds.every((id) => key.has(id))) key.delete(cif.targetLegId)
    else ignored.push(cif)
  }
  return { key, ignored }
}

/** Nom d'une patte : son entité, et son rôle s'il en a un. */
export function legLabel(mcd: Mcd, leg: Leg | undefined): string {
  if (!leg) return '?'
  const entity = mcd.entities.find((e) => e.id === leg.entityId)?.name.trim() || '?'
  const role = leg.role?.trim()
  return role ? `${entity} (${role})` : entity
}

/** « Produit, Magasin → Fournisseur ». */
export function cifLabel(mcd: Mcd, association: Association, cif: FunctionalConstraint): string {
  const leg = (id: string) => association.legs.find((l) => l.id === id)
  return `${cif.sourceLegIds.map((id) => legLabel(mcd, leg(id))).join(', ')} → ${legLabel(mcd, leg(cif.targetLegId))}`
}
