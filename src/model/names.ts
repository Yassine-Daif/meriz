/**
 * Noms de code : passage d'un nom du MCD aux conventions d'un
 * framework. Une entité « Ligne commande » devient la classe
 * `LigneCommande`, la table `ligne_commandes`, la propriété
 * `ligneCommande`.
 *
 * Deux limites, assumées et dites à l'utilisateur. Les noms de classe
 * ne passent jamais au singulier : une entité nommée « Clients » garde sa
 * classe `Clients`. Seules les clés étrangères des conventions passent au
 * singulier (`singularizeName`), et le prof peut corriger le résultat
 * entité par entité. Et la mise au pluriel suit les règles courantes,
 * sans dictionnaire : elle rate les irréguliers rares.
 */

/** Retire les accents, sans toucher au reste. */
export function deburr(name: string): string {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '')
}

/**
 * Découpe un nom en mots. Les séparateurs et les majuscules comptent,
 * les chiffres restent collés au mot qui précède : « adresse2 » reste un
 * seul mot.
 */
export function words(name: string): string[] {
  return deburr(name)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^a-zA-Z0-9]+/)
    .filter((word) => word !== '')
}

/**
 * Mots réservés de PHP qui ne peuvent pas nommer une classe. La liste
 * est fermée : on préfixe d'un tiret bas plutôt que de produire un
 * fichier qui ne compile pas.
 */
const PHP_RESERVED = new Set([
  'abstract', 'and', 'array', 'as', 'break', 'callable', 'case', 'catch', 'class', 'clone',
  'const', 'continue', 'declare', 'default', 'do', 'echo', 'else', 'elseif', 'empty',
  'enddeclare', 'endfor', 'endforeach', 'endif', 'endswitch', 'endwhile', 'enum', 'extends',
  'final', 'finally', 'fn', 'for', 'foreach', 'function', 'global', 'goto', 'if', 'implements',
  'include', 'instanceof', 'insteadof', 'interface', 'isset', 'list', 'match', 'namespace',
  'new', 'or', 'print', 'private', 'protected', 'public', 'readonly', 'require', 'return',
  'static', 'switch', 'throw', 'trait', 'try', 'unset', 'use', 'var', 'while', 'xor', 'yield',
  'bool', 'float', 'int', 'iterable', 'mixed', 'never', 'null', 'object', 'parent', 'self',
  'string', 'true', 'false', 'void',
])

/** Un identifiant PHP ne commence pas par un chiffre, ni par rien. */
function guard(name: string, fallback: string): string {
  if (name === '') return fallback
  if (/^[0-9]/.test(name)) return `_${name}`
  return PHP_RESERVED.has(name.toLowerCase()) ? `_${name}` : name
}

export function toSnakeCase(name: string): string {
  return guard(words(name).join('_').toLowerCase(), 'sans_nom')
}

export function toCamelCase(name: string): string {
  const parts = words(name)
  const joined = parts
    .map((word, index) =>
      index === 0 ? word.toLowerCase() : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join('')
  return guard(joined, 'sansNom')
}

export function toPascalCase(name: string): string {
  const joined = words(name)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join('')
  return guard(joined, 'SansNom')
}

/* ------------------------------------------------------------------ */
/* Pluriel français                                                    */

/** En « eu » et « au » mais pluriel en « s ». */
const PLURAL_S_EU = new Set(['pneu', 'bleu', 'landau', 'sarrau', 'emeu'])
/** En « al » mais pluriel en « s ». */
const PLURAL_S_AL = new Set([
  'bal', 'carnaval', 'festival', 'recital', 'chacal', 'regal', 'cal', 'narval', 'aval', 'serval',
])
/** En « ail » et pluriel en « aux ». La liste est fermée. */
const PLURAL_AUX_AIL = new Set(['travail', 'bail', 'corail', 'vitrail', 'soupirail', 'vantail', 'email_ancien'])
/** En « ou » et pluriel en « oux ». La liste est fermée. */
const PLURAL_OUX = new Set(['bijou', 'caillou', 'chou', 'genou', 'hibou', 'joujou', 'pou'])

/**
 * Met un mot au pluriel, selon les règles courantes du français. Le mot
 * est déjà sans accent et en minuscules.
 *
 * Un mot qui finit par « s », « x » ou « z » ne bouge pas : cela couvre
 * « cours », « prix », et les noms déjà écrits au pluriel.
 */
export function pluralize(word: string): string {
  if (word === '') return word
  if (/[sxz]$/.test(word)) return word
  if (PLURAL_OUX.has(word)) return `${word}x`
  if (PLURAL_AUX_AIL.has(word)) return `${word.slice(0, -3)}aux`
  if (word.endsWith('al') && !PLURAL_S_AL.has(word)) return `${word.slice(0, -2)}aux`
  if (/(eau|au|eu)$/.test(word) && !PLURAL_S_EU.has(word)) return `${word}x`
  return `${word}s`
}

/* ------------------------------------------------------------------ */
/* Pluriel anglais                                                     */

/** Irréguliers courants dans un modèle de données. */
const ENGLISH_IRREGULAR: Record<string, string> = {
  person: 'people',
  child: 'children',
  man: 'men',
  woman: 'women',
  mouse: 'mice',
  datum: 'data',
  criterion: 'criteria',
  analysis: 'analyses',
}

/**
 * Met un mot anglais au pluriel. Le mot est en minuscules. Un mot qui
 * finit par un seul « s » est pris pour un pluriel déjà écrit
 * (« customers ») ; « ss » et « us » prennent « es » (« addresses »,
 * « statuses »).
 */
export function pluralizeEnglish(word: string): string {
  if (word === '') return word
  const irregular = ENGLISH_IRREGULAR[word]
  if (irregular) return irregular
  if (/(ss|us|x|z|ch|sh)$/.test(word)) return `${word}es`
  if (/s$/.test(word)) return word
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`
  return `${word}s`
}

/** Pluriel français d'un mot qui peut porter des accents : « société » devient « sociétés ». */
function pluralizeFrenchWord(word: string): string {
  const plain = deburr(word)
  const plural = pluralize(plain)
  let shared = 0
  while (shared < plain.length && plain[shared] === plural[shared]) shared += 1
  return word.slice(0, shared) + plural.slice(shared)
}

/**
 * Met au pluriel le dernier mot d'un nom écrit par l'auteur du modèle,
 * en gardant sa casse : « Customer » devient « Customers », « OrderLine »
 * devient « OrderLines », « ligne_commande » devient « ligne_commandes ».
 */
export function pluralizeName(name: string, language: 'fr' | 'en'): string {
  const segment = /([A-ZÀ-Þ]?[a-zß-ÿ]+|[A-ZÀ-Þ]+)$/.exec(name)?.[1]
  if (!segment) return name
  const lower = segment.toLowerCase()
  const plural = language === 'en' ? pluralizeEnglish(lower) : pluralizeFrenchWord(lower)
  const cased =
    segment.length > 1 && segment === segment.toUpperCase()
      ? plural.toUpperCase()
      : segment.charAt(0) !== lower.charAt(0)
        ? plural.charAt(0).toUpperCase() + plural.slice(1)
        : plural
  return name.slice(0, name.length - segment.length) + cased
}

/* ------------------------------------------------------------------ */
/* Singulier, pour le nom des clés étrangères                          */

const ENGLISH_SINGULAR: Record<string, string> = Object.fromEntries(
  Object.entries(ENGLISH_IRREGULAR).map(([singular, plural]) => [plural, singular]),
)
/** Pluriels en « uses » qui perdent « es » ; les autres perdent « s » (houses → house). */
const ENGLISH_USES = new Set(['statuses', 'buses', 'campuses', 'viruses', 'bonuses', 'focuses', 'censuses', 'syllabuses'])

/**
 * Met un mot anglais au singulier. Le mot est en minuscules. Un mot qui
 * ne ressemble pas à un pluriel ne bouge pas : « status », « campus »,
 * « analysis », « address ».
 */
export function singularizeEnglish(word: string): string {
  const irregular = ENGLISH_SINGULAR[word]
  if (irregular) return irregular
  if (/(ss|us|is)$/.test(word) || !word.endsWith('s') || word.length < 3) return word
  if (ENGLISH_USES.has(word)) return word.slice(0, -2)
  if (/[^aeiou]ies$/.test(word)) return `${word.slice(0, -3)}y`
  if (/(sses|xes|zzes|ches|shes)$/.test(word)) return word.slice(0, -2)
  return word.slice(0, -1)
}

/** Mots français qui s'écrivent pareil au singulier et au pluriel. */
const FRENCH_INVARIABLE = new Set([
  'cours', 'concours', 'parcours', 'discours', 'secours', 'prix', 'pays', 'mois', 'temps', 'corps',
  'bus', 'colis', 'devis', 'avis', 'choix', 'campus', 'fois', 'poids', 'repas', 'voix', 'croix',
  'noix', 'paix', 'nez', 'gaz', 'riz', 'fils', 'tapis', 'virus', 'bonus',
])

/** Met un mot français au singulier. Le mot est sans accent et en minuscules. */
export function singularize(word: string): string {
  if (FRENCH_INVARIABLE.has(word) || word.length < 3) return word
  for (const singular of PLURAL_AUX_AIL) if (word === `${singular.slice(0, -3)}aux`) return singular
  if (word.endsWith('eaux')) return word.slice(0, -1)
  if (word.endsWith('aux')) return `${word.slice(0, -3)}al`
  if (/(eux|oux)$/.test(word)) return word.slice(0, -1)
  if (word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  return word
}

/** Singulier français d'un mot qui peut porter des accents : « sociétés » devient « société ». */
function singularizeFrenchWord(word: string): string {
  const plain = deburr(word)
  const singular = singularize(plain)
  let shared = 0
  while (shared < plain.length && plain[shared] === singular[shared]) shared += 1
  return word.slice(0, shared) + singular.slice(shared)
}

/**
 * Met au singulier le dernier mot d'un nom, en gardant sa casse : le
 * miroir de `pluralizeName`. « Places » devient « Place », « people »
 * devient « person », « OrderLines » devient « OrderLine ».
 */
export function singularizeName(name: string, language: 'fr' | 'en'): string {
  const segment = /([A-ZÀ-Þ]?[a-zß-ÿ]+|[A-ZÀ-Þ]+)$/.exec(name)?.[1]
  if (!segment) return name
  const lower = segment.toLowerCase()
  const singular = language === 'en' ? singularizeEnglish(lower) : singularizeFrenchWord(lower)
  if (singular === lower) return name
  const cased =
    segment.length > 1 && segment === segment.toUpperCase()
      ? singular.toUpperCase()
      : segment.charAt(0) !== lower.charAt(0)
        ? singular.charAt(0).toUpperCase() + singular.slice(1)
        : singular
  return name.slice(0, name.length - segment.length) + cased
}

/** Nom de table d'une entité : au pluriel, en snake_case. */
export function toPluralSnakeCase(name: string): string {
  const parts = words(name).map((word) => word.toLowerCase())
  if (parts.length === 0) return 'sans_noms'
  const last = parts[parts.length - 1] as string
  return guard([...parts.slice(0, -1), pluralize(last)].join('_'), 'sans_noms')
}

/** Nom libre dans un jeu déjà pris : suffixe numérique au besoin. */
export function uniqueName(base: string, used: Set<string>): string {
  const key = base.toLowerCase()
  if (!used.has(key)) {
    used.add(key)
    return base
  }
  let index = 2
  while (used.has(`${key}${index}`)) {
    index += 1
  }
  used.add(`${key}${index}`)
  return `${base}${index}`
}
