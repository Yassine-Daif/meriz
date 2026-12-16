import { t, getLanguage } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useEffect, useId, useRef } from 'react'
import type { Mcd } from '../model/mcd'
import type { ConventionChange, ConventionLogEntry, ConventionValue } from '../model/conventionsLog'
import { conventionValues } from '../model/conventionsLog'
import { ruleLabel, valueLabel } from './conventionLabels'
import { Button } from './ui/Button'
import { dialogClass } from './ui/dialogClass'

interface ConventionsHistoryDialogProps {
  open: boolean
  onClose: () => void
  log: readonly ConventionLogEntry[]
  /** Changements pas encore vus, mis en tête et marqués « Nouveau ». */
  fresh: ReadonlySet<string>
  mcd: Mcd
  canEdit: boolean
  onRestore: (rule: string, value: ConventionValue) => void
}

/**
 * L'historique des conventions : qui a changé quoi, et quand, du plus
 * récent au plus ancien. Chaque réglage peut revenir à sa valeur d'avant,
 * pour qui a le droit de changer les conventions.
 */
export function ConventionsHistoryDialog({ open, onClose, log, fresh, mcd, canEdit, onRestore }: ConventionsHistoryDialogProps) {
  useLanguage()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  const current = conventionValues(mcd.conventions)
  const entries = [...log].reverse().sort((a, b) => Number(fresh.has(b.id)) - Number(fresh.has(a.id)))
  const when = (at: string) => new Date(at).toLocaleString(getLanguage() === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const restorable = (change: ConventionChange) => canEdit && (current[change.rule] ?? null) !== change.before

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
        <h2 id={titleId} className="text-lg font-semibold tracking-tight text-ink">{t("Historique des conventions")}</h2>
        <p>{t("Les conventions valent pour tout le fichier. Chaque changement est noté ici, avec son auteur et son heure.")}</p>
        {!canEdit && <p className="font-medium text-ink">{t("Seul le propriétaire du fichier change les conventions.")}</p>}
        {entries.length === 0 ? (
          <p>{t("Aucun changement noté pour l’instant.")}</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {entries.map((entry) => (
              <li key={entry.id} className={`rounded-lg border px-3 py-2 ${fresh.has(entry.id) ? 'border-accent bg-accent-soft' : 'border-line'}`}>
                <p className="text-xs">
                  {fresh.has(entry.id) && <span className="mr-2 font-semibold text-accent-ink">{t("Nouveau")}</span>}
                  <span className="font-medium text-ink">{entry.by.name ?? t("Sans compte")}</span>
                  {' · '}
                  <time dateTime={entry.at}>{when(entry.at)}</time>
                </p>
                <ul className="mt-1 flex flex-col gap-1">
                  {entry.changes.map((change) => (
                    <li key={change.rule} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-ink">{ruleLabel(change.rule, mcd)}</span>
                      <span>{t("{0} → {1}", [valueLabel(change.rule, change.before), valueLabel(change.rule, change.after)])}</span>
                      {restorable(change) && (
                        <Button size="sm" variant="ghost" onClick={() => onRestore(change.rule, change.before)}>
                          {t("Revenir à « {0} »", [valueLabel(change.rule, change.before)])}</Button>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
        <div className="mt-2 flex justify-end">
          <Button size="sm" onClick={onClose}>{t("Fermer")}</Button>
        </div>
      </div>
    </dialog>
  )
}
