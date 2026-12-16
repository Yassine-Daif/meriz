import { Select } from './Select'
import { useId } from 'react'
import { useLanguage } from '../../lib/useLanguage'
import { setLanguage, t } from '../../i18n/runtime'
import { useToast } from './toastContext'
export function LanguageControl() {
  const language = useLanguage()
  const id = useId()
  const toast = useToast()
  const choose = (value: string) => {
    setLanguage(value === 'en' ? 'en' : 'fr').catch(() => toast({ kind: 'error', text: t('L’anglais n’a pas pu être chargé. Vérifiez la connexion, puis réessayez.') }))
  }
  return <div className="space-y-2"><label htmlFor={id} className="block text-sm font-medium">{t('Langue')}</label>
    <Select id={id} value={language} onValueChange={choose} className="min-h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink">
      <option value="fr" lang="fr">Français</option><option value="en" lang="en">English</option>
    </Select>
  </div>
}
