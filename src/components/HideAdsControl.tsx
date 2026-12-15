import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useState } from 'react'
import { ToggleSwitch } from './ToggleSwitch'
import { HideAdsDialog } from './HideAdsDialog'
import { useHideAds } from './useHideAds'

/** L'interrupteur des préférences, visible par tous. */
export function HideAdsControl() {
  useLanguage()
  const ads = useHideAds()
  const [explaining, setExplaining] = useState(false)

  const change = async (next: boolean) => {
    if (!next) {
      await ads.setHidden(false)
      return
    }
    if (!ads.eligible || !(await ads.setHidden(true))) setExplaining(true)
  }

  return <>
    <ToggleSwitch
      label={t("Masquer les publicités")}
      description={t("Réservé aux personnes qui soutiennent Meriz par un don.")}
      checked={ads.hidden}
      onChange={(next) => void change(next)}
    />
    <HideAdsDialog open={explaining} onClose={() => setExplaining(false)} ads={ads} />
  </>
}
