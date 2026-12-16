import { sourcePropertyId } from '../model/mld'
import { useSqlTypes } from './sqlTypesContext'
import { useToast } from './ui/toastContext'
import { counted } from "../lib/plural"
import { localeTag } from "../i18n/runtime"
import { t } from "../i18n/runtime"
import { useLanguage } from "../lib/useLanguage"
import type { MldTable } from '../model/mld'
import type { MldNotation } from '../model/mcd'
import { copyText } from '../lib/clipboard'
import { relationalLine } from '../model/mld'
import { EmptyGeneration, ErrorsBanner } from './GenerationNotices'
import { Button } from './ui/Button'
import { Notice } from './ui/Notice'
import type { ReactNode } from 'react'

interface MldViewProps {
  tables: MldTable[]
  hasErrors: boolean
  /** Choix de la stratégie d'héritage, présent seulement si le MCD en a besoin. */
  inheritanceControl?: ReactNode
  /** Ce que la stratégie choisie transforme, à lire avec les tables. */
  inheritanceNotices?: string[]
  /** Mode examen : le prof peut retirer la copie. Présente par défaut. */
  canCopy?: boolean
  /** Conventions : étiquettes PK et FK plutôt que souligné et #. */
  notation?: MldNotation
}

/**
 * En-tête daté du MLDR, au format d'AnalyseSI. Le MLD dérive en direct
 * du MCD : la date est celle de l'affichage ou de la copie.
 */
function mldrHeader(date: Date): string {
  return t("# Modèle créé le : {0}", [date.toLocaleString(localeTag(), { dateStyle: 'full', timeStyle: 'medium' })])
}

/**
 * Vue MLD : le schéma relationnel dérivé du MCD (ce qu'AnalyseSI
 * nomme MLDR). Types conceptuels : le passage aux types SQL est
 * affiché au MPD.
 */
export function MldView({ tables, hasErrors, inheritanceControl, inheritanceNotices = [], canCopy = true, notation }: MldViewProps) {
  const pkFk = notation === 'pk-fk'
  useLanguage()
  const { physicalType } = useSqlTypes()
  const setCopyStatus = useToast()

  if (tables.length === 0) {
    return <EmptyGeneration viewName={t("MLD (modèle logique de données)")} />
  }

  const handleCopy = async () => {
    const text = [mldrHeader(new Date()), ...tables.map((table) => relationalLine(table, notation))].join('\n')
    const copied = await copyText(text)
    setCopyStatus({ kind: copied ? 'info' : 'error', text: copied ? t("Notation copiée dans le presse-papiers.") : t("Erreur : copie impossible dans ce navigateur.") })
  }

  return (
    <section aria-label={t("Vue MLD")} className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-2">
        {canCopy && (
          <Button
            size="sm"
            onClick={() => void handleCopy()}
          >
            {t("Copier la notation")}</Button>
        )}
        <p className="text-xs text-ink-soft">
          {counted(tables.length, 'table dérivée du MCD', 'tables dérivées du MCD')}</p>
        {inheritanceControl}
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        {hasErrors && <ErrorsBanner />}
        {inheritanceNotices.length > 0 && (
          <Notice tone="info" announce={false} className="mb-4">
            <ul className="flex flex-col gap-1">
              {inheritanceNotices.map((notice) => <li key={notice}>{notice}</li>)}
            </ul>
          </Notice>
        )}
        <div className="flex flex-wrap items-start gap-4 pb-6">
          {tables.map((table) => (
            <div key={table.id} className="min-w-56 rounded-card border border-line-strong bg-surface shadow-soft">
              <h2 className="rounded-t-lg border-b border-line bg-shell px-3 py-1.5 text-center text-sm font-semibold tracking-tight">
                {table.name}
              </h2>
              <ul className="px-3 py-2 font-mono text-xs leading-6">
                {table.columns.map((column) => (
                  <li key={column.id} className="flex items-baseline gap-2">
                    <span
                      className={
                        column.isPrimaryKey
                          ? 'font-medium underline decoration-accent-ink underline-offset-2'
                          : ''
                      }
                    >
                      {column.name}
                    </span>
                    <span className="text-ink-soft">{physicalType(sourcePropertyId(column, tables), column.type, column.size)}</span>
                    {column.nullable && <span className="text-ink-soft">{t("NULL")}</span>}
                    {column.isPrimaryKey && (
                      <span className="rounded-sm border border-line bg-accent-soft px-1 text-nano font-medium text-accent-ink">
                        {t("PK")}</span>
                    )}
                    {column.references && (
                      <span className="text-ink-soft">{pkFk ? t("FK") + ' ' : ''}→ {column.references.tableName}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Le MLDR textuel d'AnalyseSI : en-tête daté en commentaire,
            puis la notation relationnelle, FK préfixées #. */}
        <div className="w-full rounded-card border border-line bg-surface p-4 shadow-soft">
          <h2 className="text-sm font-semibold tracking-tight">{t("Notation relationnelle (MLDR)")}</h2>
          <div className="mt-2 font-mono text-code leading-7">
            <p className="text-ink-soft">{mldrHeader(new Date())}</p>
            <ul>
              {tables.map((table) => (
                <li key={table.id}>
                  {table.name} (
                  {table.columns.map((column, index) => (
                    <span key={column.id}>
                      {index > 0 && ', '}
                      {pkFk ? (
                        // Notation PK / FK : les rôles écrits en toutes lettres.
                        <span className={column.isPrimaryKey ? 'font-semibold' : column.references ? 'text-accent-ink' : ''}>
                          {column.name}
                          {column.isPrimaryKey && ' PK'}
                          {column.references && ` FK → ${column.references.tableName}`}
                        </span>
                      ) : (
                        <span
                          className={
                            column.isPrimaryKey
                              ? 'font-semibold underline decoration-accent-ink underline-offset-2'
                              : column.references
                                ? 'text-accent-ink'
                                : ''
                          }
                        >
                          {column.references && '#'}
                          {column.name}
                        </span>
                      )}
                    </span>
                  ))}
                  )
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
