import { t, getLanguage } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useId } from 'react'
import type { Dispatch } from 'react'
import type { Mcd, ModelConventions, PluralLanguage } from '../model/mcd'
import { PLURAL_LANGUAGES } from '../model/mcd'
import type { McdAction } from '../model/mcdReducer'
import { classicConventions, conventionStyle, conventionsOf, flexibleConventions } from '../model/conventions'
import { ToggleSwitch } from './ToggleSwitch'
import { Select } from './ui/Select'

interface ModelConventionsFormProps {
  mcd: Mcd
  dispatch: Dispatch<McdAction>
}

const LANGUAGE_LABELS: Record<PluralLanguage, () => string> = {
  fr: () => t("Français (client → clients)"),
  en: () => t("Anglais (customer → customers)"),
}

/**
 * Conventions du modèle, pour tout le document. Merise classique par
 * défaut ; le style Souple accueille les habitudes venues d'UML et du
 * relationnel (`id` dans chaque table, tables au pluriel). Chaque règle
 * reste réglable à part.
 */
export function ModelConventionsForm({ mcd, dispatch }: ModelConventionsFormProps) {
  useLanguage()
  const headingId = useId()
  const languageId = useId()
  const conventions = conventionsOf(mcd)
  const style = conventionStyle(conventions)
  const set = (next: ModelConventions) => dispatch({ type: 'SET_CONVENTIONS', conventions: next })
  const toggle = (rule: 'sharedAttributeNames' | 'customTableNames', on: boolean) => {
    const next = { ...conventions }
    if (on) next[rule] = true
    else delete next[rule]
    set(next)
  }
  const defaultLanguage: PluralLanguage = getLanguage() === 'en' ? 'en' : 'fr'

  return (
    <section aria-labelledby={headingId} className="mt-4 flex flex-col gap-3 border-t border-line pt-3">
      <div>
        <h2 id={headingId} className="text-sm font-semibold">{t("Conventions du modèle")}</h2>
        <p className="text-xs text-ink-soft">
          {t("Pour tout le document, et pour chaque élève qui ouvre un sujet fait ici.")}
        </p>
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-xs font-medium text-ink-soft">{t("Style")}</legend>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="radio"
            name={`${headingId}-style`}
            checked={style === 'classic'}
            onChange={() => set(classicConventions(conventions))}
            className="mt-1"
          />
          <span>
            <span className="font-medium">{t("Merise classique")}</span>
            <span className="block text-xs text-ink-soft">{t("Un nom de propriété une seule fois dans le modèle, tables au nom des entités.")}</span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="radio"
            name={`${headingId}-style`}
            checked={style === 'flexible'}
            onChange={() => set(flexibleConventions(conventions.pluralTables ?? defaultLanguage, conventions))}
            className="mt-1"
          />
          <span>
            <span className="font-medium">{t("Souple")}</span>
            <span className="block text-xs text-ink-soft">{t("Les habitudes venues d'UML et du relationnel : id dans chaque entité, tables au pluriel ou au nom choisi.")}</span>
          </span>
        </label>
        {style === 'custom' && (
          <p className="text-xs text-ink-soft">{t("Style personnalisé : une partie des règles seulement est active.")}</p>
        )}
      </fieldset>
      <ToggleSwitch
        label={t("Noms d'attributs partagés")}
        description={t("Le même nom, comme id ou createdAt, dans plusieurs entités. Jamais deux fois dans la même.")}
        checked={conventions.sharedAttributeNames === true}
        onChange={(on) => toggle('sharedAttributeNames', on)}
      />
      <ToggleSwitch
        label={t("Nom de table au choix")}
        description={t("Un champ « Nom de la table » dans la fiche de chaque entité et association.")}
        checked={conventions.customTableNames === true}
        onChange={(on) => toggle('customTableNames', on)}
      />
      <ToggleSwitch
        label={t("Tables au pluriel")}
        description={t("Les tables d'entité prennent le pluriel de leur nom. Les associations gardent le leur.")}
        checked={conventions.pluralTables !== undefined}
        onChange={(on) => {
          const next = { ...conventions }
          if (on) next.pluralTables = defaultLanguage
          else delete next.pluralTables
          set(next)
        }}
      />
      {conventions.pluralTables && (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <label htmlFor={languageId} className="text-xs font-medium text-ink-soft">{t("Règle de pluriel")}</label>
          <Select
            id={languageId}
            value={conventions.pluralTables}
            onValueChange={(value) => {
              const language = PLURAL_LANGUAGES.find((candidate) => candidate === value)
              if (language) set({ ...conventions, pluralTables: language })
            }}
            className="min-w-0 rounded-lg border border-line-strong bg-surface px-1.5 py-1 text-xs"
          >
            {PLURAL_LANGUAGES.map((language) => (
              <option key={language} value={language}>{LANGUAGE_LABELS[language]()}</option>
            ))}
          </Select>
        </div>
      )}
    </section>
  )
}
