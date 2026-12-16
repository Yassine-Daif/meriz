import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { ToggleSwitch } from './ToggleSwitch'

/**
 * Correction d'un rendu fait avec d'autres conventions que celles du
 * devoir. Le rendu reste tel quel ; l'interrupteur recalcule seulement
 * le MLD et le SQL affichés avec les conventions du devoir.
 */
export function ReviewConventionsNotice({ assignmentView, onChange }: { assignmentView: boolean; onChange: (on: boolean) => void }) {
  useLanguage()
  return (
    <div role="note" className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-apricot-soft px-4 py-2 text-sm text-ink">
      <p className="min-w-0">
        <strong className="font-semibold">{t("Conventions modifiées.")}</strong>{' '}
        {t("Ce rendu n'utilise pas les conventions du devoir. Le travail de l'élève n'est pas changé.")}
      </p>
      <ToggleSwitch label={t("Voir avec les réglages du devoir")} checked={assignmentView} onChange={onChange} />
    </div>
  )
}
