import { t } from '../i18n/runtime'
import { displayName } from '../lib/authApi'
import { formatCommentDate, repliesLabel } from '../lib/commentsApi'
import type { Comment } from '../lib/commentsApi'
import { useLanguage } from '../lib/useLanguage'
import { Avatar } from '../components/ui/Avatar'
import { PREVIEW_WIDTH } from './commentPlacement'

interface CommentPreviewProps {
  id: string
  comment: Comment
  replies: number
  at: { left: number; top: number }
  /** La souris passe sur l'aperçu : il reste ouvert (WCAG 1.4.13). */
  onHold: (holding: boolean) => void
}

/**
 * Aperçu d'une bulle, au survol ou au focus de sa pastille : qui, quand,
 * le début du texte, et combien de réponses. Rien à cliquer dedans :
 * c'est une infobulle, la pastille ouvre la bulle complète.
 */
export function CommentPreview({ id, comment, replies, at, onHold }: CommentPreviewProps) {
  useLanguage()
  return (
    <div
      id={id}
      role="tooltip"
      onPointerEnter={() => onHold(true)}
      onPointerLeave={() => onHold(false)}
      style={{ left: at.left, top: at.top, width: PREVIEW_WIDTH }}
      className="nodrag nopan nowheel absolute z-[1002] rounded-card border border-line-strong bg-surface p-3 text-left shadow-lift"
    >
      <div className="flex min-w-0 items-center gap-2">
        <Avatar person={comment.author} size="sm" />
        <span className="min-w-0">
          <span className="block truncate text-xs font-semibold text-ink">{displayName(comment.author) || t('Participant')}</span>
          <time className="block text-xs text-ink-soft" dateTime={comment.createdAt ?? undefined}>{formatCommentDate(comment.createdAt)}</time>
        </span>
      </div>
      <p className="mt-2 line-clamp-2 text-sm leading-5 text-ink [overflow-wrap:anywhere]">{comment.body}</p>
      {(replies > 0 || comment.resolved) && (
        <p className="mt-1.5 text-xs text-ink-soft">
          {[replies > 0 ? repliesLabel(replies) : null, comment.resolved ? t('Résolu') : null].filter(Boolean).join(' · ')}
        </p>
      )}
    </div>
  )
}
