import { useLanguage } from "../lib/useLanguage"
import { useEffect, useRef } from 'react'
import { useStore, ViewportPortal } from '@xyflow/react'
import type { CommentPosition } from '../lib/commentsApi'
import type { AvatarPerson } from '../components/ui/Avatar'
import { initials } from '../lib/initials'

export interface CommentPin {
  id: string
  /** Rang dans le fil : il reste dans le nom accessible. */
  index: number
  position: CommentPosition
  label: string
  resolved: boolean
  author: AvatarPerson
  replies: number
}

interface CommentPinsProps {
  pins: CommentPin[]
  onOpen: (commentId: string) => void
  /** Survol ou focus d'une pastille : l'aperçu s'ouvre. Null : il se ferme. */
  onPreview: (commentId: string | null) => void
  /** Bulle ouverte : sa pastille le dit (`aria-expanded`). */
  openId: string | null
  /** Aperçu affiché, relié à sa pastille par `aria-describedby`. */
  preview: { id: string; tooltipId: string } | null
  /** Pastille à focaliser. Le jeton rejoue un même identifiant. */
  focus: { id: string; nonce: number } | null
  /** Un geste est en cours sur la zone : les bulles laissent passer. */
  muted: boolean
}

/**
 * Les bulles de commentaires, posées dans le repère du modèle : elles
 * restent sur leur point au zoom et au déplacement, et gardent leur
 * taille à l'écran, comme dans un outil de maquette.
 *
 * Chaque pastille montre les initiales de l'auteur, sur ses couleurs, et
 * le nombre de réponses. Une bulle réglée est atténuée, en pointillés.
 *
 * Le calque entier est transparent aux pointeurs ; seuls les boutons
 * reçoivent le clic. Sans cela il volerait chaque geste destiné à un
 * nœud. Pendant un geste d'outil, il devient transparent en entier.
 */
export function CommentPins({ pins, onOpen, onPreview, openId, preview, focus, muted }: CommentPinsProps) {
  useLanguage()
  const zoom = useStore((state) => state.transform[2])
  const buttons = useRef(new Map<string, HTMLButtonElement>())

  useEffect(() => {
    if (focus !== null) buttons.current.get(focus.id)?.focus()
  }, [focus])

  if (pins.length === 0) {
    return null
  }

  return (
    <ViewportPortal>
      <div
        className="pointer-events-none absolute"
        style={{ left: 0, top: 0, width: 1, height: 1, zIndex: 1001 }}
      >
        {pins.map((pin) => (
          <button
            key={pin.id}
            type="button"
            data-comment-pin={pin.id}
            ref={(node) => {
              if (node) buttons.current.set(pin.id, node)
              else buttons.current.delete(pin.id)
            }}
            onClick={() => onOpen(pin.id)}
            onPointerEnter={() => onPreview(pin.id)}
            onPointerLeave={() => onPreview(null)}
            onFocus={() => onPreview(pin.id)}
            onBlur={() => onPreview(null)}
            aria-label={pin.label}
            aria-expanded={openId === pin.id}
            aria-describedby={preview?.id === pin.id ? preview.tooltipId : undefined}
            className={`nodrag nopan absolute flex h-8 w-8 items-center justify-center rounded-full rounded-bl-none border-2 text-[0.7rem] font-semibold shadow-soft ${
              pin.resolved ? 'border-dashed border-line-strong opacity-60' : 'border-surface'
            } ${openId === pin.id ? 'outline-2 outline-offset-1 outline-accent' : ''}`}
            style={{
              // Les couleurs viennent du profil, comme une pastille d'avatar.
              backgroundColor: pin.author.avatarBg,
              color: pin.author.avatarFg,
              // L'ancre suit le modèle, la bulle garde sa taille à l'écran.
              transform: `translate(${pin.position.x}px, ${pin.position.y}px) scale(${1 / zoom}) translate(0, -100%)`,
              transformOrigin: '0 0',
              pointerEvents: muted ? 'none' : 'auto',
            }}
          >
            {/* Le texte porte l'état : les initiales, ou une coche quand c'est réglé. */}
            <span aria-hidden="true">{pin.resolved ? '✓' : initials(pin.author)}</span>
            {pin.replies > 0 && (
              <span aria-hidden="true" className="absolute -right-2 -top-2 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[0.6rem] font-semibold text-surface">
                {pin.replies}
              </span>
            )}
          </button>
        ))}
      </div>
    </ViewportPortal>
  )
}
