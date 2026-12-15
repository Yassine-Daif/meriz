import { getLanguage, t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useEffect, useId, useRef, useState } from 'react'
import { AD_FREE_DAYS, AD_FREE_MINIMUM, updateHideAds } from '../lib/adFree'
import { supportUrl } from '../lib/supportNudge'
import { Button } from './ui/Button'
import { buttonClass } from './ui/buttonClass'
import { dialogClass } from './ui/dialogClass'
import { isEligible } from './useHideAds'
import type { HideAdsState } from './useHideAds'

interface HideAdsDialogProps {
  open: boolean
  onClose: () => void
  ads: HideAdsState
}

/**
 * La règle du masquage, écrite mot pour mot : réservé aux personnes qui
 * ont fait un don d'au moins 3 € depuis la page de soutien, avec leur
 * compte, pendant 30 jours. Le code de soutien relie le don au compte.
 */
export function HideAdsDialog({ open, onClose, ads }: HideAdsDialogProps) {
  useLanguage()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const { user, support, client, refresh, setHidden } = ads

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      setStatus(null)
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  // Un compte sans code en reçoit un, à coller dans le message du don.
  useEffect(() => {
    if (!open || !user || support?.code) return
    void updateHideAds(client, false).then(() => refresh())
  }, [client, open, refresh, support?.code, user])

  const check = async () => {
    setPending(true)
    const fresh = await refresh()
    const ok = fresh !== null && isEligible(fresh.support) && await setHidden(true)
    setPending(false)
    if (ok) {
      onClose()
      return
    }
    setStatus(t("Aucun don récent d’au moins {0} € n’est encore relié à ce compte. Un don arrive en quelques minutes : réessayez un peu plus tard, ou écrivez-nous si le problème dure.", [AD_FREE_MINIMUM]))
  }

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
      <div className="flex flex-col gap-3 p-6 text-sm leading-6 text-ink-soft">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight text-ink">{t("Masquer les publicités")}</h2>
        <p>{t("Cette option est réservée aux personnes qui soutiennent Meriz. Elle s’active pendant {0} jours après un don d’au moins {1} € fait depuis la page de soutien, avec votre compte Meriz. Passé ce délai, les publicités reviennent, sauf si vous soutenez Meriz chaque mois.", [AD_FREE_DAYS, AD_FREE_MINIMUM])}</p>
        <p>{t("Les publicités financent le serveur et le développement : elles restent discrètes et ne vous pistent pas.")}</p>
        {user ? (
          <p>
            {t("Votre code de soutien :")}{' '}
            <strong className="select-all font-mono text-ink">{support?.code ?? '…'}</strong>
            {'. '}
            {t("Collez-le dans le message de votre don : il relie le don à votre compte, même avec une autre adresse email.")}
          </p>
        ) : (
          <p className="font-medium text-ink">{t("Connectez-vous d’abord à votre compte Meriz, ou créez-en un : le don doit être relié à un compte.")}</p>
        )}
        {status && <p role="status" className="text-ink">{status}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <a
            href={`${supportUrl(getLanguage())}#${getLanguage() === 'en' ? 'hide-ads' : 'masquer-les-pubs'}`}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass({ variant: 'primary', size: 'sm' })}
          >
            {t("Faire un don")}<span className="sr-only">{t(" (nouvel onglet)")}</span>
          </a>
          {user && (
            <Button size="sm" loading={pending} loadingLabel={t("Vérification…")} onClick={() => void check()}>
              {t("J’ai fait mon don")}</Button>
          )}
          <Button size="sm" variant="ghost" onClick={onClose}>{t("Fermer")}</Button>
        </div>
      </div>
    </dialog>
  )
}
