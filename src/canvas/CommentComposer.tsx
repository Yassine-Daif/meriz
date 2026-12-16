import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { FormAlert } from '../components/FormAlert'
import { Button } from '../components/ui/Button'
import { useDraftGuard } from '../components/useDraftGuard'
import { COMPOSER_WIDTH } from './commentPlacement'

interface CommentComposerProps {
  at: { left: number; top: number }
  /** Rend l'erreur à afficher, ou null si le commentaire est parti. */
  onSubmit: (body: string) => Promise<string | null>
  onCancel: () => void
  onDirtyChange: (dirty: boolean) => void
}

/**
 * Saisie sur place d'une nouvelle bulle, là où l'on a cliqué. Entrée
 * envoie, Maj+Entrée passe à la ligne, Échap annule. Un texte tapé n'est
 * jamais jeté sans confirmation.
 */
export function CommentComposer({ at, onSubmit, onCancel, onDirtyChange }: CommentComposerProps) {
  useLanguage()
  const fieldId = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const dirty = body.trim() !== ''
  useDraftGuard(dirty)
  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange(false), [onDirtyChange])
  useEffect(() => { field.current?.focus() }, [])

  const send = async () => {
    const trimmed = body.trim()
    if (busy) return
    if (trimmed === '') {
      setError(t('Écrivez un commentaire avant de l’envoyer.'))
      setAttempt((count) => count + 1)
      return
    }
    setBusy(true)
    const failure = await onSubmit(trimmed)
    setBusy(false)
    if (failure !== null) {
      setError(failure)
      setAttempt((count) => count + 1)
    }
  }

  const cancel = () => (dirty ? setConfirming(true) : onCancel())

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void send()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      cancel()
    }
  }

  return (
    <form
      onSubmit={(event) => { event.preventDefault(); void send() }}
      style={{ left: at.left, top: at.top, width: COMPOSER_WIDTH }}
      className="nodrag nopan nowheel absolute z-[1002] flex flex-col gap-2 rounded-card border border-line-strong bg-surface p-3 shadow-lift"
    >
      <FormAlert message={error} attempt={attempt} />
      <label htmlFor={fieldId} className="text-xs font-semibold text-ink">{t('Nouveau commentaire')}</label>
      <textarea
        id={fieldId}
        ref={field}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={onKeyDown}
        rows={3}
        maxLength={2000}
        aria-describedby={fieldId + '-aide'}
        className="w-full resize-y rounded-control border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
      />
      <p id={fieldId + '-aide'} className="text-xs text-ink-soft">{t('Entrée pour envoyer, Maj+Entrée pour aller à la ligne.')}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={cancel}>{t('Annuler')}</Button>
        <Button type="submit" size="sm" variant="primary" loading={busy} loadingLabel={t('Envoi…')}>{t('Commenter')}</Button>
      </div>
      <ConfirmDialog
        open={confirming}
        title={t('Abandonner le commentaire')}
        message={t('Le texte que vous avez tapé sera perdu.')}
        confirmLabel={t('Oui, abandonner')}
        onConfirm={() => { setConfirming(false); onCancel() }}
        onCancel={() => { setConfirming(false); field.current?.focus() }}
      />
    </form>
  )
}
