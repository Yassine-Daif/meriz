import { useEffect, useId, useRef, useState } from 'react'
import { t } from '../i18n/runtime'
import { counted } from '../lib/plural'
import { useLanguage } from '../lib/useLanguage'
import type { McdEditorState } from '../model/mcdReducer'
import { readLoopingFile } from '../model/looping'
import { mocodoToMcd } from '../model/mocodo'
import type { MpdSettings } from '../model/mpd'
import type { ModelProposal } from '../model/proposal'
import { parseSqlSchema } from '../model/sqlImport'
import { sqlToMcd } from '../model/sqlToMcd'
import { ImportFileButton } from './ImportFileButton'
import { Button } from './ui/Button'
import { buttonClass } from './ui/buttonClass'
import { dialogClass } from './ui/dialogClass'
import { Segmented } from './ui/Segmented'

/** Crée le document reconstruit et l'ouvre : message d'erreur, ou null. */
export type ImportModel = (name: string, state: McdEditorState, mpdSettings: MpdSettings) => Promise<string | null>

type Source = 'sql' | 'looping' | 'mocodo'

interface ModelImportDialogProps {
  open: boolean
  onClose: () => void
  onCreate: ImportModel
}

const isEmpty = (proposal: ModelProposal) =>
  proposal.state.mcd.entities.length === 0 && proposal.state.mcd.associations.length === 0

/**
 * Import depuis un autre outil : un script SQL, un fichier Looping ou un
 * texte Mocodo devient une proposition de MCD. Deux étapes : la source,
 * puis le rapport qui dit ce qui a été reconstruit et ce qui reste à
 * vérifier.
 */
export function ModelImportDialog({ open, onClose, onCreate }: ModelImportDialogProps) {
  useLanguage()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const reportRef = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  const helpId = useId()
  const [source, setSource] = useState<Source>('sql')
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [result, setResult] = useState<ModelProposal | null>(null)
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

  const reset = () => {
    setText('')
    setFileName(null)
    setResult(null)
    setError(null)
  }

  const close = () => {
    reset()
    onClose()
  }

  const accept = (proposal: ModelProposal, empty: string) => {
    if (isEmpty(proposal)) {
      setError(empty)
      return
    }
    setError(null)
    setResult(proposal)
  }

  const analyse = (content: string) => {
    if (source === 'sql') accept(sqlToMcd(parseSqlSchema(content)), t("Aucune table trouvée. Le script doit contenir au moins une instruction CREATE TABLE."))
    else accept(mocodoToMcd(content), t("Aucune entité trouvée. Une entité s'écrit « NOM: attribut, attribut », une par ligne."))
  }

  const readFile = async (file: File) => {
    try {
      setFileName(file.name)
      if (source === 'looping') {
        const read = readLoopingFile(new Uint8Array(await file.arrayBuffer()))
        if ('ok' in read) setError(read.error)
        else accept(read, t("Ce fichier Looping ne contient aucune entité."))
        return
      }
      const content = await file.text()
      setText(content)
      analyse(content)
    } catch {
      setError(t("Le fichier « {0} » est illisible.", [file.name]))
    }
  }

  const create = async () => {
    if (!result) return
    setPending(true)
    const fallback = source === 'sql' ? t("Import SQL") : source === 'mocodo' ? t("Import Mocodo") : t("Import Looping")
    const name = fileName?.replace(/\.(sql|txt|mcd|loo)$/i, '') || fallback
    const failure = await onCreate(name, result.state, result.mpdSettings)
    setPending(false)
    if (failure) setError(t("Erreur : {0}", [failure]))
    else close()
  }

  const counts = result?.report.reconstructed
  const help = {
    sql: t("Collez un script de création de base, MySQL ou PostgreSQL, ou choisissez un fichier .sql. Meriz en propose un MCD de départ."),
    looping: t("Choisissez un fichier .loo enregistré avec Looping 4. Meriz en propose un MCD de départ, aux mêmes positions."),
    mocodo: t("Collez le texte d'un MCD écrit pour Mocodo, ou choisissez un fichier .mcd. Meriz en propose un MCD de départ."),
  }[source]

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
          {t("Importer depuis un autre outil")}
        </h2>
        {!result || !counts ? (
          <>
            <div className="mt-3">
              <Segmented<Source>
                legend={t("Source")}
                value={source}
                onChange={(value) => {
                  setSource(value)
                  reset()
                }}
                options={[
                  { value: 'sql', label: t("Script SQL") },
                  { value: 'looping', label: 'Looping' },
                  { value: 'mocodo', label: 'Mocodo' },
                ]}
              />
            </div>
            <p id={helpId} className="mt-3 text-sm leading-6 text-ink-soft">
              {help}
            </p>
            {source !== 'looping' && (
              <>
                <label className="mt-3 block text-sm font-medium" htmlFor={`${titleId}-text`}>
                  {source === 'sql' ? t("Script SQL") : t("Texte Mocodo")}
                </label>
                <textarea
                  id={`${titleId}-text`}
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
              </>
            )}
            <p role="status" className="mt-2 min-h-5 text-sm text-danger">
              {error}
            </p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <ImportFileButton
                className={buttonClass({ variant: source === 'looping' ? 'primary' : 'secondary' })}
                accept={{ sql: '.sql,text/plain,application/sql', looping: '.loo', mocodo: '.mcd,.txt,text/plain' }[source]}
                onFile={(file) => void readFile(file)}
              >
                {{ sql: t("Choisir un fichier .sql"), looping: t("Choisir un fichier .loo"), mocodo: t("Choisir un fichier .mcd") }[source]}
              </ImportFileButton>
              <button type="button" onClick={close} className={buttonClass({ variant: 'secondary' })}>
                {t("Annuler")}
              </button>
              {source !== 'looping' && (
                <button
                  type="button"
                  disabled={text.trim() === ''}
                  onClick={() => analyse(text)}
                  className={buttonClass({ variant: 'primary' })}
                >
                  {t("Analyser")}
                </button>
              )}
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
              {source === 'sql'
                ? t("Meriz devine la structure, pas le sens. Les cardinalités minimales, les noms d'associations et les contraintes d'héritage restent à confirmer.")
                : t("La traduction suit les règles de {0}. Relisez les types, les noms et les points signalés avant de travailler sur ce MCD.", [source === 'looping' ? 'Looping' : 'Mocodo'])}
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
