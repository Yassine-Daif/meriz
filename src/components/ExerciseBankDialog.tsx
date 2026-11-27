import { useEffect, useId, useRef, useState } from 'react'
import { t } from '../i18n/runtime'
import { EXERCISE_LEVELS, exercises, levelLabel } from '../lib/exerciseBank'
import type { Exercise } from '../lib/exerciseBank'
import { useLanguage } from '../lib/useLanguage'
import { Badge } from './ui/Badge'
import { Button } from './ui/Button'
import { buttonClass } from './ui/buttonClass'
import { dialogClass } from './ui/dialogClass'

/** Crée le document d'un exercice et l'ouvre : message d'erreur, ou null. */
export type OpenExercise = (exercise: Exercise, mode: 'start' | 'solution') => Promise<string | null>

interface ExerciseBankDialogProps {
  open: boolean
  onClose: () => void
  onOpen: OpenExercise
}

/**
 * Banque d'exercices : on choisit un cas, on lit son énoncé, puis on
 * commence avec le dictionnaire déjà rempli, ou l'on ouvre le corrigé.
 */
export function ExerciseBankDialog({ open, onClose, onOpen }: ExerciseBankDialogProps) {
  useLanguage()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const statementId = useId()
  const all = exercises()
  const [selectedId, setSelectedId] = useState(all[0]!.id)
  const [pending, setPending] = useState<'start' | 'solution' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const selected = all.find((exercise) => exercise.id === selectedId) ?? all[0]!

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  const close = () => {
    setError(null)
    onClose()
  }

  const load = async (mode: 'start' | 'solution') => {
    if (pending) return
    setPending(mode)
    const failure = await onOpen(selected, mode)
    setPending(null)
    if (failure) setError(failure)
    else close()
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      className={dialogClass('lg')}
    >
      <div className="p-6">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight">
          {t("Banque d'exercices")}
        </h2>
        <p className="mt-1 text-sm leading-6 text-ink-soft">
          {t("Choisissez un cas et lisez son énoncé. Commencez avec le dictionnaire des données déjà rempli, ou ouvrez le corrigé pour comparer.")}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-[15rem_1fr]">
          <div className="flex flex-col gap-4">
            {EXERCISE_LEVELS.map((level) => (
              <fieldset key={level}>
                <legend className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{levelLabel(level)}</legend>
                <div className="mt-1 flex flex-col gap-0.5">
                  {all.filter((exercise) => exercise.level === level).map((exercise) => (
                    <label
                      key={exercise.id}
                      className={`flex cursor-pointer items-baseline gap-2 rounded-control px-2 py-1.5 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-focus ${
                        exercise.id === selected.id ? 'bg-accent-soft font-medium text-ink' : 'text-ink hover:bg-surface-soft'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`${titleId}-exercice`}
                        value={exercise.id}
                        checked={exercise.id === selected.id}
                        onChange={() => {
                          setSelectedId(exercise.id)
                          setError(null)
                        }}
                        aria-describedby={exercise.id === selected.id ? statementId : undefined}
                        className="sr-only"
                      />
                      <span aria-hidden="true" className="w-5 shrink-0 text-right font-mono text-xs text-ink-soft">
                        {Number(exercise.id.slice(0, 2))}
                      </span>
                      {exercise.title}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>

          <article id={statementId} aria-labelledby={`${statementId}-titre`} className="self-start rounded-card border border-line bg-shell p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id={`${statementId}-titre`} className="text-base font-semibold tracking-tight">{selected.title}</h3>
              <span className="text-xs text-ink-soft">{t("Niveau : {0}", [levelLabel(selected.level)])}</span>
            </div>
            <p className="mt-2 text-sm leading-6">{selected.context}</p>
            <h4 className="mt-3 text-sm font-semibold">{t("Règles de gestion")}</h4>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-6">
              {selected.rules.map((rule) => <li key={rule}>{rule}</li>)}
            </ul>
            <p className="sr-only">{t("Notions : {0}", [selected.notions.join(', ')])}</p>
            <ul aria-hidden="true" className="mt-3 flex flex-wrap gap-1.5">
              {selected.notions.map((notion) => <li key={notion}><Badge>{notion}</Badge></li>)}
            </ul>
          </article>
        </div>

        <p role="status" className="mt-3 min-h-5 text-sm text-danger">
          {error}
        </p>
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={close} className={buttonClass({ variant: 'ghost' })}>
            {t("Annuler")}
          </button>
          <Button variant="secondary" loading={pending === 'solution'} loadingLabel={t("Ouverture…")} disabled={pending !== null} onClick={() => void load('solution')}>
            {t("Ouvrir le corrigé")}
          </Button>
          <Button variant="primary" loading={pending === 'start'} loadingLabel={t("Ouverture…")} disabled={pending !== null} onClick={() => void load('start')}>
            {t("Commencer l'exercice")}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
