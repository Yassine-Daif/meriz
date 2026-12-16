import { t } from '../../i18n/runtime'
import { useLanguage } from '../../lib/useLanguage'
import { useMemo, useState } from 'react'
import type { ApiClient } from '../../lib/apiClient'
import { updateAssignment } from '../../lib/assignmentsApi'
import type { Assignment } from '../../lib/assignmentsApi'
import type { AssignmentConventions } from '../../lib/assignmentConventions'
import { presetOf } from '../../lib/conventionsPreset'
import { parseModelFile } from '../../lib/persistence'
import { emptyEditorState } from '../../model/document'
import type { Mcd } from '../../model/mcd'
import { ConventionsFields } from '../ConventionsFields'
import { ToggleSwitch } from '../ToggleSwitch'
import { usePresetSource } from '../useConventionsPreset'
import { Button } from '../ui/Button'

/** Le MCD du fichier de base, pour l'aperçu des clés. Sans base : un modèle vide. */
function baseMcd(content: string | null): Mcd {
  const parsed = content ? parseModelFile(content) : null
  return parsed?.ok ? parsed.state.mcd : emptyEditorState().mcd
}

/**
 * Conventions d'un devoir ou d'un examen. Elles s'appliquent au travail
 * de chaque élève quand il l'ouvre, fichier de base compris : le devoir
 * gagne. Imposées, l'élève les lit sans les changer. Un rendu fait avec
 * d'autres conventions reste accepté, et la correction le signale.
 */
export function AssignmentConventionsPanel({ client, assignment, onSaved }: { client: ApiClient; assignment: Assignment; onSaved: (assignment: Assignment) => void }) {
  useLanguage()
  const preset = usePresetSource()
  const mcd = useMemo(() => baseMcd(assignment.baseContent), [assignment.baseContent])
  // Pré-rempli : le réglage du devoir, sinon les conventions de la base, sinon « mon réglage ».
  const [draft, setDraft] = useState<AssignmentConventions | null>(() => assignment.conventionsSettings
    ?? { conventions: presetOf(mcd.conventions) ?? preset ?? {}, imposed: true })
  const [enabled, setEnabled] = useState(assignment.conventionsSettings != null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const settings = draft ?? { conventions: {}, imposed: true }

  const save = async () => {
    if (pending) return
    setPending(true)
    setMessage(null)
    const next = enabled ? { conventions: presetOf(settings.conventions) ?? {}, imposed: settings.imposed } : null
    try {
      const result = await updateAssignment(client, assignment.id, { conventionsSettings: next })
      if (result.ok) {
        onSaved(result.value)
        setMessage({ tone: 'ok', text: t("Conventions enregistrées. Elles s'appliquent quand chaque élève ouvre son travail.") })
      } else {
        setMessage({ tone: 'error', text: result.error.message })
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="max-w-3xl space-y-5">
      <h4 className="text-lg font-semibold">{t("Conventions du devoir")}</h4>
      <p className="text-sm text-ink-soft">
        {t("Les règles de nommage du MLD et du SQL pour ce devoir : clés étrangères, tables, notation. Elles s'appliquent au travail de chaque élève à l'ouverture, même s'il part du fichier de base.")}</p>
      <ToggleSwitch
        label={t("Fixer les conventions de ce devoir")}
        description={t("Non : chaque élève garde les conventions de son fichier.")}
        checked={enabled}
        onChange={(on) => { setEnabled(on); setMessage(null) }}
      />
      {enabled && (
        <>
          <ToggleSwitch
            label={t("Imposer ces conventions")}
            description={t("L'élève les voit sans pouvoir les changer, en devoir comme en examen.")}
            checked={settings.imposed}
            onChange={(imposed) => setDraft({ ...settings, imposed })}
          />
          <div className="rounded-card border border-line bg-surface p-4">
            <ConventionsFields
              conventions={settings.conventions}
              onChange={(conventions) => { setDraft({ ...settings, conventions }); setMessage(null) }}
              mcd={{ ...mcd, conventions: settings.conventions }}
              disabled={pending}
            />
          </div>
        </>
      )}
      <Button variant="primary" loading={pending} onClick={() => void save()}>{t("Enregistrer")}</Button>
      {message && <p role={message.tone === 'error' ? 'alert' : 'status'} className={`text-sm ${message.tone === 'error' ? 'text-danger' : 'text-ink-soft'}`}>{message.text}</p>}
    </section>
  )
}
