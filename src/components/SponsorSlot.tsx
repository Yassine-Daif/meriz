import { getLanguage, t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useEffect, useState } from 'react'
import { createApiClient } from '../lib/apiClient'
import { getApiBaseUrl } from '../lib/apiConfig'
import { fetchSponsor } from '../lib/adFree'
import type { Sponsor } from '../lib/adFree'
import { HideAdsDialog } from './HideAdsDialog'
import { useHideAds } from './useHideAds'

function advertiseUrl(language: string): string {
  return language === 'en' ? 'https://meriz.fr/en/advertise.html' : 'https://meriz.fr/annoncer.html'
}

/**
 * L'emplacement sponsorisé de l'accueil, et le seul de l'application :
 * jamais dans l'éditeur, une classe ou un examen. Sans annonce (ou hors
 * ligne), il présente la page « Annoncer sur Meriz ». La hauteur ne
 * change pas quand l'annonce arrive.
 */
export function SponsorSlot() {
  useLanguage()
  const ads = useHideAds()
  const [sponsor, setSponsor] = useState<Sponsor | null>(null)
  const [explaining, setExplaining] = useState(false)

  // Pas de demande quand les pubs sont masquées : l'affichage ne serait pas compté à tort.
  useEffect(() => {
    if (ads.hidden) return
    const client = createApiClient({ baseUrl: getApiBaseUrl(), getToken: () => null, onServiceSignal: () => {} })
    if (!client.isConfigured) return
    let cancelled = false
    void fetchSponsor(client).then((outcome) => {
      if (!cancelled && outcome.ok) setSponsor(outcome.value)
    })
    return () => { cancelled = true }
  }, [ads.hidden])

  if (ads.hidden) return null

  const hide = async () => {
    if (!ads.eligible || !(await ads.setHidden(true))) setExplaining(true)
  }

  return (
    <aside aria-label={t("Sponsor")} className="mt-8 rounded-panel border border-line bg-surface px-5 py-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-micro font-semibold uppercase tracking-wide text-ink-soft">{t("Sponsor")}</span>
        <button type="button" onClick={() => void hide()} className="text-xs text-ink-soft underline underline-offset-2 hover:text-ink">
          {t("Masquer les publicités")}</button>
      </div>
      <div className="mt-2 flex min-h-16 items-center gap-4">
        {sponsor ? <>
          {sponsor.imageUrl && <img src={sponsor.imageUrl} alt="" width={64} height={64} className="h-16 w-16 shrink-0 rounded-control object-contain" />}
          <p className="min-w-0 text-sm leading-6">
            <a href={sponsor.clickUrl} target="_blank" rel="sponsored noopener" className="font-semibold text-ink underline underline-offset-2 hover:text-accent-ink">
              {sponsor.title}<span className="sr-only">{t(" (nouvel onglet)")}</span></a>
            <span className="block text-ink-soft">{sponsor.text}</span>
          </p>
        </> : (
          <p className="min-w-0 text-sm leading-6 text-ink-soft">
            {t("Votre annonce ici, vue par les étudiants, enseignants et développeurs qui conçoivent des bases de données et des applications web.")}{' '}
            <a href={advertiseUrl(getLanguage())} target="_blank" rel="noopener noreferrer" className="font-medium text-accent-ink underline underline-offset-2 hover:text-ink">
              {t("Annoncer sur Meriz")}<span className="sr-only">{t(" (nouvel onglet)")}</span></a>
          </p>
        )}
      </div>
      <HideAdsDialog open={explaining} onClose={() => setExplaining(false)} ads={ads} />
    </aside>
  )
}
