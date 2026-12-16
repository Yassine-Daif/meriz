import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useState } from 'react'
import type { ModelConventions } from '../model/mcd'
import { presetOf, samePreset } from '../lib/conventionsPreset'
import { useConventionsPreset } from './useConventionsPreset'
import { Button } from './ui/Button'

interface ConventionsPresetBarProps {
  conventions: ModelConventions
  /** Applique les règles du réglage, en gardant les noms choisis du modèle. */
  onApply: (rules: ModelConventions) => void
  canEdit: boolean
}

/**
 * « Mon réglage » : enregistrer les conventions de ce document pour les
 * retrouver ailleurs, les appliquer ici, ou les appliquer à chaque
 * nouveau document.
 */
export function ConventionsPresetBar({ conventions, onApply, canEdit }: ConventionsPresetBarProps) {
  useLanguage()
  const { preset, inAccount, save, auto, setAuto } = useConventionsPreset()
  const [status, setStatus] = useState<string | null>(null)
  const current = presetOf(conventions)
  const differs = preset !== null && !samePreset(preset, current)

  const store = async () => {
    const ok = await save(current)
    setStatus(ok
      ? inAccount ? t("Réglage enregistré dans votre compte.") : t("Réglage enregistré dans ce navigateur.")
      : t("Le réglage n'a pas pu être enregistré. Réessayez."))
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-line px-2 py-2">
      <p className="text-xs font-medium text-ink">{t("Mon réglage")}</p>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="ghost" disabled={samePreset(preset, current)} onClick={() => void store()}>
          {t("Enregistrer comme mon réglage")}</Button>
        {differs && canEdit && (
          <Button size="sm" variant="ghost" onClick={() => { onApply(preset); setStatus(t("Votre réglage est appliqué à ce document.")) }}>
            {t("Appliquer mon réglage")}</Button>
        )}
      </div>
      {preset && (
        <label className="flex items-start gap-2 text-xs text-ink-soft">
          <input type="checkbox" className="mt-0.5" checked={auto} onChange={(event) => setAuto(event.target.checked)} />
          <span>{t("L'appliquer à chaque nouveau document")}</span>
        </label>
      )}
      {status && <p role="status" className="text-xs text-ink-soft">{status}</p>}
    </div>
  )
}
