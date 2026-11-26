import { useState } from 'react'
import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { Button } from './ui/Button'
import { Notice } from './ui/Notice'
import { useToast } from './ui/toastContext'

interface SharedCopyNoticeProps {
  /** Crée le document et l'ouvre : message d'erreur, ou null. */
  onKeepCopy: () => Promise<string | null>
}

/**
 * Bandeau d'un modèle reçu par lien : ce n'est pas un document partagé en
 * direct, et le garder demande un geste.
 */
export function SharedCopyNotice({ onKeepCopy }: SharedCopyNoticeProps) {
  useLanguage()
  const [pending, setPending] = useState(false)
  const setStatus = useToast()

  const keep = async () => {
    setPending(true)
    const error = await onKeepCopy()
    // Réussi, l'éditeur est remplacé par la copie : rien d'autre à faire ici.
    if (error) {
      setPending(false)
      setStatus({ kind: 'error', text: t("Erreur : {0}", [error]) })
    }
  }

  return (
    <Notice
      announce={false}
      className="rounded-none border-b border-line"
      action={
        <Button size="sm" loading={pending} loadingLabel={t("Copie en cours…")} onClick={() => void keep()}>
          {t("Garder une copie")}
        </Button>
      }
    >
      {t("Ce lien est une copie figée du modèle au moment du partage. Les modifications de son auteur n'y apparaissent pas, et les vôtres ne lui parviennent pas.")}
    </Notice>
  )
}
