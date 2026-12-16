/**
 * SQLite pour débuter : une base dans un fichier, rien à installer. Le
 * tableau des types et le script d'exemple sont calculés par
 * l'application (proposedSqlType, mpdToSql) : la page dit ce que Meriz
 * fait vraiment.
 */
import { APP, L, breadcrumbLd, document, esc, techArticleLd } from './layout.mjs'
import { CONVERSION_PATHS, shopModel } from './conversions.mjs'
import { sourceLink, sourcesNote } from './sources.mjs'

export const SQLITE_PATH = { fr: '/sqlite-pour-debuter.html', en: '/en/sqlite-for-beginners.html' }

const TYPES = ['texte', 'entier', 'decimal', 'booleen', 'date', 'datetime', 'heure']
const TYPE_NAMES = {
  fr: { texte: 'texte', entier: 'entier', decimal: 'décimal', booleen: 'booléen', date: 'date', datetime: 'date et heure', heure: 'heure' },
  en: { texte: 'text', entier: 'integer', decimal: 'decimal', booleen: 'boolean', date: 'date', datetime: 'date and time', heure: 'time' },
}

const section = (id, title, body, first = false) => `
  <section style="margin-top:${first ? 44 : 48}px" aria-labelledby="${id}"><h2 class="mz-h2" id="${id}">${title}</h2>
    ${body}
  </section>`

export function sqlitePage(app, lang) {
  const fr = lang === 'fr'
  const path = SQLITE_PATH[lang]
  const page = {
    path, fr: SQLITE_PATH.fr, en: SQLITE_PATH.en,
    title: fr ? 'SQLite pour débuter : du MCD à une base, sans rien installer' : 'SQLite for beginners: from a data model to a database, nothing to install',
    description: fr
      ? 'Une base SQLite tient dans un fichier. Meriz écrit le script SQLite de votre MCD et télécharge la base prête à ouvrir. Types, clés étrangères et pièges.'
      : 'An SQLite database fits in one file. Meriz writes the SQLite script of your model and downloads the database, ready to open. Types, foreign keys and pitfalls.',
    crumbs: [{ name: L[lang].home, path: fr ? '/' : '/en/' }, { name: fr ? 'SQLite pour débuter' : 'SQLite for beginners', path }],
  }
  page.jsonLd = [breadcrumbLd(page), techArticleLd(page, lang)]

  const types = TYPES.map((type) => `<tr><th scope="row">${TYPE_NAMES[lang][type]}</th><td class="mz-mono">${esc(app.mpd.proposedSqlType(type, 50, 'sqlite'))}</td><td class="mz-mono">${esc(app.mpd.proposedSqlType(type, 50, 'mysql'))}</td></tr>`).join('\n      ')
  const shop = shopModel(lang, { sharedAttributeNames: true, customTableNames: true, pluralTables: lang, foreignKeyFormat: 'entity_key', singularKeys: true, tableCase: 'snake', revision: 2 })
  const settings = { dialect: 'sqlite', overrides: {} }
  const script = app.mpd.mpdToSql(app.mpd.buildMpd(app.mld.mcdToMld(shop.mcd), settings), 'sqlite', { includeDrops: false })

  const datatypes = sourceLink('sqliteTypes', lang, fr ? 'cinq familles de types' : 'five type families')
  const foreignKeys = sourceLink('sqliteForeignKeys', lang, fr ? 'éteintes par défaut' : 'off by default')
  const autoinc = sourceLink('sqliteAutoincrement', lang, fr ? 'empêche seulement de réutiliser un numéro supprimé' : 'only prevents a deleted number from being reused')
  const browser = sourceLink('sqlitebrowser', lang, 'DB Browser for SQLite')

  const main = fr ? `
  <h1 class="mz-h1" style="margin-top:24px">SQLite pour débuter</h1>
  <p class="mz-lead" style="margin-top:20px">Une base SQLite tient dans un seul fichier. Pas de serveur à installer ni à démarrer : on ouvre le fichier, on écrit ses requêtes. C'est souvent par là que commencent les cours de bases de données, avant MySQL ou PostgreSQL. Meriz écrit le script SQLite de votre MCD et peut télécharger la base toute prête.</p>`
    + section('pourquoi', 'Pourquoi commencer par SQLite', `
    <ul class="mz-ex-pitfalls">
      <li><strong>Rien à installer.</strong> La base est un fichier .sqlite, qu'on copie, qu'on envoie, qu'on rend comme un devoir.</li>
      <li><strong>Le même SQL de base.</strong> CREATE TABLE, clés primaires et étrangères, SELECT avec jointures : ce qu'on apprend ici sert ensuite partout.</li>
      <li><strong>Ses limites.</strong> Pas de comptes ni de serveur partagé : SQLite sert à apprendre, aux applications sur un appareil et aux petits projets. Pour un site à plusieurs utilisateurs, on passe ensuite à MySQL ou PostgreSQL, dans Meriz aussi.</li>
    </ul>`, true)
    + section('etapes', 'Dans Meriz, en trois étapes', `
    <ol class="mz-ex-rules">
      <li>Dans la vue MPD, choisissez <strong>SQLite</strong> dans la liste des dialectes. Les types se mettent à jour d'eux-mêmes.</li>
      <li>La vue SQL montre le script SQLite. Il commence par <span class="mz-ic">PRAGMA foreign_keys = ON;</span> et écrit les clés étrangères dans chaque CREATE TABLE.</li>
      <li><strong>Télécharger la base .sqlite</strong> construit la base dans votre navigateur et l'enregistre. Ouvrez-la avec ${browser}, ou avec la commande <span class="mz-ic">sqlite3 schema.sqlite</span>.</li>
    </ol>
    <div style="margin-top:24px"><a class="mz-btn mz-btn-p" href="${APP}?lang=fr">Ouvrir Meriz</a></div>`)
    + section('types', 'Les types', `
    <p class="mz-ex-text">SQLite range les valeurs en ${datatypes} seulement. Une date s'écrit en texte, au format AAAA-MM-JJ, et un booléen en 0 ou 1. Le MCD, lui, garde son type : seul le type SQL change.</p>
    <div class="mz-ex-scroll" tabindex="0"><table class="mz-ex-table">
      <thead><tr><th scope="col">Type du MCD</th><th scope="col">SQLite</th><th scope="col">MySQL, pour comparer</th></tr></thead>
      <tbody>
      ${types}
      </tbody>
    </table></div>`)
    + section('exemple', 'Un exemple', `
    <p class="mz-ex-text">Un client passe des commandes, une commande contient des produits. Le script vient de Meriz, en style Souple (tables au pluriel, clés en client_id) :</p>
    <pre class="mz-pre mz-ex-sql" tabindex="0">${esc(script)}</pre>`)
    + section('pieges', 'Trois pièges', `
    <ul class="mz-ex-pitfalls">
      <li><strong>Les clés étrangères sont ${foreignKeys}.</strong> Sans <span class="mz-ic">PRAGMA foreign_keys = ON;</span> à chaque connexion, SQLite accepte une commande qui pointe vers un client qui n'existe pas. Le script de Meriz commence par cette ligne ; dans DB Browser, vérifiez qu'elle est active.</li>
      <li><strong>Les dates sont du texte.</strong> Écrivez-les au format AAAA-MM-JJ, sinon les tris et les comparaisons se trompent.</li>
      <li><strong>AUTOINCREMENT n'est pas obligatoire.</strong> Une colonne INTEGER PRIMARY KEY se numérote déjà toute seule ; AUTOINCREMENT ${autoinc}. Meriz l'écrit pour qu'il se lise comme l'AUTO_INCREMENT de MySQL.</li>
    </ul>
    <p style="margin-top:24px">Les règles de passage du MCD au SQL sont détaillées dans <a href="${CONVERSION_PATHS.sql.fr}">du MCD au SQL</a>. Pour s'entraîner, voyez les <a href="${L.fr.index}">exercices corrigés</a>.</p>`)
    : `
  <h1 class="mz-h1" style="margin-top:24px">SQLite for beginners</h1>
  <p class="mz-lead" style="margin-top:20px">An SQLite database fits in a single file. No server to install or start: you open the file and write your queries. Database courses often start here, before MySQL or PostgreSQL. Meriz writes the SQLite script of your model and can download the database, ready to use.</p>`
    + section('why', 'Why start with SQLite', `
    <ul class="mz-ex-pitfalls">
      <li><strong>Nothing to install.</strong> The database is a .sqlite file that you copy, send or hand in like homework.</li>
      <li><strong>The same core SQL.</strong> CREATE TABLE, primary and foreign keys, SELECT with joins: what you learn here works everywhere.</li>
      <li><strong>Its limits.</strong> No accounts and no shared server: SQLite is for learning, apps on one device and small projects. For a website with many users, you move on to MySQL or PostgreSQL, in Meriz too.</li>
    </ul>`, true)
    + section('steps', 'In Meriz, in three steps', `
    <ol class="mz-ex-rules">
      <li>In the physical model view, choose <strong>SQLite</strong> in the list of dialects. The types update on their own.</li>
      <li>The SQL view shows the SQLite script. It starts with <span class="mz-ic">PRAGMA foreign_keys = ON;</span> and writes the foreign keys inside each CREATE TABLE.</li>
      <li><strong>Download the .sqlite database</strong> builds the database in your browser and saves it. Open it with ${browser}, or with the command <span class="mz-ic">sqlite3 schema.sqlite</span>.</li>
    </ol>
    <div style="margin-top:24px"><a class="mz-btn mz-btn-p" href="${APP}?lang=en">Open Meriz</a></div>`)
    + section('types', 'Types', `
    <p class="mz-ex-text">SQLite stores values in ${datatypes} only. A date is written as text, in the YYYY-MM-DD format, and a boolean as 0 or 1. The data model keeps its own type: only the SQL type changes.</p>
    <div class="mz-ex-scroll" tabindex="0"><table class="mz-ex-table">
      <thead><tr><th scope="col">Model type</th><th scope="col">SQLite</th><th scope="col">MySQL, to compare</th></tr></thead>
      <tbody>
      ${types}
      </tbody>
    </table></div>`)
    + section('example', 'An example', `
    <p class="mz-ex-text">A customer places orders, an order contains products. The script comes from Meriz, in the Flexible style (plural tables, keys like customer_id):</p>
    <pre class="mz-pre mz-ex-sql" tabindex="0">${esc(script)}</pre>`)
    + section('pitfalls', 'Three pitfalls', `
    <ul class="mz-ex-pitfalls">
      <li><strong>Foreign keys are ${foreignKeys}.</strong> Without <span class="mz-ic">PRAGMA foreign_keys = ON;</span> on each connection, SQLite accepts an order that points to a customer that does not exist. The Meriz script starts with this line; in DB Browser, check that it is on.</li>
      <li><strong>Dates are text.</strong> Write them as YYYY-MM-DD, or sorting and comparisons go wrong.</li>
      <li><strong>AUTOINCREMENT is optional.</strong> An INTEGER PRIMARY KEY column already numbers itself; AUTOINCREMENT ${autoinc}. Meriz writes it so it reads like MySQL’s AUTO_INCREMENT.</li>
    </ul>
    <p style="margin-top:24px">The rules for turning a model into SQL are explained in <a href="${CONVERSION_PATHS.sql.en}">from ERD to SQL</a>. To practise, see the <a href="${L.en.index}">solved exercises</a>.</p>`)
  page.sources = sourcesNote(lang, ['sqliteTypes', 'sqliteForeignKeys', 'sqliteAutoincrement', 'sqlitebrowser'])
  return document(lang, page, main)
}
