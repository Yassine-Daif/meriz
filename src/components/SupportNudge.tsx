import { getLanguage, t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { supportUrl } from '../lib/supportNudge'
import { Button } from './ui/Button'

export function SupportNudge({ onDismiss }: { onDismiss: () => void }) {
  useLanguage()
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-surface-soft px-4 py-2 text-sm text-ink-soft">
      <span>
        {t("Meriz vous est utile ? Il reste gratuit grâce aux dons.")}{' '}
        <SupportLink />
      </span>
      <Button type="button" size="sm" variant="ghost" onClick={onDismiss}>
        {t("Ne plus afficher")}</Button>
    </p>
  )
}

/** Lien vers la page Soutenir du site, ouvert dans un nouvel onglet annoncé. */
export function SupportLink() {
  useLanguage()
  return (
    <a
      href={supportUrl(getLanguage())}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-accent-ink underline underline-offset-2 hover:text-ink"
    >
      {t("Soutenir Meriz")}
      <span className="sr-only">{t(" (nouvel onglet)")}</span>
    </a>
  )
}
