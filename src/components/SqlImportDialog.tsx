import { useEffect, useId, useRef, useState } from 'react'
import { t } from '../i18n/runtime'
import { counted } from '../lib/plural'
import { useLanguage } from '../lib/useLanguage'
import type { McdEditorState } from '../model/mcdReducer'
import type { MpdSettings } from '../model/mpd'
import { parseSqlSchema } from '../model/sqlImport'
import { sqlToMcd } from '../model/sqlToMcd'
import type { SqlImportResult } from '../model/sqlToMcd'
import { ImportFileButton } from './ImportFileButton'
import { Button } from './ui/Button'
import { buttonClass } from './ui/buttonClass'
import { dialogClass } from './ui/dialogClass'

/** Crée le document reconstruit et l'ouvre : message d'erreur, ou null. */
export type ImportSql = (name: string, state: McdEditorState, mpdSettings: MpdSettings) => Promise<string | null>

interface SqlImportDialogProps {
  open: boolean
  onClose: () => void
  onCreate: ImportSql
}

/**
 * Rétro-ingénierie : un script SQL de création de base devient une
 * proposition de MCD. Deux étapes : le script, puis le rapport qui dit
 * ce qui a été reconstruit et ce qui reste à vérifier.
 */
export function SqlImportDialog({ open, onClose, onCreate }: SqlImportDialogProps) {
  useLanguage()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const reportRef = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  const helpId = useId()
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [result, setResult] = useState<SqlImportResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  useEffect(() => {
    if (result) reportRef.current?.focus()
  }, [result])

  const close = () => {
    setText('')
    setFileName(null)
    setResult(null)
    setError(null)
    onClose()
  }

  const analyse = (sql: string) => {
    const proposal = sqlToMcd(parseSqlSchema(sql))
    if (proposal.state.mcd.entities.length === 0 && proposal.state.mcd.associations.length === 0) {
      setError(t("Aucune table trouvée. Le script doit contenir au moins une instruction CREATE TABLE."))
      return
    }
    setError(null)
    setResult(proposal)
  }

  const readFile = async (file: File) => {
    try {
      const content = await file.text()
      setText(content)
      setFileName(file.name)
      analyse(content)
    } catch {
      setError(t("Le fichier « {0} » est illisible.", [file.name]))
    }
  }

  const create = async () => {
    if (!result) return
    setPending(true)
    const name = fileName?.replace(/\.(sql|txt)$/i, '') || t("Import SQL")
    const failure = await onCreate(name, result.state, result.mpdSettings)
    setPending(false)
    if (failure) setError(t("Erreur : {0}", [failure]))
    else close()
  }

  const counts = result?.report.reconstructed

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      className={dialogClass('md')}
    >
      <div className="p-6">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight">
          {t("Importer un script SQL")}
        </h2>
        {!result || !counts ? (
          <>
            <p id={helpId} className="mt-2 text-sm leading-6 text-ink-soft">
              {t("Collez un script de création de base, MySQL ou PostgreSQL, ou choisissez un fichier .sql. Meriz en propose un MCD de départ.")}
            </p>
            <label className="mt-3 block text-sm font-medium" htmlFor={`${titleId}-sql`}>
              {t("Script SQL")}
            </label>
            <textarea
              id={`${titleId}-sql`}
              rows={10}
              value={text}
              spellCheck={false}
              aria-describedby={helpId}
              onChange={(event) => {
                setText(event.target.value)
                setFileName(null)
              }}
              className="mt-1 w-full resize-y rounded-control border border-line-strong bg-shell p-2 font-mono text-xs"
            />
            <p role="status" className="mt-2 min-h-5 text-sm text-danger">
              {error}
            </p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <ImportFileButton
                className={buttonClass({ variant: 'secondary' })}
                accept=".sql,text/plain,application/sql"
                onFile={(file) => void readFile(file)}
              >
                {t("Choisir un fichier .sql")}
              </ImportFileButton>
              <button type="button" onClick={close} className={buttonClass({ variant: 'secondary' })}>
                {t("Annuler")}
              </button>
              <button
                type="button"
                disabled={text.trim() === ''}
                onClick={() => analyse(text)}
                className={buttonClass({ variant: 'primary' })}
              >
                {t("Analyser")}
              </button>
            </div>
          </>
        ) : (
          <>
            <h3 ref={reportRef} tabIndex={-1} className="mt-3 text-base font-semibold outline-none">
              {t("Proposition de MCD, à vérifier")}
            </h3>
            <p className="mt-1 text-sm leading-6 text-ink-soft">
              {[
                counted(counts.entities, 'entité', 'entités'),
                counted(counts.associations, 'association', 'associations'),
                counts.specializations > 0 && counted(counts.specializations, 'spécialisation', 'spécialisations'),
                counts.relatives > 0 && counted(counts.relatives, 'identification relative', 'identifications relatives'),
              ].filter(Boolean).join(', ')}
            </p>
            <p className="mt-3 text-sm leading-6">
              {t("Meriz devine la structure, pas le sens. Les cardinalités minimales, les noms d'associations et les contraintes d'héritage restent à confirmer.")}
            </p>
            {result.report.toCheck.length > 0 && (
              <>
                <h4 className="mt-4 text-sm font-semibold">{t("À vérifier")}</h4>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-6 text-ink-soft">
                  {result.report.toCheck.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </>
            )}
            <p role="status" className="mt-2 min-h-5 text-sm text-danger">
              {error}
            </p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setResult(null)
                  setError(null)
                }}
                className={buttonClass({ variant: 'secondary' })}
              >
                {t("Retour")}
              </button>
              <Button variant="primary" loading={pending} loadingLabel={t("Création…")} onClick={() => void create()}>
                {t("Créer le MCD")}
              </Button>
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}
