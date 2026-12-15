import { t } from "../../i18n/runtime"
import { useLanguage } from "../../lib/useLanguage"
import { LanguageControl } from './LanguageControl'
import { useId, useRef } from 'react'
import { ThemeToggle } from './ThemeToggle'
import { UiScaleControl } from '../UiScaleControl'
import { motionStore } from '../../lib/motion'
import { useMotion } from '../../lib/useMotion'
import { ToggleSwitch } from '../ToggleSwitch'
import { Button } from './Button'
import { Icon } from './Icon'
import { dialogClass } from './dialogClass'
import { InterfaceModeControl } from '../InterfaceModeControl'
import { HideAdsControl } from '../HideAdsControl'

/** showAds : faux pendant un examen, où aucun lien ne doit ouvrir d'onglet. */
export function PreferencesControl({ showAds = true }: { showAds?: boolean } = {}) {
  useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const displayId = useId()
  const noteId = useId()
  const { preference, reduced } = useMotion()
  return <>
    <Button size="sm" variant="ghost" title={t("Préférences de l’interface")} aria-label={t("Préférences")} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <Icon name="settings" /><span className="hidden sm:inline">{t("Préférences")}</span><span className="sr-only sm:hidden">{t("Préférences")}</span>
    </Button>
    <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={noteId} className={dialogClass('lg')}>
      <div className="space-y-4 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 id={titleId} className="text-xl font-semibold">{t("Préférences")}</h2><p id={noteId} className="text-xs text-ink-soft">{t("Ces réglages s’appliquent à cet appareil, avec ou sans compte.")}</p></div><Button size="sm" variant="ghost" aria-label={t("Fermer")} onClick={() => dialog.current?.close()}><Icon name="close" /></Button></div>
        <section aria-labelledby={displayId} className="space-y-3">
          <h2 id={displayId} className="text-lg font-semibold">{t("Affichage")}</h2>
          <div className="grid min-w-0 gap-x-8 gap-y-4 md:grid-cols-2">
            <div className="min-w-0 space-y-4">
              <LanguageControl />
              <div className="space-y-2"><p className="text-sm font-medium">{t("Taille des textes")}</p><UiScaleControl /></div>
            </div>
            <div className="min-w-0 space-y-4">
              <ThemeToggle showLegend size="md" />
              <ToggleSwitch label={t("Animer l’interface")} checked={preference} onChange={motionStore.setPreference} description={t("Des transitions courtes et des réactions discrètes. Votre choix est mémorisé sur cet appareil.")} />
              {reduced && <p role="status" className="text-sm text-ink-soft">{t("Votre système demande de réduire les mouvements : les animations restent désactivées.")}</p>}
            </div>
          </div>
        </section>
        <div className="border-t border-line pt-4"><InterfaceModeControl sideBySide /></div>
        {showAds && <div className="border-t border-line pt-4"><HideAdsControl /></div>}
      </div>
    </dialog>
  </>
}
