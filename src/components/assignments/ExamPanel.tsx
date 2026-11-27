import { localeTag, t } from "../../i18n/runtime"
import { useLanguage } from "../../lib/useLanguage"
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ApiClient } from '../../lib/apiClient'
import type { Assignment } from '../../lib/assignmentsApi'
import { displayName } from '../../lib/authApi'
import {
  CLOSED_EXAM,
  EXAM_TOOLS,
  examEventLabel,
  examSourceLabel,
  examToolLabel,
  focusLossCounts,
  listExamEvents,
  mergeExamEvents,
  nextEventsCursor,
  startExam,
  stopExam,
} from '../../lib/examApi'
import type { ExamEvent, ExamSettings } from '../../lib/examApi'
import { createPoller } from '../../lib/poller'
import { Button } from '../ui/Button'
import { Notice } from '../ui/Notice'
import { Select } from '../ui/Select'

/** Le journal se complète toutes les 5 secondes pendant l'épreuve. */
const REFRESH_MS = 5000

interface ExamPanelProps {
  client: ApiClient
  assignment: Assignment
  /** Le devoir a changé : examen lancé, mis à jour ou arrêté. */
  onChanged: (assignment: Assignment) => void
}

function formatTime(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? t("heure inconnue")
    : date.toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

/**
 * Le mode examen, côté prof : choisir les outils rendus, lancer ou
 * arrêter l'épreuve, puis lire la trace de la séance. La trace distingue
 * ce que le serveur a vu de ce que le navigateur de l'élève a signalé.
 */
export function ExamPanel({ client, assignment, onChanged }: ExamPanelProps) {
  useLanguage()
  const running = assignment.examMode === true
  const published = assignment.status === 'published'
  const [settings, setSettings] = useState<ExamSettings>(() => assignment.examSettings ?? { ...CLOSED_EXAM })
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [events, setEvents] = useState<ExamEvent[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [student, setStudent] = useState('all')
  const eventsRef = useRef<ExamEvent[]>([])
  const filterId = useId()

  const refresh = useCallback(
    async (stillWanted: () => boolean) => {
      const result = await listExamEvents(client, assignment.id, nextEventsCursor(eventsRef.current))
      if (!stillWanted()) return
      if (result.ok) {
        eventsRef.current = mergeExamEvents(eventsRef.current, result.value)
        setEvents(eventsRef.current)
        setLoadError(null)
      } else {
        setLoadError(result.error.message)
      }
    },
    [client, assignment.id],
  )

  // Pendant l'épreuve, le journal se complète. Après, une lecture suffit.
  useEffect(() => {
    if (!running) {
      let wanted = true
      void refresh(() => wanted)
      return () => {
        wanted = false
      }
    }
    const poller = createPoller({ run: refresh, delayMs: REFRESH_MS })
    poller.start()
    return () => poller.stop()
  }, [running, refresh])

  const send = async (action: 'start' | 'stop') => {
    if (pending) return
    setPending(true)
    setError(null)
    setStatus(null)
    const result = action === 'start' ? await startExam(client, assignment.id, settings) : await stopExam(client, assignment.id)
    setPending(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setStatus(
      action === 'stop'
        ? t("Examen arrêté. Vos élèves retrouvent tout Meriz sous quelques secondes.")
        : running
          ? t("Outils mis à jour. Vos élèves les reçoivent sous quelques secondes.")
          : t("Examen lancé. Vos élèves ne voient plus que cette épreuve."),
    )
    onChanged(result.value)
  }

  const students = useMemo(() => {
    const byId = new Map<number, string>()
    for (const event of events) {
      // Lancer, modifier, arrêter : les gestes du prof, pas d'un élève.
      if (!event.type.startsWith('exam_')) byId.set(event.user.id, displayName(event.user))
    }
    return [...byId.entries()].sort((a, b) => a[1].localeCompare(b[1], localeTag()))
  }, [events])
  const losses = useMemo(() => focusLossCounts(events), [events])
  const shown = student === 'all' ? events : events.filter((event) => String(event.user.id) === student)
  const lossRows = students.filter(([id]) => (losses.get(id) ?? 0) > 0)

  return (
    <section className="max-w-4xl space-y-5" aria-labelledby={`${filterId}-titre`}>
      <h4 id={`${filterId}-titre`} className="text-lg font-semibold">{t("Mode examen")}</h4>
      <p className="text-sm text-ink-soft">
        {t("Pendant l’examen, vos élèves n’atteignent que cette épreuve dans Meriz. Après leur rendu, leur travail est figé jusqu’à l’arrêt.")}
      </p>

      <Notice tone="warning" announce={false} title={t("Ce que le mode examen ne fait pas")}>
        <p>{t("Une page web ne verrouille pas l’ordinateur. Vos élèves gardent les autres onglets, les autres logiciels et leur téléphone.")}</p>
        <p className="mt-1.5">{t("Les sorties d’onglet sont signalées par le navigateur de l’élève. Elles peuvent manquer ou être imitées : prenez-les comme un indice, jamais comme une preuve.")}</p>
        <p className="mt-1.5">{t("Un élève de la classe absent de la séance est lui aussi restreint dans Meriz tant que l’examen tourne.")}</p>
      </Notice>

      {!published && (
        <Notice tone="info" announce={false}>{t("Publiez le devoir pour pouvoir lancer l’examen.")}</Notice>
      )}

      <fieldset disabled={pending || !published} className="grid gap-3 rounded-card border border-line bg-surface p-4 sm:grid-cols-2">
        <legend className="px-2 text-sm font-medium">{t("Outils laissés aux élèves")}</legend>
        {EXAM_TOOLS.map((tool) => (
          <label key={tool} className="flex min-w-0 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings[tool]}
              onChange={(event) => setSettings({ ...settings, [tool]: event.target.checked })}
            />
            {examToolLabel(tool)}
          </label>
        ))}
        <p className="text-xs text-ink-soft sm:col-span-2">
          {t("Une case cochée ne rend pas un outil que l’interface de l’exercice a retiré.")}
        </p>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" loading={pending} disabled={!published} onClick={() => void send('start')}>
          {running ? t("Mettre à jour") : t("Lancer l’examen")}
        </Button>
        {running && (
          <Button disabled={pending} onClick={() => void send('stop')}>
            {t("Arrêter l’examen")}</Button>
        )}
      </div>
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-ink-soft">{status}</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      <section aria-labelledby={`${filterId}-journal`} className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h5 id={`${filterId}-journal`} className="text-base font-semibold">{t("Journal de la séance")}</h5>
          {students.length > 0 && (
            <label className="flex flex-col gap-1 text-sm">
              {t("Élève")}
              <Select value={student} onValueChange={setStudent}>
                <option value="all">{t("Tous les élèves")}</option>
                {students.map(([id, name]) => <option key={id} value={String(id)}>{name}</option>)}
              </Select>
            </label>
          )}
        </div>

        {loadError && <Notice tone="error" announce={false}>{loadError}</Notice>}

        {lossRows.length > 0 && (
          <div className="rounded-card border border-line bg-surface p-4">
            <p className="text-sm font-medium">{t("Sorties d’onglet signalées par le navigateur")}</p>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {lossRows.map(([id, name]) => (
                <li key={id}>{name} : <span className="font-semibold">{losses.get(id)}</span></li>
              ))}
            </ul>
          </div>
        )}

        {shown.length === 0 ? (
          <p className="text-sm text-ink-soft">{t("Aucun événement pour l’instant.")}</p>
        ) : (
          <div className="overflow-x-auto rounded-card border border-line bg-surface">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t("Journal de la séance, du plus ancien au plus récent")}</caption>
              <thead className="border-b border-line text-xs text-ink-soft">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">{t("Heure")}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("Élève")}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("Événement")}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("Source")}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((event) => (
                  <tr key={event.id} className="border-b border-line last:border-b-0">
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums"><time dateTime={event.occurredAt}>{formatTime(event.occurredAt)}</time></td>
                    <td className="px-3 py-2">{displayName(event.user)}</td>
                    <td className="px-3 py-2">
                      {examEventLabel(event)}
                      {event.route && <span className="ml-1.5 font-mono text-xs text-ink-soft">{event.route}</span>}
                    </td>
                    <td className="px-3 py-2 text-ink-soft">{examSourceLabel(event.source)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  )
}
