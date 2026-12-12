import { t } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { statusPageUrl } from '../lib/statusPage'

/**
 * Lien vers la page de statut publique, ouvert dans un nouvel onglet
 * annoncé. Rien sans adresse configurée (VITE_STATUS_URL).
 */
export function StatusPageLink({ label, className = '' }: { label: string; className?: string }) {
  useLanguage()
  const status = statusPageUrl()
  if (status === null) return null
  return (
    <a
      href={status}
      target="_blank"
      rel="noopener noreferrer"
      className={`font-medium text-accent-ink underline underline-offset-2 hover:text-ink ${className}`}
    >
      {label}
      <span className="sr-only">{t(" (nouvel onglet)")}</span>
    </a>
  )
}
