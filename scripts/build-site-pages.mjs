/**
 * Pages du site tirées de l'application : les exercices corrigés et la
 * page « script SQL en schéma », en français et en anglais.
 *
 * Le code de l'application est chargé par Vite : énoncés, corrigés, MLD,
 * SQL et import viennent des mêmes fonctions que dans Meriz. Le site ne
 * peut donc pas contredire l'application. Seul le texte de
 * scripts/site-pages/content.mjs est écrit à la main.
 *
 *   node scripts/build-site-pages.mjs           écrit les pages
 *   node scripts/build-site-pages.mjs --check   échoue si une page diffère
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import lz from 'lz-string'
import { createServer } from 'vite'
import { PITFALLS, SEE_ALSO, SQL_EXAMPLE } from './site-pages/content.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const site = path.join(root, 'site')
const check = process.argv.includes('--check')
const ORIGIN = 'https://meriz.fr'
const APP = 'https://app.meriz.fr/'
/** Date affichée et inscrite au sitemap : celle du dernier changement de contenu. */
const UPDATED = '2026-11-28'
const updatedOn = (locale) => new Date(`${UPDATED}T12:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

const L = {
  fr: {
    locale: 'fr_FR', home: 'Accueil', index: '/exercices/', indexName: 'Exercices corrigés',
    sql: '/sql-vers-mcd.html', merise: '/merise.html', author: 'Yassine Daif',
    updated: `Mis à jour le ${updatedOn('fr-FR')}, par Yassine Daif.`,
    breadcrumb: "Fil d'Ariane",
  },
  en: {
    locale: 'en_GB', home: 'Home', index: '/en/exercises/', indexName: 'Solved exercises',
    sql: '/en/sql-to-diagram.html', merise: '/en/merise.html', author: 'Yassine Daif',
    updated: `Updated on ${updatedOn('en-GB')}, by Yassine Daif.`,
    breadcrumb: 'Breadcrumb',
  },
}

/* ------------------------------------------------------------------ */
/* Outils                                                              */

const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const hash = (file) => createHash('sha256').update(fs.readFileSync(path.join(site, file))).digest('hex').slice(0, 12)
const slugify = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Lien de partage de l'application (même format que src/lib/shareLink.ts). */
function shareLink(lang, serialized) {
  const compact = JSON.stringify(JSON.parse(serialized))
  return `${APP}?lang=${lang}#partage=v1.${lz.compressToEncodedURIComponent(compact)}`
}

/** En-tête et pied de page repris de la page Merise, liens rendus absolus. */
function chrome(lang) {
  const file = lang === 'fr' ? 'merise.html' : 'en/merise.html'
  const html = fs.readFileSync(path.join(site, file), 'utf8')
  const base = `${ORIGIN}/${file}`
  const absolute = (part) => part.replace(/(href|src)="([^"]+)"/g, (whole, attribute, value) => {
    if (/^(\/|#|https?:|mailto:|data:)/.test(value)) return whole
    const url = new URL(value, base)
    return `${attribute}="${url.pathname}${url.hash}"`
  })
  const slice = (start, end) => {
    const from = html.indexOf(start)
    const to = html.indexOf(end, from)
    if (from === -1 || to === -1) throw new Error(`Gabarit introuvable dans ${file} : ${start}`)
    return absolute(html.slice(from, to + end.length))
  }
  const header = slice('<a class="lien-evitement"', '</header>')
    .replace(/ is-on" href="([^"]+)" aria-current="page"/g, '" href="$1"')
  return { header, footer: slice('<footer', '</footer>') }
}

function head(lang, page) {
  const css = hash('style.css')
  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(page.title)}</title>
    <meta name="description" content="${esc(page.description)}" />
    <link rel="canonical" href="${ORIGIN}${page.path}" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="preload" href="/polices/outfit-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="stylesheet" href="/style.css?v=${css}" />
    <script>
      document.documentElement.classList.add('js')
      try {
        if (localStorage.getItem('meriz-theme') === 'dark') {
          document.documentElement.setAttribute('data-theme', 'dark')
        }
      } catch (e) {}
    </script>
    <meta name="theme-color" content="#f7f3ec" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#171428" media="(prefers-color-scheme: dark)" />
    <meta property="og:type" content="article" />
    <meta property="og:locale" content="${L[lang].locale}" />
    <meta property="og:site_name" content="Meriz" />
    <meta property="og:title" content="${esc(page.title)}" />
    <meta property="og:description" content="${esc(page.description)}" />
    <meta property="og:url" content="${ORIGIN}${page.path}" />
    <meta property="og:image" content="${ORIGIN}/partage.png" />
    <meta name="twitter:card" content="summary_large_image" />
${page.jsonLd.map((data) => `    <script type="application/ld+json">${JSON.stringify(data)}</script>`).join('\n')}
    <link rel="alternate" hreflang="fr" href="${ORIGIN}${page.fr}" />
    <link rel="alternate" hreflang="en" href="${ORIGIN}${page.en}" />
    <link rel="alternate" hreflang="x-default" href="${ORIGIN}${page.fr}" />
  </head>`
}

function document(lang, page, main) {
  const { header, footer } = chrome(lang)
  const switched = header
    .replace(/href="[^"]*"( lang="fr" hreflang="fr" data-language="fr")/, `href="${page.fr}"$1`)
    .replace(/href="[^"]*"( lang="en" hreflang="en" data-language="en")/, `href="${page.en}"$1`)
  const crumbs = page.crumbs.map((crumb, i) => i === page.crumbs.length - 1
    ? `<span aria-current="page">${esc(crumb.name)}</span>`
    : `<a href="${crumb.path}">${esc(crumb.name)}</a>`).join(' <span aria-hidden="true">›</span> ')
  return `${head(lang, page)}
  <body class="mz p-telecharger">
    ${switched}

<main id="contenu" class="mz-wrap mz-ex">
  <nav class="mz-ex-crumbs mz-small" aria-label="${L[lang].breadcrumb}">${crumbs}</nav>
${main}
  <p class="mz-small" style="margin-top:40px">${L[lang].updated}</p>
</main>

${footer}

    <script src="/site.js?v=${hash('site.js')}" defer></script>
  </body>
</html>
`
}

function breadcrumbLd(page) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: page.crumbs.map((crumb, i) => ({ '@type': 'ListItem', position: i + 1, name: crumb.name, item: `${ORIGIN}${crumb.path}` })),
  }
}

/* ------------------------------------------------------------------ */
/* Rendu d'un modèle                                                   */

function modelView(app, lang, mcd) {
  const tr = (text, values = []) => app.runtime.translate(text, values, lang)
  const property = new Map(mcd.properties.map((p) => [p.id, p]))
  const entity = new Map(mcd.entities.map((e) => [e.id, e]))
  const ordered = (refs) => [...refs].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const typeOf = (p) => `${tr(p.type)}${p.size ? ` (${p.size})` : ''}`
  const parentOf = new Map((mcd.specializations ?? []).flatMap((s) => s.childIds.map((child) => [child, s.parentId])))

  const entities = mcd.entities.map((e) => {
    const rows = ordered(e.attributes).map((ref) => {
      const p = property.get(ref.propertyId)
      return `<div class="mz-tbl-r"><span${ref.isIdentifier ? ' class="mz-id"' : ''}>${esc(p.name)}</span><span>${esc(typeOf(p))}</span></div>`
    })
    const parent = parentOf.get(e.id)
    if (parent) rows.unshift(`<div class="mz-tbl-r mz-ex-inh"><span>${lang === 'fr' ? 'hérite de' : 'inherits from'} ${esc(entity.get(parent).name)}</span></div>`)
    return `<div class="mz-tbl"><div class="mz-tbl-h">${esc(e.name)}</div>${rows.join('')}</div>`
  }).join('\n      ')

  const legName = (leg) => `${esc(entity.get(leg.entityId).name)}${leg.role ? ` <span class="mz-muted">(${esc(leg.role)})</span>` : ''}`
  const card = (leg) => `<span class="mz-card">${leg.cardinality.min},${leg.cardinality.max}</span>${leg.relative ? ` <span class="mz-card" title="${lang === 'fr' ? 'identification relative' : 'relative identification'}">R</span>` : ''}`
  const associations = mcd.associations.map((a) => {
    const legs = a.legs.map((leg) => `<li>${legName(leg)} ${card(leg)}</li>`).join('')
    const attributes = ordered(a.attributes).map((ref) => esc(property.get(ref.propertyId).name)).join(', ')
    const cifs = (a.cifs ?? []).map((cif) => {
      const sources = cif.sourceLegIds.map((id) => entity.get(a.legs.find((leg) => leg.id === id).entityId).name).join(' + ')
      const target = entity.get(a.legs.find((leg) => leg.id === cif.targetLegId).entityId).name
      return `CIF${lang === 'fr' ? ' ' : ''}: ${esc(sources)} → ${esc(target)}`
    }).join('<br>')
    return `<tr><th scope="row" class="mz-mono">${esc(a.name)}</th><td><ul class="mz-ex-legs">${legs}</ul></td><td class="mz-mono">${[attributes, cifs].filter(Boolean).join('<br>') || `<span class="mz-muted">${lang === 'fr' ? 'aucun' : 'none'}</span>`}</td></tr>`
  }).join('\n        ')

  const coverage = { fr: { totale: 'totale', partielle: 'partielle', exclusive: 'exclusive', recouvrement: 'avec recouvrement' }, en: { totale: 'total', partielle: 'partial', exclusive: 'exclusive', recouvrement: 'overlapping' } }[lang]
  const specializations = (mcd.specializations ?? []).map((s) => lang === 'fr'
    ? `<p><span class="mz-mono">${esc(entity.get(s.parentId).name)}</span> se spécialise en ${s.childIds.map((id) => `<span class="mz-mono">${esc(entity.get(id).name)}</span>`).join(' et ')}, ${coverage[s.disjunction]} et ${coverage[s.coverage]}.</p>`
    : `<p><span class="mz-mono">${esc(entity.get(s.parentId).name)}</span> specialises into ${s.childIds.map((id) => `<span class="mz-mono">${esc(entity.get(id).name)}</span>`).join(' and ')}, ${coverage[s.disjunction]} and ${coverage[s.coverage]}.</p>`).join('')

  return { entities, associations, specializations }
}

function mldLines(app, mcd) {
  return app.mld.mcdToMld(mcd).map((table) => {
    const columns = table.columns.map((column) => {
      const name = `${column.references ? '#' : ''}${esc(column.name)}`
      return column.isPrimaryKey ? `<span class="mz-id">${name}</span>` : name
    }).join(', ')
    return `<span class="mz-kw">${esc(table.name)}</span> (${columns})`
  }).join('<br>')
}

function sqlScript(app, mcd) {
  const tables = app.mpd.buildMpd(app.mld.mcdToMld(mcd), app.mpd.DEFAULT_MPD_SETTINGS)
  return app.mpd.mpdToSql(tables, 'mysql', { includeDrops: false })
}

const associationHead = { fr: ['Association', 'Pattes et cardinalités', 'Attributs et contraintes'], en: ['Relationship', 'Legs and cardinalities', 'Attributes and constraints'] }

function solutionBlock(app, lang, mcd, headingLevel = 'h3', withTables = true) {
  const view = modelView(app, lang, mcd)
  const [a, b, c] = associationHead[lang]
  const t = lang === 'fr'
    ? { entities: 'Les entités', associations: 'Les associations', inheritance: "L'héritage", mld: 'Le modèle relationnel', sql: 'Le script SQL (MySQL)', legend: 'Souligné : identifiant ou clé primaire. # : clé étrangère.' }
    : { entities: 'Entities', associations: 'Relationships', inheritance: 'Inheritance', mld: 'Relational model', sql: 'SQL script (MySQL)', legend: 'Underlined: identifier or primary key. #: foreign key.' }
  return `
      <${headingLevel} class="mz-h3">${t.entities}</${headingLevel}>
      <div class="mz-ex-ents">
      ${view.entities}
      </div>
      <${headingLevel} class="mz-h3">${t.associations}</${headingLevel}>
      <div class="mz-ex-scroll" tabindex="0"><table class="mz-ex-table">
        <thead><tr><th scope="col">${a}</th><th scope="col">${b}</th><th scope="col">${c}</th></tr></thead>
        <tbody>
        ${view.associations}
        </tbody>
      </table></div>${view.specializations ? `
      <${headingLevel} class="mz-h3">${t.inheritance}</${headingLevel}>
      ${view.specializations}` : ''}${withTables ? `
      <${headingLevel} class="mz-h3">${t.mld}</${headingLevel}>
      <p class="mz-pre mz-ex-mld">${mldLines(app, mcd)}</p>
      <p class="mz-small">${t.legend}</p>
      <${headingLevel} class="mz-h3">${t.sql}</${headingLevel}>
      <pre class="mz-pre mz-ex-sql" tabindex="0">${esc(sqlScript(app, mcd))}</pre>` : ''}`
}

/* ------------------------------------------------------------------ */
/* Pages                                                               */

const LEVEL_ORDER = ['debuter', 'entrainer', 'approfondir']

/**
 * Le titre et les notions travaillées, en minuscule sauf les sigles :
 * « …, association ternaire et CIF ». Une seule notion si le titre
 * dépasse 70 caractères, au-delà desquels les moteurs le coupent.
 */
function fittedTitle(start, notions, and) {
  const words = notions.slice(0, 2).map((n) => /^[A-Z]{2}/.test(n) ? n : n.charAt(0).toLowerCase() + n.slice(1))
  const both = start + words.join(` ${and} `)
  return both.length <= 70 ? both : start + words[0]
}

async function exerciseData(app) {
  const result = {}
  for (const lang of ['fr', 'en']) {
    app.runtime.setLanguage(lang)
    result[lang] = []
    for (const exercise of app.bank.exercises()) {
      const parsed = app.persistence.parseModelFile(await app.bank.loadSolution(exercise))
      if (!parsed.ok) throw new Error(`Corrigé illisible : ${exercise.id}`)
      result[lang].push({ ...exercise, level: exercise.level, levelLabel: app.bank.levelLabel(exercise.level), parsed })
    }
  }
  app.runtime.setLanguage('fr')
  // Les adresses : le titre français sans numéro, et le titre anglais.
  for (let i = 0; i < result.fr.length; i++) {
    result.fr[i].path = `/exercices/${result.fr[i].id.replace(/^\d+-/, '')}.html`
    result.en[i].path = `/en/exercises/${slugify(result.en[i].title)}.html`
  }
  return result
}

function exercisePage(app, lang, list, index) {
  const ex = list[index]
  const other = (lang === 'fr' ? exercisesByLang.en : exercisesByLang.fr)[index]
  const settings = ex.parsed.mpdSettings ?? app.mpd.DEFAULT_MPD_SETTINGS
  const name = ex.title
  const startLink = shareLink(lang, app.persistence.serializeModel(app.bank.starterState(ex.parsed.state), settings, lang === 'fr' ? `${name} (exercice)` : `${name} (exercise)`))
  const solutionLink = shareLink(lang, app.persistence.serializeModel(ex.parsed.state, settings, lang === 'fr' ? `${name} (corrigé)` : `${name} (solution)`))
  const number = ex.id.slice(0, 2)
  const previous = list[index - 1]
  const next = list[index + 1]
  const see = SEE_ALSO[ex.id]
  const fr = lang === 'fr'
  const lower = name.charAt(0).toLowerCase() + name.slice(1)
  const page = {
    path: ex.path,
    fr: fr ? ex.path : other.path,
    en: fr ? other.path : ex.path,
    title: fittedTitle(fr ? `Exercice MCD corrigé : ${lower}, ` : `Solved ERD exercise: ${lower}, `, ex.notions, fr ? 'et' : 'and'),
    description: fr
      ? `${ex.context} Règles de gestion, MCD corrigé, MLD et script SQL, à ouvrir dans Meriz.`
      : `${ex.context} Business rules, solved ERD, relational model and SQL, to open in Meriz.`,
    crumbs: [{ name: L[lang].home, path: fr ? '/' : '/en/' }, { name: L[lang].indexName, path: L[lang].index }, { name, path: ex.path }],
  }
  page.jsonLd = [breadcrumbLd(page), {
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    name: fr ? `Exercice MCD corrigé : ${name}` : `Solved ERD exercise: ${name}`,
    description: ex.context,
    learningResourceType: fr ? 'Exercice corrigé' : 'Solved exercise',
    educationalLevel: ex.levelLabel,
    teaches: ex.notions,
    inLanguage: lang,
    isAccessibleForFree: true,
    dateModified: UPDATED,
    author: { '@type': 'Person', name: L[lang].author },
    publisher: { '@type': 'Organization', name: 'Meriz', url: `${ORIGIN}/` },
    url: `${ORIGIN}${ex.path}`,
  }]

  const t = fr
    ? { eyebrow: `Exercice ${number} · ${ex.levelLabel}`, h1: `Exercice MCD corrigé : ${lower}`, brief: "L'énoncé", rules: 'Les règles de gestion', notions: 'Notions travaillées', open: "Ouvrir l'énoncé dans Meriz", openSolution: 'Ouvrir le corrigé dans Meriz', openNote: "L'énoncé s'ouvre avec le dictionnaire déjà rempli : il reste à placer les propriétés, les entités et les associations. Le modèle voyage dans le lien et reste dans votre navigateur. Rien n'est envoyé tant que vous ne gardez pas de copie.", solution: 'Le corrigé', show: 'Afficher le corrigé', solutionNote: 'Un corrigé parmi d\'autres possibles. Les noms suivent les règles de Meriz : entités au singulier, associations à l\'infinitif.', pitfalls: 'Les pièges de cet exercice', review: 'Revoir la notion dans la page Merise', previous: 'Exercice précédent', next: 'Exercice suivant', all: 'Tous les exercices' }
    : { eyebrow: `Exercise ${number} · ${ex.levelLabel}`, h1: `Solved ERD exercise: ${lower}`, brief: 'The brief', rules: 'Business rules', notions: 'Concepts practised', open: 'Open the exercise in Meriz', openSolution: 'Open the solution in Meriz', openNote: 'The exercise opens with the data dictionary already filled in: you place the properties, entities and relationships. The model travels inside the link and stays in your browser. Nothing is sent until you keep a copy.', solution: 'The solution', show: 'Show the solution', solutionNote: 'One possible solution among others. Model names are the French names used in the app’s exercise files: entities in the singular, relationships as verbs.', pitfalls: 'Common mistakes in this exercise', review: 'Review the concept on the Merise page', previous: 'Previous exercise', next: 'Next exercise', all: 'All exercises' }

  const main = `
  <div class="mz-eb" style="margin-top:24px"><span class="mz-eb-d"></span><span class="mz-eb-l"></span><span class="mz-eb-t">${esc(t.eyebrow)}</span></div>
  <h1 class="mz-h1" style="margin-top:18px">${esc(t.h1)}</h1>
  <p class="mz-lead" style="margin-top:20px">${esc(ex.context)}</p>

  <section style="margin-top:44px" aria-labelledby="enonce"><h2 class="mz-h2" id="enonce">${t.brief}</h2>
    <h3 class="mz-h3" style="margin-top:20px">${t.rules}</h3>
    <ol class="mz-ex-rules">
      ${ex.rules.map((rule) => `<li>${esc(rule)}</li>`).join('\n      ')}
    </ol>
    <p class="mz-ex-notions"><span class="mz-small">${t.notions}${fr ? ' ' : ''}:</span> ${ex.notions.map((notion) => `<span class="mz-card">${esc(notion)}</span>`).join(' ')}</p>
    <div style="margin-top:24px;display:flex;flex-wrap:wrap;gap:14px">
      <a class="mz-btn mz-btn-p" href="${esc(startLink)}">${t.open}</a>
      <a class="mz-btn mz-btn-g" href="${esc(solutionLink)}">${t.openSolution}</a>
    </div>
    <p class="mz-small" style="margin-top:14px;max-width:720px">${t.openNote}</p>
  </section>

  <section style="margin-top:48px" aria-labelledby="corrige"><h2 class="mz-h2" id="corrige">${t.solution}</h2>
    <details class="mz-ex-sol">
      <summary>${t.show}</summary>
      <p class="mz-small">${t.solutionNote}</p>${solutionBlock(app, lang, ex.parsed.state.mcd)}
    </details>
  </section>

  <section style="margin-top:48px" aria-labelledby="pieges"><h2 class="mz-h2" id="pieges">${t.pitfalls}</h2>
    <ul class="mz-ex-pitfalls">
      ${PITFALLS[lang][ex.id].map((text) => `<li>${esc(text)}</li>`).join('\n      ')}
    </ul>
    <p style="margin-top:16px"><a href="${L[lang].merise}#${see}">${t.review}</a></p>
  </section>

  <nav class="mz-ex-pager" aria-label="${fr ? 'Autres exercices' : 'Other exercises'}">
    ${previous ? `<a href="${previous.path}"><span class="mz-small">${t.previous}</span><span>${esc(previous.title)}</span></a>` : '<span></span>'}
    <a href="${L[lang].index}"><span class="mz-small">${t.all}</span><span>${fr ? '12 exercices' : '12 exercises'}</span></a>
    ${next ? `<a href="${next.path}"><span class="mz-small">${t.next}</span><span>${esc(next.title)}</span></a>` : '<span></span>'}
  </nav>`
  return document(lang, page, main)
}

function indexPage(lang, list) {
  const fr = lang === 'fr'
  const page = {
    path: L[lang].index, fr: L.fr.index, en: L.en.index,
    title: fr ? 'Exercices Merise corrigés : 12 MCD, du club de sport à l’université' : 'Solved Merise exercises: 12 ERD cases, from a sports club to a university',
    description: fr
      ? 'Douze exercices de MCD corrigés en trois niveaux : énoncé, règles de gestion, corrigé, modèle relationnel, SQL et pièges fréquents. À ouvrir dans Meriz.'
      : 'Twelve solved conceptual data model exercises in three levels: brief, business rules, solution, relational model, SQL and common mistakes. Open them in Meriz.',
    crumbs: [{ name: L[lang].home, path: fr ? '/' : '/en/' }, { name: L[lang].indexName, path: L[lang].index }],
  }
  page.jsonLd = [breadcrumbLd(page), {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: page.title,
    itemListElement: list.map((ex, i) => ({ '@type': 'ListItem', position: i + 1, url: `${ORIGIN}${ex.path}`, name: ex.title })),
  }]
  const levels = LEVEL_ORDER.map((level) => {
    const items = list.filter((ex) => ex.level === level)
    return `
  <section style="margin-top:44px" aria-labelledby="niveau-${level}"><h2 class="mz-h2" id="niveau-${level}">${esc(items[0].levelLabel)}</h2>
    <div class="mz-ex-grid">
      ${items.map((ex) => `<article class="mz-feat"><span class="mz-feat-n">${ex.id.slice(0, 2)}</span><div style="display:flex;flex-direction:column;gap:6px"><h3 class="mz-h3"><a href="${ex.path}">${esc(ex.title)}</a></h3><p class="mz-muted" style="font-size:15px">${esc(ex.context)}</p><p class="mz-small">${ex.notions.map(esc).join(' · ')}</p></div></article>`).join('\n      ')}
    </div>
  </section>`
  }).join('')
  const main = fr ? `
  <div class="mz-eb" style="margin-top:24px"><span class="mz-eb-d"></span><span class="mz-eb-l"></span><span class="mz-eb-t">S'entraîner</span></div>
  <h1 class="mz-h1" style="margin-top:18px">Exercices Merise corrigés</h1>
  <p class="mz-lead" style="margin-top:20px">Douze cas, rangés du plus simple au plus complet. Chacun donne son énoncé et ses règles de gestion, puis le corrigé, le modèle relationnel, le script SQL et les erreurs qu'on y fait le plus souvent.</p>
  <aside class="mz-note" style="margin-top:28px">
    <span class="mz-note-i" aria-hidden="true">?</span>
    <p><strong>Comment s'en servir.</strong> Lisez les règles, ouvrez l'énoncé dans Meriz : le dictionnaire est déjà rempli, il reste à construire le MCD. Comparez ensuite avec le corrigé, puis lisez les pièges. Si une notion vous échappe, <a href="${L.fr.merise}">la page Merise</a> l'explique sur un exemple suivi.</p>
  </aside>${levels}` : `
  <div class="mz-eb" style="margin-top:24px"><span class="mz-eb-d"></span><span class="mz-eb-l"></span><span class="mz-eb-t">Practise</span></div>
  <h1 class="mz-h1" style="margin-top:18px">Solved Merise exercises</h1>
  <p class="mz-lead" style="margin-top:20px">Twelve cases, from the simplest to the most complete. Each one gives its brief and business rules, then the solution, the relational model, the SQL script and the mistakes people make most often.</p>
  <aside class="mz-note" style="margin-top:28px">
    <span class="mz-note-i" aria-hidden="true">?</span>
    <p><strong>How to use them.</strong> Read the rules and open the exercise in Meriz: the data dictionary is already filled in, you build the conceptual model. Then compare with the solution and read the common mistakes. If a concept is unclear, <a href="${L.en.merise}">the Merise page</a> explains it on a single worked example.</p>
  </aside>${levels}`
  return document(lang, page, main)
}

function sqlPage(app, lang) {
  const fr = lang === 'fr'
  const tr = (text, values = []) => app.runtime.translate(text, values, lang)
  app.runtime.setLanguage(lang)
  const proposal = app.sqlToMcd.sqlToMcd(app.sqlImport.parseSqlSchema(SQL_EXAMPLE[lang]))
  const toCheck = proposal.report.toCheck
  app.runtime.setLanguage('fr')
  const link = shareLink(lang, app.persistence.serializeModel(proposal.state, proposal.mpdSettings, fr ? 'Import SQL, exemple' : 'SQL import, example'))
  const path = L[lang].sql
  const page = {
    path, fr: L.fr.sql, en: L.en.sql,
    title: fr ? 'Script SQL en MCD : voir une base existante en schéma Merise' : 'SQL script to diagram: see an existing database as a data model',
    description: fr
      ? 'Collez un script CREATE TABLE, MySQL ou PostgreSQL : Meriz en tire un MCD à relire. Ce qu’il lit, comment chaque table remonte, ce que le SQL ne dit pas.'
      : 'Paste a CREATE TABLE script, MySQL or PostgreSQL, and Meriz turns it into a conceptual model to review. What it reads, how each table maps back, what SQL does not say.',
    crumbs: [{ name: L[lang].home, path: fr ? '/' : '/en/' }, { name: fr ? 'Script SQL en schéma' : 'SQL script to diagram', path }],
  }
  page.jsonLd = [breadcrumbLd(page), {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: page.title,
    description: page.description,
    inLanguage: lang,
    dateModified: UPDATED,
    author: { '@type': 'Person', name: L[lang].author },
    publisher: { '@type': 'Organization', name: 'Meriz', url: `${ORIGIN}/` },
    mainEntityOfPage: `${ORIGIN}${path}`,
  }]
  const steps = fr
    ? [
        `Ouvrez <a href="${APP}?lang=fr">Meriz en ligne</a> ou le logiciel. Depuis la liste des documents, choisissez <strong>${esc(tr('Importer depuis un autre outil'))}</strong>.`,
        `Gardez la source <strong>${esc(tr('Script SQL'))}</strong>. Collez le script, ou choisissez un fichier <span class="mz-ic">.sql</span>, puis <strong>${esc(tr('Analyser'))}</strong>.`,
        `Meriz affiche une <strong>${esc(tr('Proposition de MCD, à vérifier'))}</strong> et la liste des points à relire. <strong>${esc(tr('Créer le MCD'))}</strong> l'ouvre comme un document ordinaire, avec son schéma, son MLD et son SQL.`,
      ]
    : [
        `Open <a href="${APP}?lang=en">Meriz online</a> or the desktop app. From the document list, choose <strong>${esc(tr('Importer depuis un autre outil'))}</strong>.`,
        `Keep the <strong>${esc(tr('Script SQL'))}</strong> source. Paste the script or pick a <span class="mz-ic">.sql</span> file, then <strong>${esc(tr('Analyser'))}</strong>.`,
        `Meriz shows a <strong>${esc(tr('Proposition de MCD, à vérifier'))}</strong> and the list of points to review. <strong>${esc(tr('Créer le MCD'))}</strong> opens it as an ordinary document, with its diagram, logical model and SQL.`,
      ]
  const mapping = fr
    ? [
        ['Une table avec sa propre clé primaire', 'Une entité. Ses colonnes deviennent des propriétés du dictionnaire, la clé primaire son identifiant.'],
        ['Une clé étrangère hors de la clé primaire', 'Une association binaire. Côté table qui porte la clé, (1,1) si la colonne est NOT NULL, (0,1) sinon. Côté table visée, (0,n), ou (0,1) si la colonne est UNIQUE.'],
        ['Une clé primaire faite de deux clés étrangères ou plus', 'Une table de jonction : elle redevient une association, et ses autres colonnes en sont les attributs. Une clé étrangère obligatoire hors de sa clé devient une CIF à vérifier.'],
        ['Une clé primaire qui est aussi une clé étrangère', "Une spécialisation : la table est lue comme une entité fille de la table visée."],
        ['Une clé primaire qui mêle une clé étrangère et des colonnes propres', "Une entité faible : la patte vers l'entité forte est marquée (R), identification relative."],
      ]
    : [
        ['A table with its own primary key', 'An entity. Its columns become dictionary properties, and the primary key its identifier.'],
        ['A foreign key outside the primary key', 'A binary relationship. On the side of the table holding the key, (1,1) if the column is NOT NULL, (0,1) otherwise. On the referenced side, (0,n), or (0,1) if the column is UNIQUE.'],
        ['A primary key made of two or more foreign keys', 'A junction table: it becomes a relationship again, and its other columns are its attributes. A mandatory foreign key outside its key becomes a functional integrity constraint to check.'],
        ['A primary key that is also a foreign key', 'A specialisation: the table is read as a child entity of the referenced table.'],
        ['A primary key mixing a foreign key and its own columns', 'A weak entity: the leg towards the strong entity is marked (R), relative identification.'],
      ]
  const t = fr
    ? { eyebrow: 'Rétro-conception', h1: 'Voir un script SQL en schéma', lead: "Vous avez une base, ou un script CREATE TABLE, et pas de schéma. Meriz lit le script et en tire un MCD de départ, que vous relisez avant de travailler dessus. La lecture se fait dans votre navigateur : le script n'est envoyé nulle part.", how: 'En trois étapes', reads: 'Ce que Meriz lit', readsText: "Les instructions <span class=\"mz-ic\">CREATE TABLE</span> et <span class=\"mz-ic\">ALTER TABLE</span> de MySQL et de PostgreSQL : tables, colonnes, types, clés primaires, clés étrangères et contraintes d'unicité. Le reste du script, index, vues, insertions, est ignoré et compté dans le rapport. Une instruction illisible est signalée, et la lecture continue.", mapping: 'Comment chaque table remonte au MCD', form: 'Dans le script', becomes: 'Dans le MCD', missing: 'Ce que le SQL ne dit pas', missingText: 'Un script décrit la structure, pas le sens. Trois choses restent à décider par vous, et Meriz les signale :', missingList: ["Les cardinalités minimales côté table visée. Une classe sans élève est-elle possible ? Le script ne le dit pas, Meriz met 0 et le note.", "Le nom des associations. Une clé étrangère n'a pas de verbe : l'association prend le nom des tables, à remplacer par un verbe.", "La couverture et l'exclusion d'un héritage, et les rôles d'un lien réflexif."], example: 'Un exemple', exampleText: 'Quatre tables : des classes, des élèves, des matières, et des notes qui relient élèves et matières.', result: 'Ce que Meriz en tire', report: 'Les points signalés', open: 'Ouvrir ce résultat dans Meriz', exercises: "Pour s'entraîner dans l'autre sens, du MCD au SQL, voyez les", exercisesLink: 'exercices corrigés' }
    : { eyebrow: 'Reverse engineering', h1: 'See a SQL script as a diagram', lead: 'You have a database, or a CREATE TABLE script, and no diagram. Meriz reads the script and builds a first conceptual model that you review before working on it. The script is read in your browser and sent nowhere.', how: 'In three steps', reads: 'What Meriz reads', readsText: 'The <span class="mz-ic">CREATE TABLE</span> and <span class="mz-ic">ALTER TABLE</span> statements of MySQL and PostgreSQL: tables, columns, types, primary keys, foreign keys and unique constraints. The rest of the script, indexes, views, inserts, is ignored and counted in the report. An unreadable statement is reported and reading goes on.', mapping: 'How each table maps back to the model', form: 'In the script', becomes: 'In the conceptual model', missing: 'What SQL does not say', missingText: 'A script describes structure, not meaning. Three things are left for you to decide, and Meriz points them out:', missingList: ['Minimum cardinalities on the referenced side. Can a class have no pupils? The script does not say, so Meriz puts 0 and notes it.', 'Relationship names. A foreign key has no verb: the relationship is named after the tables, to be replaced by a verb.', 'The coverage and exclusivity of an inheritance, and the roles of a recursive link.'], example: 'An example', exampleText: 'Four tables: classes, pupils, subjects, and marks linking pupils to subjects.', result: 'What Meriz builds from it', report: 'Points to review', open: 'Open this result in Meriz', exercises: 'To practise the other way round, from model to SQL, see the', exercisesLink: 'solved exercises' }
  const main = `
  <div class="mz-eb" style="margin-top:24px"><span class="mz-eb-d"></span><span class="mz-eb-l"></span><span class="mz-eb-t">${t.eyebrow}</span></div>
  <h1 class="mz-h1" style="margin-top:18px">${t.h1}</h1>
  <p class="mz-lead" style="margin-top:20px">${t.lead}</p>

  <section style="margin-top:44px" aria-labelledby="etapes"><h2 class="mz-h2" id="etapes">${t.how}</h2>
    <ol class="mz-ex-rules">
      ${steps.map((step) => `<li>${step}</li>`).join('\n      ')}
    </ol>
  </section>

  <section style="margin-top:48px" aria-labelledby="lecture"><h2 class="mz-h2" id="lecture">${t.reads}</h2>
    <p style="margin-top:16px;max-width:760px">${t.readsText}</p>
  </section>

  <section style="margin-top:48px" aria-labelledby="regles"><h2 class="mz-h2" id="regles">${t.mapping}</h2>
    <div class="mz-ex-scroll" tabindex="0"><table class="mz-ex-table">
      <thead><tr><th scope="col">${t.form}</th><th scope="col">${t.becomes}</th></tr></thead>
      <tbody>
      ${mapping.map(([form, becomes]) => `<tr><th scope="row">${form}</th><td>${becomes}</td></tr>`).join('\n      ')}
      </tbody>
    </table></div>
  </section>

  <section style="margin-top:48px" aria-labelledby="limites"><h2 class="mz-h2" id="limites">${t.missing}</h2>
    <p style="margin-top:16px;max-width:760px">${t.missingText}</p>
    <ul class="mz-ex-pitfalls">
      ${t.missingList.map((item) => `<li>${item}</li>`).join('\n      ')}
    </ul>
  </section>

  <section style="margin-top:48px" aria-labelledby="exemple"><h2 class="mz-h2" id="exemple">${t.example}</h2>
    <p style="margin-top:16px">${t.exampleText}</p>
    <pre class="mz-pre mz-ex-sql" tabindex="0">${esc(SQL_EXAMPLE[lang])}</pre>
    <h3 class="mz-h3" style="margin-top:28px">${t.result}</h3>
    <div class="mz-ex-sol mz-ex-open">${solutionBlock(app, lang, proposal.state.mcd, 'h4', false)}
    </div>
    <h3 class="mz-h3" style="margin-top:28px">${t.report}</h3>
    <ul class="mz-ex-pitfalls">
      ${toCheck.map((item) => `<li>${esc(item)}</li>`).join('\n      ')}
    </ul>
    <div style="margin-top:24px"><a class="mz-btn mz-btn-p" href="${esc(link)}">${t.open}</a></div>
    <p style="margin-top:24px">${t.exercises} <a href="${L[lang].index}">${t.exercisesLink}</a>.</p>
  </section>`
  return document(lang, page, main)
}

/* ------------------------------------------------------------------ */
/* Écriture                                                            */

let exercisesByLang

const server = await createServer({ root, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' })
const outputs = new Map()
try {
  const load = (file) => server.ssrLoadModule(file)
  const app = {
    bank: await load('/src/lib/exerciseBank.ts'),
    runtime: await load('/src/i18n/runtime.ts'),
    persistence: await load('/src/lib/persistence.ts'),
    mld: await load('/src/model/mld.ts'),
    mpd: await load('/src/model/mpd.ts'),
    sqlImport: await load('/src/model/sqlImport.ts'),
    sqlToMcd: await load('/src/model/sqlToMcd.ts'),
  }
  exercisesByLang = await exerciseData(app)
  for (const lang of ['fr', 'en']) {
    const list = exercisesByLang[lang]
    app.runtime.setLanguage(lang)
    list.forEach((_, i) => outputs.set(list[i].path, exercisePage(app, lang, list, i)))
    outputs.set(L[lang].index, indexPage(lang, list))
    outputs.set(L[lang].sql, sqlPage(app, lang))
  }
  app.runtime.setLanguage('fr')
} finally {
  await server.close()
}

// Le sitemap garde ses pages écrites à la main ; le bloc entre les deux
// marqueurs liste les pages générées et se réécrit avec elles.
const SITEMAP_START = '  <!-- pages générées par scripts/build-site-pages.mjs -->\n'
const SITEMAP_END = '  <!-- fin des pages générées -->\n'
const sitemapFile = path.join(site, 'sitemap.xml')
// Une copie Windows peut avoir des fins de ligne CRLF : on compare en LF.
const readLf = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const sitemap = readLf(sitemapFile)
const [before, rest] = sitemap.split(SITEMAP_START)
if (rest === undefined || !rest.includes(SITEMAP_END)) throw new Error('sitemap.xml : marqueurs des pages générées introuvables')
const generatedUrls = [...outputs.keys()].map((url) => `  <url><loc>${ORIGIN}${url}</loc><lastmod>${UPDATED}</lastmod></url>\n`).join('')
outputs.set('/sitemap.xml', before + SITEMAP_START + generatedUrls + SITEMAP_END + rest.split(SITEMAP_END)[1])

const fileOf = (url) => path.join(site, url.endsWith('/') ? `${url}index.html` : url)
const stale = []
let written = 0
for (const [url, html] of outputs) {
  const file = fileOf(url)
  const current = fs.existsSync(file) ? readLf(file) : null
  if (current === html) continue
  if (check) { stale.push(url); continue }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, html)
  written++
}

// Une page générée qui n'a plus de source (exercice retiré) est signalée.
for (const folder of ['exercices', 'en/exercises']) {
  const dir = path.join(site, folder)
  if (!fs.existsSync(dir)) continue
  for (const name of fs.readdirSync(dir)) {
    const url = `/${folder}/${name === 'index.html' ? '' : name}`
    if (!outputs.has(url)) stale.push(`${url} (sans source)`)
  }
}

if (stale.length) {
  console.error(`Pages du site à régénérer (node scripts/build-site-pages.mjs) :\n  ${stale.join('\n  ')}`)
  process.exit(1)
}
console.log(check ? `${outputs.size} fichiers à jour.` : `${written} fichier(s) réécrit(s) sur ${outputs.size}.`)
