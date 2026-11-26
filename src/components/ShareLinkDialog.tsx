import { useEffect, useId, useRef } from 'react'
import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { buttonClass } from './ui/buttonClass'
import { dialogClass } from './ui/dialogClass'

interface ShareLinkDialogProps {
  /** Lien à copier à la main, ou null quand la fenêtre est fermée. */
  url: string | null
  onClose: () => void
}

/**
 * Repli quand le presse-papier est refusé : le lien s'affiche déjà
 * sélectionné, prêt pour Ctrl+C.
 */
export function ShareLinkDialog({ url, onClose }: ShareLinkDialogProps) {
  useLanguage()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const titleId = useId()
  const helpId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (url !== null && !dialog.open) {
      dialog.showModal()
      fieldRef.current?.select()
    } else if (url === null && dialog.open) {
      dialog.close()
    }
  }, [url])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      className={dialogClass('md')}
    >
      <div className="p-6">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight">
          {t("Lien de partage")}
        </h2>
        <p id={helpId} className="mt-2 text-sm leading-6 text-ink-soft">
          {t("Le navigateur n'a pas autorisé la copie automatique. Le lien est sélectionné : copiez-le avec Ctrl+C.")}
        </p>
        <textarea
          ref={fieldRef}
          readOnly
          rows={4}
          value={url ?? ''}
          aria-label={t("Lien de partage")}
          aria-describedby={helpId}
          onFocus={(event) => event.currentTarget.select()}
          className="mt-3 w-full resize-none rounded-control border border-line-strong bg-shell p-2 font-mono text-xs"
        />
        <div className="mt-4 flex justify-end">
          <button type="button" onClick={onClose} className={buttonClass({ variant: 'secondary' })}>
            {t("Fermer")}
          </button>
        </div>
      </div>
    </dialog>
  )
}
