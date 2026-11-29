import { t } from '../../i18n/runtime'
import { useLanguage } from '../../lib/useLanguage'

/** Attente d'un écran chargé à la demande. En page entière ou dans une page. */
export function PageLoading({ fullPage = false }: { fullPage?: boolean }) {
  useLanguage()
  const status = <p role="status" className="text-sm text-ink-soft">{t('Chargement…')}</p>
  if (!fullPage) return <div className="p-6">{status}</div>
  return <main className="flex min-h-dvh items-center justify-center bg-shell p-6 text-ink">{status}</main>
}
