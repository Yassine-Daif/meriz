import { physicalSchemaIssues } from '../model/physicalSchema'
import { Notice } from './ui/Notice'
import { useToast } from './ui/toastContext'
import { SupportNudge } from './SupportNudge'
import { useSupportNudge } from './useSupportNudge'
import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import { useId, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { MpdTable, SqlDialect } from '../model/mpd'
import { copyText } from '../lib/clipboard'
import { mpdToSql, SQL_DIALECTS } from '../model/mpd'
import { saveFileAs } from '../lib/download'
import { buildSqliteFile } from '../lib/sqliteFile'
import { useSqlTypes } from './sqlTypesContext'
import type { SqlStyle } from '../model/mpd'
import { EmptyGeneration, ErrorsBanner } from './GenerationNotices'
import { Button } from './ui/Button'

interface SqlViewProps {
  tables: MpdTable[]
  dialect: SqlDialect
  hasErrors: boolean
  /** Mode examen : le prof peut retirer la copie et l'export. Présents par défaut. */
  canCopy?: boolean
  canExport?: boolean
  /** Invitation à soutenir Meriz après un export réussi. Faux en examen et pendant un devoir. */
  supportNudge?: boolean
}

// Coloration légère : les mots-clés connus en accent, rien d'autre.
const SQL_KEYWORDS =
  /(DROP TABLE IF EXISTS|CREATE TABLE|ALTER TABLE|ADD CONSTRAINT|FOREIGN KEY|PRIMARY KEY|REFERENCES|NOT NULL|AUTO_INCREMENT|AUTOINCREMENT|SERIAL|PRAGMA|CONSTRAINT|ON DELETE|ON UPDATE)/gi

function highlightSql(sql: string): ReactNode[] {
  return sql.split(SQL_KEYWORDS).map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} className="font-semibold text-accent-ink">
        {part}
      </span>
    ) : (
      <span key={index}>{part}</span>
    ),
  )
}

/**
 * Vue SQL : le script dérivé du MPD (donc du MCD + mappage + dialecte),
 * en lecture seule. On modifie le modèle, jamais le texte.
 */
export function SqlView({ tables, dialect, hasErrors, canCopy = true, canExport = true, supportNudge = false }: SqlViewProps) {
  useLanguage()
  const [includeDrops, setIncludeDrops] = useState(false)
  const setCopyStatus = useToast()
  const nudge = useSupportNudge(supportNudge)
  const dropsId = useId()
  const [building, setBuilding] = useState(false)
  const { settings, dispatch, readOnly } = useSqlTypes()
  const style = settings.sqlStyle
  const setStyle = (key: keyof SqlStyle, on: boolean, value: SqlStyle[keyof SqlStyle]) =>
    dispatch({ type: 'SET_SQL_STYLE', style: { ...style, [key]: on ? value : undefined } })

  const typeIssues = physicalSchemaIssues(tables, dialect)
  const sql = useMemo(
    () => mpdToSql(tables, dialect, { includeDrops, style }),
    [tables, dialect, includeDrops, style],
  )

  if (tables.length === 0) {
    return <EmptyGeneration viewName="SQL" />
  }

  const dialectLabel = SQL_DIALECTS.find((d) => d.id === dialect)?.label ?? dialect

  const handleCopy = async () => {
    const copied = await copyText(sql)
    setCopyStatus({ kind: copied ? 'info' : 'error', text: copied ? t("Script copié dans le presse-papiers.") : t("Erreur : copie impossible dans ce navigateur.") })
    if (copied) nudge.afterSuccess()
  }

  const handleExport = async () => {
    const result = await saveFileAs('schema.sql', new Blob([sql], { type: 'application/sql' }), t("Script SQL"), {
      'application/sql': ['.sql'],
    })
    if (result === 'cancelled') {
      setCopyStatus(t("Export annulé."))
    } else {
      setCopyStatus(t("Fichier .sql exporté."))
      nudge.afterSuccess()
    }
  }

  // Une vraie base SQLite, construite dans le navigateur à partir du script.
  const handleSqliteFile = async () => {
    setBuilding(true)
    const built = await buildSqliteFile(mpdToSql(tables, 'sqlite', { includeDrops: false, style }))
    setBuilding(false)
    if (!built.ok) {
      setCopyStatus({
        kind: 'error',
        text: built.reason === 'load'
          ? t("SQLite n'a pas pu se charger. Vérifiez la connexion, puis réessayez.")
          : t("SQLite refuse le script : {0}", [built.message]),
      })
      return
    }
    const bytes = new Uint8Array(built.bytes)
    const result = await saveFileAs('schema.sqlite', new Blob([bytes], { type: 'application/vnd.sqlite3' }), t("Base SQLite"), {
      'application/vnd.sqlite3': ['.sqlite'],
    })
    if (result === 'cancelled') {
      setCopyStatus(t("Export annulé."))
    } else {
      setCopyStatus(t("Base .sqlite exportée. Ouvrez-la avec DB Browser for SQLite ou la commande sqlite3."))
      nudge.afterSuccess()
    }
  }

  return (
    <section aria-label={t("Vue SQL")} className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-2">
        {canCopy && (
          <Button
            size="sm"
            disabled={hasErrors || typeIssues.length > 0}
            onClick={() => void handleCopy()}
          >
            {t("Copier")}</Button>
        )}
        {canExport && (
          <Button
            size="sm"
            disabled={typeIssues.length > 0}
            onClick={() => void handleExport()}
          >
            {t("Exporter en .sql")}</Button>
        )}
        {canExport && dialect === 'sqlite' && (
          <Button
            size="sm"
            loading={building}
            loadingLabel={t("Construction de la base…")}
            disabled={hasErrors || typeIssues.length > 0}
            onClick={() => void handleSqliteFile()}
          >
            {t("Télécharger la base .sqlite")}</Button>
        )}
        <label htmlFor={dropsId} className="flex items-center gap-1.5 text-xs text-ink-soft">
          <input
            id={dropsId}
            type="checkbox"
            checked={includeDrops}
            onChange={(event) => setIncludeDrops(event.target.checked)}
          />
          {t("DROP TABLE IF EXISTS")}</label>
        <details className="relative text-xs text-ink-soft">
          <summary className="cursor-pointer rounded-control px-1 py-0.5 font-medium">{t("Options du script")}</summary>
          <fieldset disabled={readOnly} className="absolute left-0 z-20 mt-1 flex w-72 flex-col gap-2 rounded-card border border-line bg-surface p-3 shadow-lift">
            <legend className="sr-only">{t("Options du script")}</legend>
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-0.5" checked={style?.quoting === 'needed'} onChange={(event) => setStyle('quoting', event.target.checked, 'needed')} />
              <span>{t("Guillemets seulement si un nom en a besoin (mot réservé)")}</span>
            </label>
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-0.5" checked={style?.keywords === 'lower'} onChange={(event) => setStyle('keywords', event.target.checked, 'lower')} />
              <span>{t("Mots-clés en minuscules (create table)")}</span>
            </label>
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-0.5" checked={style?.constraintNames === 'laravel'} onChange={(event) => setStyle('constraintNames', event.target.checked, 'laravel')} />
              <span>{t("Contraintes nommées table_colonne_foreign (habitude Laravel)")}</span>
            </label>
            <p>{t("Les actions ON DELETE et ON UPDATE se règlent par clé, dans la vue MPD.")}</p>
          </fieldset>
        </details>
        <p className="text-xs text-ink-soft">
          {t("Dialecte : ")}<span className="font-mono">{dialectLabel}</span> {t(" (choisi dans la vue MPD)")}</p>
      </div>
      {nudge.visible && <SupportNudge onDismiss={nudge.dismiss} />}
      <div className="min-h-0 flex-1 overflow-auto p-4">
        {hasErrors && <ErrorsBanner />}
        {typeIssues.length > 0 && <Notice tone="error"><ul>{typeIssues.map(issue => <li key={issue}>{issue}</li>)}</ul></Notice>}
        <pre
          tabIndex={0}
          role="region"
          aria-label={t("Script SQL")}
          className="w-full overflow-x-auto rounded-card border border-line bg-surface p-4 font-mono text-micro leading-6 shadow-soft"
        >
          <code>{highlightSql(sql)}</code>
        </pre>
      </div>
    </section>
  )
}
