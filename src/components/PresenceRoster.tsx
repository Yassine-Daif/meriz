import { useEffect, useMemo, useRef, useState } from 'react'
import { t } from '../i18n/runtime'
import { displayName } from '../lib/authApi'
import { useLanguage } from '../lib/useLanguage'
import type { CollabUser, RemotePresence } from '../model/collabProvider'
import { VIEW_LABELS, presenceAnnouncement, rosterChanges, rosterOf } from './presenceList'
import type { RosterEntry } from './presenceList'
import { Avatar } from './ui/Avatar'
import { Badge } from './ui/Badge'
import { LiveAnnouncement } from './ui/LiveAnnouncement'
import { PersonName } from './ui/PersonName'
import { buttonClass } from './ui/buttonClass'

/** Pastilles visibles avant « +N ». Au-delà, la liste complète s'ouvre. */
const VISIBLE_AVATARS = 4
/** Les arrivées groupées sur ce laps forment une seule annonce. */
const ANNOUNCE_BATCH_MS = 2000
/** Ce qui arrive juste après l'ouverture est la liste de départ, pas une arrivée. */
const SETTLE_MS = 3000

export interface PresenceControls {
  /** Faux entre pairs d'un groupe : personne n'y est prof de personne. */
  teacherFirst: boolean
  /** La personne dont je suis la vue, ou null. */
  following: number | null
  onGoTo?: (entry: RosterEntry) => void
  onFollow?: (userId: number | null) => void
}

interface PresenceRosterProps extends PresenceControls {
  participants: CollabUser[]
  others: RemotePresence[]
}

/**
 * Qui est là, dans l'en-tête de l'éditeur : une pile de pastilles, le
 * prof en tête avec son nom écrit, et la liste complète au clic. Le prof
 * présent reste nommé en permanence : sa présence ne se cache jamais
 * derrière un « +N ».
 */
export function PresenceRoster({ participants, others, teacherFirst, following, onGoTo, onFollow }: PresenceRosterProps) {
  useLanguage()
  const roster = useMemo(() => rosterOf(participants, others, teacherFirst), [participants, others, teacherFirst])
  const menu = useRef<HTMLDetailsElement>(null)
  const [menuAt, setMenuAt] = useState({ left: 12, top: 60, width: 340 })
  const announcement = useArrivalAnnouncement(participants)

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => { if (event.target instanceof Node && !menu.current?.contains(event.target)) menu.current?.removeAttribute('open') }
    const closeOnResize = () => menu.current?.removeAttribute('open')
    window.addEventListener('resize', closeOnResize)
    document.addEventListener('pointerdown', closeOutside)
    return () => { document.removeEventListener('pointerdown', closeOutside); window.removeEventListener('resize', closeOnResize) }
  }, [])

  // Échap rend la main sur la vue, comme un geste de la souris.
  useEffect(() => {
    if (following === null || !onFollow) return
    const stop = (event: KeyboardEvent) => { if (event.key === 'Escape' && !menu.current?.open) onFollow(null) }
    window.addEventListener('keydown', stop)
    return () => window.removeEventListener('keydown', stop)
  }, [following, onFollow])

  const closeMenu = () => menu.current?.removeAttribute('open')
  const teachers = roster.filter((entry) => entry.teacher)
  const rest = roster.filter((entry) => !entry.teacher)
  const shown = rest.slice(0, VISIBLE_AVATARS)
  const hidden = rest.length - shown.length
  const followed = roster.find((entry) => entry.person.id === following)
  const label = teachers.length > 0
    ? t('Présents : {0}, dont {1} (prof). Afficher la liste', [roster.length, teachers.map((entry) => displayName(entry.person)).join(', ')])
    : t('Présents : {0}. Afficher la liste', [roster.length])

  return (
    <div className="flex min-w-0 items-center gap-2">
      <LiveAnnouncement message={announcement} />
      {roster.length > 0 && (
        <details
          ref={menu}
          className="relative min-w-0"
          onToggle={(event) => {
            if (!event.currentTarget.open) return
            const bounds = event.currentTarget.getBoundingClientRect()
            const width = Math.min(340, window.innerWidth - 24)
            setMenuAt({ left: Math.max(12, Math.min(bounds.right - width, window.innerWidth - width - 12)), top: bounds.bottom + 6, width })
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.preventDefault()
            closeMenu()
            menu.current?.querySelector('summary')?.focus()
          }}
        >
          <summary aria-label={label} title={label} className="presence-stack flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-control px-1 py-0.5 hover:bg-surface-soft">
            {teachers.map((entry) => (
              <span key={entry.person.id} className="inline-flex shrink-0 items-center gap-1.5">
                <Avatar person={entry.person} size="sm" className="outline-2 outline-offset-1 outline-accent" />
                <span className="max-w-28 shrink-0 truncate text-xs font-semibold text-ink sm:max-w-40">{displayName(entry.person)}</span>
                <Badge tone="accent" className="!px-2 !py-0.5">{t('Prof')}</Badge>
              </span>
            ))}
            {shown.length > 0 && (
              <span className="flex items-center -space-x-1">
                {shown.map((entry) => <Avatar key={entry.person.id} person={entry.person} size="sm" className="outline-2 outline-surface" />)}
                {hidden > 0 && <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-surface-soft px-1.5 text-xs font-semibold text-ink outline-2 outline-surface">+{hidden}</span>}
              </span>
            )}
            {/* Seul avec une personne : son nom tient, on l'écrit. */}
            {roster.length === 1 && shown[0] && <span className="max-w-40 truncate text-xs font-semibold text-ink">{displayName(shown[0].person)}</span>}
          </summary>
          <div style={menuAt} className="fixed z-50 flex max-w-[calc(100vw-24px)] flex-col gap-1 rounded-card border border-line-strong bg-surface p-2 shadow-soft">
            <p className="px-1 pb-1 text-xs font-semibold text-ink-soft">{t('Présents : {0}', [roster.length])}</p>
            <ul className="flex max-h-[min(24rem,60vh)] flex-col gap-1 overflow-y-auto">
              {roster.map((entry) => (
                <PresenceRow
                  key={entry.person.id}
                  entry={entry}
                  followed={entry.person.id === following}
                  onGoTo={onGoTo ? () => { closeMenu(); onGoTo(entry) } : undefined}
                  onFollow={onFollow ? () => { closeMenu(); onFollow(entry.person.id === following ? null : entry.person.id) } : undefined}
                />
              ))}
            </ul>
          </div>
        </details>
      )}
      {followed && onFollow && (
        <span role="status" className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-line bg-accent-soft py-0.5 pl-2.5 pr-0.5 text-xs text-accent-ink">
          <span className="min-w-0 truncate">{t('Vous suivez {0}', [followed.person.firstName || displayName(followed.person)])}</span>
          <button type="button" className={buttonClass({ variant: 'ghost', size: 'sm' }) + ' !min-h-7 !px-2'} onClick={() => onFollow(null)}>{t('Arrêter')}</button>
        </span>
      )}
    </div>
  )
}

function PresenceRow({ entry, followed, onGoTo, onFollow }: { entry: RosterEntry; followed: boolean; onGoTo?: () => void; onFollow?: () => void }) {
  const where = entry.views.map((view) => VIEW_LABELS[view]).join(', ')
  const doing = entry.editing ? t('modifie') : t('regarde')
  const reachable = entry.view !== null
  return (
    <li className="flex items-center gap-2 rounded-control px-1 py-1">
      <Avatar person={entry.person} size="sm" className={entry.teacher ? 'outline-2 outline-offset-1 outline-accent' : ''} />
      <span className="min-w-0 flex-1 text-xs">
        <PersonName className="block font-semibold text-ink" person={entry.person} />
        <span className="flex min-w-0 items-center gap-1.5 text-ink-soft">
          {entry.teacher && <Badge tone="accent" className="!px-1.5 !py-0">{t('Prof')}</Badge>}
          <span className="min-w-0 truncate">{where === '' ? doing : doing + ', ' + where}</span>
        </span>
      </span>
      {onGoTo && (
        <button
          type="button"
          className={buttonClass({ variant: 'ghost', size: 'sm' })}
          disabled={!reachable}
          title={reachable ? undefined : t('Rien à rejoindre : cette personne ne montre pas encore sa vue.')}
          aria-label={t('Aller à {0}', [displayName(entry.person)])}
          onClick={onGoTo}
        >{t('Aller à')}</button>
      )}
      {onFollow && (
        <button
          type="button"
          className={buttonClass({ variant: followed ? 'soft' : 'ghost', size: 'sm' })}
          disabled={!reachable && !followed}
          aria-pressed={followed}
          aria-label={t('Suivre {0}', [displayName(entry.person)])}
          onClick={onFollow}
        >{t('Suivre')}</button>
      )}
    </li>
  )
}

/**
 * Annonce polie des arrivées et départs, par lots. La liste reçue juste
 * après l'ouverture est le point de départ : on ne l'annonce pas.
 */
function useArrivalAnnouncement(participants: CollabUser[]): string | null {
  const [message, setMessage] = useState<string | null>(null)
  const mountedAt = useRef(Date.now())
  const base = useRef(participants)
  const latest = useRef(participants)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    latest.current = participants
    if (timer.current !== null) return
    const settling = Date.now() - mountedAt.current < SETTLE_MS
    timer.current = setTimeout(() => {
      timer.current = null
      const changes = rosterChanges(base.current, latest.current)
      base.current = latest.current
      if (settling) return
      const text = presenceAnnouncement(changes)
      if (text !== null) setMessage(text)
    }, ANNOUNCE_BATCH_MS)
  }, [participants])

  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
  }, [])
  return message
}
