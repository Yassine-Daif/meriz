import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { t } from '../i18n/runtime'
import { displayName } from '../lib/authApi'
import { canDeleteComment, formatCommentDate } from '../lib/commentsApi'
import type { Comment } from '../lib/commentsApi'
import { useLanguage } from '../lib/useLanguage'
import type { CollabUser } from '../model/collabProvider'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { FormAlert } from '../components/FormAlert'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import type { CommentsThread } from '../components/useComments'
import { useDraftGuard } from '../components/useDraftGuard'
import { BUBBLE_WIDTH } from './commentPlacement'

interface CommentBubbleProps {
  root: Comment
  replies: Comment[]
  /** Rang de la bulle, comme dans le panneau. */
  index: number
  me: CollabUser
  thread: CommentsThread
  at: { left: number; top: number }
  onClose: () => void
  onDirtyChange: (dirty: boolean) => void
  /** Hauteur réelle, pour que la bulle reste dans la zone. */
  onMeasure: (height: number) => void
}

/**
 * Une discussion ouverte sur le schéma, près de sa pastille : le fil,
 * une réponse, la résolution et la suppression selon les droits. Le
 * focus entre dans le champ de réponse. Échap ferme, et une réponse en
 * cours n'est jamais jetée sans confirmation.
 */
export function CommentBubble({ root, replies, index, me, thread, at, onClose, onDirtyChange, onMeasure }: CommentBubbleProps) {
  useLanguage()
  const titleId = useId()
  const fieldId = useId()
  const box = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState('')
  const [confirmClose, setConfirmClose] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Comment | null>(null)
  const dirty = body.trim() !== ''
  const canModerate = me.role === 'teacher'
  useDraftGuard(dirty)
  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange(false), [onDirtyChange])
  useEffect(() => { field.current?.focus() }, [root.id])

  useEffect(() => {
    const element = box.current
    if (element === null) return
    const observer = new ResizeObserver(() => onMeasure(element.offsetHeight))
    observer.observe(element)
    return () => observer.disconnect()
  }, [onMeasure])

  const run = async (action: () => Promise<string | null>, success: string): Promise<boolean> => {
    if (busy) return false
    setBusy(true)
    const failure = await action()
    setBusy(false)
    if (failure === null) {
      setStatus(success)
      return true
    }
    setStatus('')
    setError(failure)
    setAttempt((count) => count + 1)
    return false
  }

  const reply = async () => {
    const trimmed = body.trim()
    if (trimmed === '') {
      setError(t('Écrivez un commentaire avant de l’envoyer.'))
      setAttempt((count) => count + 1)
      return
    }
    setError('')
    const sent = await run(async () => (await thread.add({ body: trimmed, position: null, parentId: root.id }))?.message ?? null, t('Réponse envoyée.'))
    if (sent) setBody('')
  }

  const close = () => (dirty ? setConfirmClose(true) : onClose())

  const onFieldKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void reply()
    }
  }

  const author = displayName(root.author) || t('Participant')

  return (
    <div
      ref={box}
      data-comment-bubble
      role="dialog"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || confirmClose || pendingDelete !== null) return
        event.preventDefault()
        event.stopPropagation()
        close()
      }}
      style={{ left: at.left, top: at.top, width: BUBBLE_WIDTH }}
      className="nodrag nopan nowheel absolute z-[1002] flex max-h-[min(30rem,calc(100%-1rem))] flex-col rounded-card border border-line-strong bg-surface shadow-lift"
    >
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <h2 id={titleId} className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
          {t('Bulle {0} de {1}', [index + 1, author])}
        </h2>
        {root.resolved && <Badge tone="sage">{t('Résolu')}</Badge>}
        <Button size="sm" variant="ghost" onClick={close}>{t('Fermer')}</Button>
      </div>

      <ol className="flex min-h-0 flex-col gap-3 overflow-y-auto px-3 py-2">
        {[root, ...replies].map((comment) => (
          <li key={comment.id} className={comment === root ? undefined : 'border-l-2 border-mark pl-2'}>
            <div className="flex min-w-0 items-center gap-2">
              <Avatar person={comment.author} size="sm" />
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-ink">
                  {displayName(comment.author) || t('Participant')}{comment.author.id === me.id ? t(' (vous)') : ''}
                </span>
                <time className="block text-xs text-ink-soft" dateTime={comment.createdAt ?? undefined}>{formatCommentDate(comment.createdAt)}</time>
              </span>
            </div>
            <p className="mt-1 text-sm leading-6 whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{comment.body}</p>
            {canDeleteComment(comment, me.id, canModerate) && (
              <Button size="sm" variant="ghost" disabled={busy} aria-label={t('Supprimer le commentaire de {0}', [displayName(comment.author)])} onClick={() => setPendingDelete(comment)}>
                {t('Supprimer')}
              </Button>
            )}
          </li>
        ))}
      </ol>

      <form onSubmit={(event) => { event.preventDefault(); void reply() }} className="flex flex-col gap-2 border-t border-line px-3 py-2">
        <FormAlert message={error} attempt={attempt} />
        <p role="status" aria-live="polite" className="sr-only">{status}</p>
        <label htmlFor={fieldId} className="text-xs font-semibold text-ink">{t('Répondre')}</label>
        <textarea
          id={fieldId}
          ref={field}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={onFieldKeyDown}
          rows={2}
          maxLength={2000}
          aria-describedby={fieldId + '-aide'}
          className="w-full resize-y rounded-control border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
        />
        <p id={fieldId + '-aide'} className="text-xs text-ink-soft">{t('Entrée pour envoyer, Maj+Entrée pour aller à la ligne.')}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => void run(
              async () => (root.resolved ? await thread.reopen(root.id) : await thread.resolve(root.id))?.message ?? null,
              root.resolved ? t('Commentaire rouvert.') : t('Commentaire marqué résolu.'),
            )}
          >
            {root.resolved ? t('Rouvrir') : t('Marquer résolu')}
          </Button>
          <Button type="submit" size="sm" variant="primary" loading={busy} loadingLabel={t('Envoi…')}>{t('Répondre')}</Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmClose}
        title={t('Abandonner la réponse')}
        message={t('Le texte que vous avez tapé sera perdu.')}
        confirmLabel={t('Oui, abandonner')}
        onConfirm={() => { setConfirmClose(false); onClose() }}
        onCancel={() => { setConfirmClose(false); field.current?.focus() }}
      />
      <ConfirmDialog
        open={pendingDelete !== null}
        title={t('Supprimer le commentaire')}
        message={pendingDelete === root
          ? t('Ce commentaire et ses réponses seront supprimés pour tout le monde. Cette action est définitive.')
          : t('Cette réponse sera supprimée pour tout le monde. Cette action est définitive.')}
        confirmLabel={t('Oui, supprimer')}
        onConfirm={() => {
          const target = pendingDelete
          setPendingDelete(null)
          if (target === null) return
          void run(async () => (await thread.remove(target.id))?.message ?? null, t('Commentaire supprimé.')).then((done) => {
            if (done && target === root) onClose()
          })
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}
