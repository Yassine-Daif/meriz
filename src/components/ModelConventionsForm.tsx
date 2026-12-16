import { t, getLanguage } from '../i18n/runtime'
import { useLanguage } from '../lib/useLanguage'
import { useContext, useId } from 'react'
import type { Dispatch } from 'react'
import type { Mcd, ModelConventions, PluralLanguage } from '../model/mcd'
import { COLUMN_CASES, FOREIGN_KEY_FORMATS, JUNCTION_NAMES, MLD_NOTATIONS, PLURAL_LANGUAGES, TABLE_CASES } from '../model/mcd'
import type { McdAction } from '../model/mcdReducer'
import { classicConventions, conventionStyle, conventionsOf, flexibleConventions } from '../model/conventions'
import { ToggleSwitch } from './ToggleSwitch'
import { Select } from './ui/Select'
import { ConventionGroup } from './ConventionGroup'
import { ForeignKeyPreview } from './ForeignKeyPreview'
import { NAMING_OFF, NamingChoice } from './NamingChoice'
import { COLUMN_CASE_OPTIONS, FOREIGN_KEY_OPTIONS, JUNCTION_OPTIONS, MLD_NOTATION_OPTIONS, OFF_LABELS, TABLE_CASE_OPTIONS } from './conventionLabels'
import type { NamingOption } from './conventionLabels'
import { ConventionsControlContext } from './conventionsControl'
import { Button } from './ui/Button'

interface ModelConventionsFormProps {
  mcd: Mcd
  dispatch: Dispatch<McdAction>
}

/** Les choix d'une liste, précédés de la valeur qui éteint le réglage. */
const withOff = (off: () => string, options: readonly NamingOption[]) =>
  [{ value: NAMING_OFF, label: off() }, ...options.map((option) => ({ value: option.value, label: option.label() }))]

const LANGUAGE_LABELS: Record<PluralLanguage, () => string> = {
  fr: () => t("Français (client → clients)"),
  en: () => t("Anglais (customer → customers)"),
}

/**
 * Conventions du modèle, pour tout le document. Merise classique par
 * défaut ; le style Souple accueille les habitudes venues d'UML et du
 * relationnel (`id` dans chaque table, tables au pluriel, place_id).
 * Chaque règle reste réglable à part, rangée dans un groupe repliable.
 */
export function ModelConventionsForm({ mcd, dispatch }: ModelConventionsFormProps) {
  useLanguage()
  const headingId = useId()
  const languageId = useId()
  const prefixId = useId()
  const prefixHintId = useId()
  const control = useContext(ConventionsControlContext)
  const conventions = conventionsOf(mcd)
  const style = conventionStyle(conventions)
  const set = (next: ModelConventions) => dispatch({ type: 'SET_CONVENTIONS', conventions: next })
  const toggle = (rule: 'sharedAttributeNames' | 'customTableNames', on: boolean) => {
    const next = { ...conventions }
    if (on) next[rule] = true
    else delete next[rule]
    set(next)
  }
  /** Un réglage à liste : une valeur connue, ou rien pour l'éteindre. */
  const choose = <K extends 'tableCase' | 'junctionNames' | 'foreignKeyFormat' | 'columnCase' | 'mldNotation'>(rule: K, value: ModelConventions[K] | undefined) => {
    const next = { ...conventions }
    if (value === undefined) delete next[rule]
    else next[rule] = value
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
        {control.shared && <p className="text-xs text-ink-soft">{t("Partagées avec tous ceux qui travaillent sur ce fichier.")}</p>}
        {!control.canEdit && <p className="text-xs font-medium text-ink">{t("Seul le propriétaire du fichier change les conventions.")}</p>}
        {control.onOpenHistory && control.historyCount > 0 && (
          <Button size="sm" variant="ghost" className="mt-1" onClick={control.onOpenHistory}>
            {t("Historique ({0})", [String(control.historyCount)])}</Button>
        )}
      </div>
      <fieldset disabled={!control.canEdit} className="flex min-w-0 flex-col gap-3 border-0 p-0">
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
            <span className="block text-xs text-ink-soft">{t("Les habitudes venues d'UML et du relationnel : id dans chaque entité, tables au pluriel ou au nom choisi, clés comme place_id.")}</span>
          </span>
        </label>
        {style === 'custom' && (
          <p className="text-xs text-ink-soft">{t("Style personnalisé : une partie des règles seulement est active.")}</p>
        )}
      </fieldset>
      <ConventionGroup title={t("Dictionnaire")} active={conventions.sharedAttributeNames === true}>
        <ToggleSwitch
          label={t("Noms d'attributs partagés")}
          description={t("Le même nom, comme id ou createdAt, dans plusieurs entités. Jamais deux fois dans la même.")}
          checked={conventions.sharedAttributeNames === true}
          onChange={(on) => toggle('sharedAttributeNames', on)}
        />
      </ConventionGroup>
      <ConventionGroup
        title={t("Tables")}
        active={Boolean(conventions.customTableNames || conventions.pluralTables || conventions.tableCase || conventions.tablePrefix || conventions.junctionNames)}
      >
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
        <NamingChoice
          label={t("Écriture des noms de table")}
          value={conventions.tableCase ?? NAMING_OFF}
          options={withOff(OFF_LABELS.tableCase, TABLE_CASE_OPTIONS)}
          onChange={(value) => choose('tableCase', TABLE_CASES.find((candidate) => candidate === value))}
          hint={t("Un nom de table choisi à la main reste tel quel.")}
        />
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor={prefixId} className="text-sm font-medium text-ink">{t("Préfixe des tables")}</label>
          <input
            id={prefixId}
            type="text"
            maxLength={20}
            value={conventions.tablePrefix ?? ''}
            placeholder="tbl_"
            aria-describedby={prefixHintId}
            onChange={(event) => {
              const next: ModelConventions = { ...conventions, tablePrefix: event.target.value }
              if (event.target.value === '') delete next.tablePrefix
              set(next)
            }}
            className="w-full rounded-lg border border-line-strong px-2 py-1 text-sm"
          />
          <p id={prefixHintId} className="text-xs text-ink-soft">{t("Facultatif. Placé devant chaque table, sauf un nom choisi à la main.")}</p>
        </div>
        <NamingChoice
          label={t("Tables de jonction")}
          value={conventions.junctionNames ?? NAMING_OFF}
          options={withOff(OFF_LABELS.junctionNames, JUNCTION_OPTIONS)}
          onChange={(value) => choose('junctionNames', JUNCTION_NAMES.find((candidate) => candidate === value))}
          hint={t("La table d'une association (n,n) ou à trois pattes et plus. L'ordre alphabétique est l'habitude de Laravel.")}
        />
      </ConventionGroup>
      <ConventionGroup title={t("Clés étrangères")} active={Boolean(conventions.foreignKeyFormat || conventions.singularKeys)}>
        <NamingChoice
          label={t("Nom des clés étrangères")}
          value={conventions.foreignKeyFormat ?? NAMING_OFF}
          options={withOff(OFF_LABELS.foreignKeyFormat, FOREIGN_KEY_OPTIONS)}
          onChange={(value) => choose('foreignKeyFormat', FOREIGN_KEY_FORMATS.find((candidate) => candidate === value))}
          hint={<ForeignKeyPreview mcd={mcd} />}
        />
        <ToggleSwitch
          label={t("Entité au singulier dans les clés")}
          description={t("Places devient place, people devient person. La fiche de chaque entité permet de corriger le nom.")}
          checked={conventions.singularKeys === true}
          onChange={(on) => {
            const next = { ...conventions }
            if (on) next.singularKeys = true
            else delete next.singularKeys
            set(next)
          }}
        />
      </ConventionGroup>
      <ConventionGroup title={t("Colonnes")} active={conventions.columnCase !== undefined || conventions.mldNotation !== undefined}>
        <NamingChoice
          label={t("Écriture des colonnes")}
          value={conventions.columnCase ?? NAMING_OFF}
          options={withOff(OFF_LABELS.columnCase, COLUMN_CASE_OPTIONS)}
          onChange={(value) => choose('columnCase', COLUMN_CASES.find((candidate) => candidate === value))}
          hint={t("Le dictionnaire ne change pas : seul le MLD et le SQL suivent.")}
        />
        <NamingChoice
          label={t("Notation du MLD")}
          value={conventions.mldNotation ?? NAMING_OFF}
          options={withOff(OFF_LABELS.mldNotation, MLD_NOTATION_OPTIONS)}
          onChange={(value) => choose('mldNotation', MLD_NOTATIONS.find((candidate) => candidate === value))}
          hint={t("Les étiquettes PK et FK sont plus répandues hors de France.")}
        />
      </ConventionGroup>
      </fieldset>
    </section>
  )
}
