import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import type { ConventionLogEntry } from '../model/conventionsLog'

interface ConventionsNoticeProps {
  /** Changements faits par d'autres, pas encore vus. */
  entries: readonly ConventionLogEntry[]
  onOpen: () => void
}

/**
 * Petite pastille : quelqu'un a changé les conventions du fichier. Un
 * clic ouvre le détail et l'historique. Elle reste discrète, mais sa
 * couleur et son texte la rendent visible.
 */
export function ConventionsNotice({ entries, onOpen }: ConventionsNoticeProps) {
  useLanguage()
  const authors = [...new Set(entries.map((entry) => entry.by.name ?? t("Quelqu’un")))]
  const changes = entries.reduce((total, entry) => total + entry.changes.length, 0)
  return (
    // La zone reste en place, vide, pour que l'arrivée d'un changement soit annoncée.
    <div role="status" className={entries.length > 0 ? 'flex justify-end border-b border-line px-3 py-1' : 'sr-only'}>
      {entries.length > 0 && (
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex min-h-8 items-center gap-2 rounded-full border border-accent bg-accent-soft px-3 text-xs font-medium text-accent-ink hover:bg-surface"
        >
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-accent" />
          {authors.length === 1
            ? t("{0} a modifié les conventions ({1})", [authors[0]!, String(changes)])
            : t("Conventions modifiées par {0} personnes ({1})", [String(authors.length), String(changes)])}
          <span className="underline underline-offset-2">{t("Voir")}</span>
        </button>
      )}
    </div>
  )
}
