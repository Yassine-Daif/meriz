/**
 * Socle commun des pages générées : adresses, en-tête et pied copiés de
 * la page Merise, données structurées, rendu d'un modèle (entités,
 * associations, MLD, SQL). Chaque module de pages s'en sert.
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import lz from 'lz-string'

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const site = path.join(root, 'site')
export const ORIGIN = 'https://meriz.fr'
export const APP = 'https://app.meriz.fr/'
/** Date affichée et inscrite au sitemap : celle du dernier changement de contenu. */
export const UPDATED = '2026-11-30'
/**
 * Pages générées dont le contenu a changé après UPDATED : leur propre date,
 * affichée, inscrite au JSON-LD et au sitemap. Les autres gardent UPDATED.
 */
const PAGE_UPDATED = {
  '/annoncer.html': '2026-12-15', '/en/advertise.html': '2026-12-15',
  '/sqlite-pour-debuter.html': '2026-12-16', '/en/sqlite-for-beginners.html': '2026-12-16',
  '/mcd-vers-sql.html': '2026-12-16', '/en/erd-to-sql.html': '2026-12-16',
  '/professeurs.html': '2026-12-16', '/en/teachers.html': '2026-12-16',
  '/sources.html': '2026-12-16', '/en/sources.html': '2026-12-16',
  '/mcd-vers-uml.html': '2026-12-14', '/en/erd-to-uml.html': '2026-12-14',
}
/** Date de dernière modification d'une page générée, d'après son chemin. */
export const updatedOf = (path) => PAGE_UPDATED[path] ?? UPDATED
const updatedOn = (locale, day) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** Ligne « Mis à jour le » d'une page qui a sa propre date (page.updated). */
const updatedLine = (lang, day) => lang === 'fr'
  ? `Mis à jour le ${updatedOn('fr-FR', day)}, par Yassine Daif.`
  : `Updated on ${updatedOn('en-GB', day)}, by Yassine Daif.`

export const L = {
  fr: {
    locale: 'fr_FR', home: 'Accueil', index: '/exercices/', indexName: 'Exercices corrigés',
    sql: '/sql-vers-mcd.html', merise: '/merise.html', author: 'Yassine Daif',
    breadcrumb: "Fil d'Ariane",
  },
  en: {
    locale: 'en_GB', home: 'Home', index: '/en/exercises/', indexName: 'Solved exercises',
    sql: '/en/sql-to-diagram.html', merise: '/en/merise.html', author: 'Yassine Daif',
    breadcrumb: 'Breadcrumb',
  },
}

/* ------------------------------------------------------------------ */
/* Outils                                                              */

export const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// En LF, pour qu'une copie Windows (CRLF) donne le même hash que le CI.
const hash = (file) => createHash('sha256').update(fs.readFileSync(path.join(site, file), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 12)
export const slugify = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Lien de partage de l'application (même format que src/lib/shareLink.ts). */
export function shareLink(lang, serialized) {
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

/** Pages « Soutenir » et « Annoncer », sans emplacement sponsorisé. */
export const NO_ADS = {
  support: { fr: '/soutenir.html', en: '/en/support.html' },
  advertise: { fr: '/annoncer.html', en: '/en/advertise.html' },
}

const AD_TEXT = {
  fr: { label: 'Sponsor', hide: 'Masquer les publicités', hideAt: `${NO_ADS.support.fr}#masquer-les-pubs`, text: 'Votre annonce ici, vue par les étudiants, enseignants et développeurs qui conçoivent des bases de données et des applications web.', link: 'Annoncer sur Meriz' },
  en: { label: 'Sponsor', hide: 'Hide ads', hideAt: `${NO_ADS.support.en}#hide-ads`, text: 'Your ad here, seen by students, teachers and developers who design databases and web applications.', link: 'Advertise on Meriz' },
}

/**
 * L'emplacement sponsorisé, une seule source pour les pages générées et
 * celles écrites à la main. Le petit script en tête retire l'emplacement
 * avant qu'il ne s'affiche si le cookie meriz_sans_pub est encore valable
 * (posé par l'appli après un don). annonce.js remplace ensuite le texte
 * par défaut par l'annonce du moment, s'il y en a une.
 */
export function adSlot(lang) {
  const t = AD_TEXT[lang]
  return `<script>(function(){var p=document.cookie.match(/(?:^|; )meriz_sans_pub=(\\d+)/);if(p&&Number(p[1])>Date.now())document.documentElement.classList.add('sans-pub')})()</script>
  <aside class="mz-sp" data-sponsor aria-label="${t.label}">
    <div class="mz-sp-h"><span class="mz-sp-tag" aria-hidden="true">${t.label}</span><a class="mz-sp-hide" href="${t.hideAt}">${t.hide}</a></div>
    <div class="mz-sp-b" data-sponsor-body><p>${t.text} <a href="${NO_ADS.advertise[lang]}">${t.link}</a></p></div>
  </aside>
  <script src="/annonce.js?v=${hash('annonce.js')}" defer></script>`
}

/** Place l'emplacement après la première section du contenu, ou à la fin. */
function withAd(lang, page, main) {
  if (page.noAds) return main
  const slot = `\n  ${adSlot(lang)}`
  const end = main.indexOf('</section>')
  return end === -1 ? main + slot : main.slice(0, end + 10) + slot + main.slice(end + 10)
}

export function document(lang, page, main) {
  const { header, footer } = chrome(lang)
  main = withAd(lang, page, main)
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
${main}${page.sources ? `
  ${page.sources}` : ''}
  <p class="mz-small" style="margin-top:${page.sources ? 12 : 40}px">${updatedLine(lang, page.updated ?? updatedOf(page.path))}</p>
</main>

${footer}

    <script src="/site.js?v=${hash('site.js')}" defer></script>${(page.scripts ?? []).map((file) => `
    <script src="/${file}?v=${hash(file)}" defer></script>`).join('')}
  </body>
</html>
`
}

export function breadcrumbLd(page) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: page.crumbs.map((crumb, i) => ({ '@type': 'ListItem', position: i + 1, name: crumb.name, item: `${ORIGIN}${crumb.path}` })),
  }
}

/* ------------------------------------------------------------------ */
/* Rendu d'un modèle                                                   */

export function modelView(app, lang, mcd) {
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

export function mldLines(app, mcd) {
  return mldTableLines(app.mld.mcdToMld(mcd))
}

/** Tables du MLD en notation relationnelle : clé soulignée, # devant une clé étrangère. */
export function mldTableLines(tables) {
  return tables.map((table) => {
    const columns = table.columns.map((column) => {
      const name = `${column.references ? '#' : ''}${esc(column.name)}`
      return column.isPrimaryKey ? `<span class="mz-id">${name}</span>` : name
    }).join(', ')
    return `<span class="mz-kw">${esc(table.name)}</span> (${columns})`
  }).join('<br>')
}

export function sqlScript(app, mcd) {
  const tables = app.mpd.buildMpd(app.mld.mcdToMld(mcd), app.mpd.DEFAULT_MPD_SETTINGS)
  return app.mpd.mpdToSql(tables, 'mysql', { includeDrops: false })
}

const associationHead = { fr: ['Association', 'Pattes et cardinalités', 'Attributs et contraintes'], en: ['Relationship', 'Legs and cardinalities', 'Attributes and constraints'] }

/** Tableau des associations d'un modèle rendu par modelView. */
export function associationTable(lang, view) {
  const [a, b, c] = associationHead[lang]
  return `<div class="mz-ex-scroll" tabindex="0"><table class="mz-ex-table">
        <thead><tr><th scope="col">${a}</th><th scope="col">${b}</th><th scope="col">${c}</th></tr></thead>
        <tbody>
        ${view.associations}
        </tbody>
      </table></div>`
}

/** Article technique : en-tête, auteur et date communs aux pages de méthode. */
export function techArticleLd(page, lang) {
  return {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: page.title,
    description: page.description,
    inLanguage: lang,
    dateModified: page.updated ?? updatedOf(page.path),
    author: { '@type': 'Person', name: L[lang].author },
    publisher: { '@type': 'Organization', name: 'Meriz', url: `${ORIGIN}/` },
    mainEntityOfPage: `${ORIGIN}${page.path}`,
  }
}

export function solutionBlock(app, lang, mcd, headingLevel = 'h3', withTables = true) {
  const view = modelView(app, lang, mcd)
  const t = lang === 'fr'
    ? { entities: 'Les entités', associations: 'Les associations', inheritance: "L'héritage", mld: 'Le modèle relationnel', sql: 'Le script SQL (MySQL)', legend: 'Souligné : identifiant ou clé primaire. # : clé étrangère.' }
    : { entities: 'Entities', associations: 'Relationships', inheritance: 'Inheritance', mld: 'Relational model', sql: 'SQL script (MySQL)', legend: 'Underlined: identifier or primary key. #: foreign key.' }
  return `
      <${headingLevel} class="mz-h3">${t.entities}</${headingLevel}>
      <div class="mz-ex-ents">
      ${view.entities}
      </div>
      <${headingLevel} class="mz-h3">${t.associations}</${headingLevel}>
      ${associationTable(lang, view)}${view.specializations ? `
      <${headingLevel} class="mz-h3">${t.inheritance}</${headingLevel}>
      ${view.specializations}` : ''}${withTables ? `
      <${headingLevel} class="mz-h3">${t.mld}</${headingLevel}>
      <p class="mz-pre mz-ex-mld">${mldLines(app, mcd)}</p>
      <p class="mz-small">${t.legend}</p>
      <${headingLevel} class="mz-h3">${t.sql}</${headingLevel}>
      <pre class="mz-pre mz-ex-sql" tabindex="0">${esc(sqlScript(app, mcd))}</pre>` : ''}`
}
