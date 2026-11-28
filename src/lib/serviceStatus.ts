/**
 * État du service vu par l'application : maintenance en cours ou annoncée,
 * version trop ancienne pour écrire, nouvelle version en ligne.
 *
 * Règle centrale : aucune de ces situations ne jette de travail. Une
 * écriture refusée (503 ou 426) reste en file, sur l'appareil, et repart
 * quand le serveur revient. Ce module ne fait que tenir l'état et prévenir
 * ceux qui doivent réessayer. Aucune dépendance à React.
 */

/** Version du package.json, posée au build par vite.config.ts. */
export const APP_VERSION: string = __MERIZ_VERSION__

/** Empreinte du build, comparée à celle de version.json. */
export const APP_BUILD: string = __MERIZ_BUILD__

export interface MaintenanceAnnouncement {
  message: string | null
  startsAt: string
  endsAt: string | null
}

export interface ServerStatus {
  minimumVersion: string | null
  maintenanceActive: boolean
  announcement: MaintenanceAnnouncement | null
}

export interface ServiceState {
  /** Le serveur est fermé pour maintenance. */
  maintenance: boolean
  /** Cette version ne peut plus écrire : il faut recharger ou mettre à jour. */
  outdated: boolean
  announcement: MaintenanceAnnouncement | null
  /** Une version plus récente est en ligne (web). */
  newBuild: boolean
}

export type ServiceSignal = 'maintenance' | 'outdated'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

/** Compare deux versions « 1.7.2 » : négatif, nul ou positif. */
export function compareVersions(left: string, right: string): number {
  const a = left.split('.').map((part) => Number.parseInt(part, 10) || 0)
  const b = right.split('.').map((part) => Number.parseInt(part, 10) || 0)
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0)
    if (difference !== 0) return difference
  }
  return 0
}

/** Réponse de `GET /api/status`, ou null si elle est illisible. */
export function parseServerStatus(data: unknown): ServerStatus | null {
  if (!isRecord(data) || !isRecord(data.maintenance)) return null
  const maintenance = data.maintenance
  const startsAt = stringOrNull(maintenance.starts_at)
  return {
    minimumVersion: stringOrNull(data.minimum_version),
    maintenanceActive: maintenance.active === true,
    announcement: startsAt === null ? null : {
      message: stringOrNull(maintenance.message),
      startsAt,
      endsAt: stringOrNull(maintenance.ends_at),
    },
  }
}

/** Contenu de version.json, ou null. */
export function parseVersionFile(data: unknown): { version: string; build: string } | null {
  if (!isRecord(data)) return null
  const version = stringOrNull(data.version)
  const build = stringOrNull(data.build)
  return version === null || build === null ? null : { version, build }
}

export interface ServiceStore {
  get: () => ServiceState
  subscribe: (listener: (state: ServiceState) => void) => () => void
  /** Une réponse du serveur signale une maintenance (503) ou un refus de version (426). */
  signal: (signal: ServiceSignal) => void
  /** Lecture de `/api/status` réussie. */
  applyStatus: (status: ServerStatus) => void
  /** version.json annonce un autre build que celui-ci. */
  markNewBuild: () => void
  /** Appelé quand la maintenance se termine : le moment de renvoyer la file. */
  onRestored: (listener: () => void) => () => void
}

export const INITIAL_SERVICE_STATE: ServiceState = { maintenance: false, outdated: false, announcement: null, newBuild: false }

export function createServiceStore(appVersion: string = APP_VERSION): ServiceStore {
  let state = INITIAL_SERVICE_STATE
  const listeners = new Set<(state: ServiceState) => void>()
  const restoredListeners = new Set<() => void>()

  const set = (next: Partial<ServiceState>) => {
    const merged = { ...state, ...next }
    if (Object.keys(merged).every((key) => merged[key as keyof ServiceState] === state[key as keyof ServiceState])) return
    const wasDown = state.maintenance
    state = merged
    for (const listener of listeners) listener(state)
    if (wasDown && !state.maintenance) for (const listener of restoredListeners) listener()
  }

  return {
    get: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    signal: (signal) => set(signal === 'maintenance' ? { maintenance: true } : { outdated: true }),
    applyStatus: (status) => set({
      maintenance: status.maintenanceActive,
      announcement: status.announcement,
      // Une fois dépassée, la version le reste jusqu'au rechargement.
      outdated: state.outdated || (status.minimumVersion !== null && compareVersions(appVersion, status.minimumVersion) < 0),
    }),
    markNewBuild: () => set({ newBuild: true }),
    onRestored: (listener) => {
      restoredListeners.add(listener)
      return () => { restoredListeners.delete(listener) }
    },
  }
}

/** L'état partagé de l'application. */
export const serviceStore: ServiceStore = createServiceStore()

/** Minutes avant une date, arrondies au-dessus, ou null si elle est passée ou illisible. */
export function minutesUntil(iso: string, now: number = Date.now()): number | null {
  const time = new Date(iso).getTime()
  if (Number.isNaN(time) || time <= now) return null
  return Math.ceil((time - now) / 60_000)
}

/** Une annonce s'affiche dans les 48 heures avant son début, et jusqu'à sa fin. */
export function announcementIsNear(announcement: MaintenanceAnnouncement, now: number = Date.now()): boolean {
  const start = new Date(announcement.startsAt).getTime()
  return !Number.isNaN(start) && start - now <= 48 * 3_600_000
}
