/**
 * Pages « du MCD au SQL » et « du MCD à l'UML ». Chaque exemple est
 * calculé par l'application sur un exercice de la banque : le passage
 * montré est celui que Meriz fait, pas une version recopiée à la main.
 */
import { APP, L, associationTable, breadcrumbLd, document, esc, mldTableLines, modelView, shareLink, techArticleLd } from './layout.mjs'
import { sourceLink, sourcesNote } from './sources.mjs'

export const CONVERSION_PATHS = {
  sql: { fr: '/mcd-vers-sql.html', en: '/en/erd-to-sql.html' },
  uml: { fr: '/mcd-vers-uml.html', en: '/en/erd-to-uml.html' },
}

const find = (list, id) => {
  const exercise = list.find((ex) => ex.id === id)
  if (!exercise) throw new Error(`Exercice introuvable : ${id}`)
  return exercise
}

/** Le morceau du MCD qui concerne une règle : une association et ses entités, ou des entités seules. */
function fragment(mcd, { association, entities = [] }) {
  const kept = mcd.associations.filter((a) => a.name === association)
  const ids = new Set([...kept.flatMap((a) => a.legs.map((leg) => leg.entityId)), ...mcd.entities.filter((e) => entities.includes(e.name)).map((e) => e.id)])
  return {
    ...mcd,
    entities: mcd.entities.filter((e) => ids.has(e.id)),
    associations: kept,
    specializations: (mcd.specializations ?? []).filter((s) => ids.has(s.parentId)),
  }
}

function fragmentView(app, lang, mcd) {
  const view = modelView(app, lang, mcd)
  return `<div class="mz-ex-ents">
      ${view.entities}
      </div>${mcd.associations.length ? `
      ${associationTable(lang, view)}` : ''}${view.specializations}`
}

function tablesFor(app, mcd, names, strategy = 'subtype-tables') {
  return app.mld.mcdToMld(mcd, strategy).filter((table) => names.includes(table.name))
}

function sqlFor(app, tables, dialect) {
  return app.mpd.mpdToSql(app.mpd.buildMpd(tables, { dialect, overrides: {} }), dialect, { includeDrops: false })
}

/* ------------------------------------------------------------------ */
/* Du MCD au SQL                                                       */

const SQL_RULES = [
  {
    id: '01-club-de-sport', entities: ['Sport'], tables: ['Sport'], anchor: 'entite',
    fr: ['Une entité devient une table', "Chaque entité donne une table du même nom. Son identifiant devient la clé primaire, ses propriétés deviennent les colonnes. Les types conceptuels du MCD prennent ici un type SQL, choisi selon la base visée."],
    en: ['An entity becomes a table', 'Each entity gives a table with the same name. Its identifier becomes the primary key and its properties become columns. The conceptual types of the model get an SQL type here, chosen for the target database.'],
  },
  {
    id: '02-bibliotheque', association: 'publier', tables: ['Livre', 'Editeur'], anchor: 'patte-1-1',
    fr: ['Une patte (1,1) ou (0,1) : une clé étrangère', "Quand une patte a un maximum de 1, l'association ne fait pas de table. L'identifiant de l'autre entité entre comme clé étrangère dans la table de ce côté : un livre a un seul éditeur, donc Livre reçoit numeroEditeur. La colonne est NOT NULL quand le minimum vaut 1, facultative avec (0,1)."],
    en: ['A (1,1) or (0,1) leg: a foreign key', 'When a leg has a maximum of 1, the relationship does not get a table. The identifier of the other entity goes into the table on that side as a foreign key: a book has a single publisher, so Livre receives numeroEditeur. The column is NOT NULL when the minimum is 1, optional with (0,1).'],
  },
  {
    id: '01-club-de-sport', association: 'pratiquer', tables: ['pratiquer'], anchor: 'jonction',
    fr: ['Deux maximums à n : une table de jonction', "Un adhérent pratique plusieurs sports, un sport a plusieurs pratiquants. L'association devient une table à part. Sa clé primaire réunit les identifiants des deux entités, et chacun est aussi une clé étrangère."],
    en: ['Two maximums of n: a junction table', 'A member plays several sports and a sport has several players. The relationship becomes a table of its own. Its primary key combines the identifiers of both entities, and each one is also a foreign key.'],
  },
  {
    id: '03-bulletin-de-notes', association: 'obtenir', tables: ['obtenir'], anchor: 'attribut',
    fr: ["Les attributs d'une association la suivent", "La note n'appartient ni à l'élève ni à la matière, mais au couple des deux. Elle devient une colonne de la table de jonction. Si l'association se réduit à une clé étrangère, ses attributs vont dans la même table que la clé."],
    en: ['Relationship attributes go with it', 'The mark belongs neither to the pupil nor to the subject, but to the pair. It becomes a column of the junction table. When the relationship turns into a foreign key, its attributes go into the same table as the key.'],
  },
  {
    id: '07-entreprise', association: 'encadrer', tables: ['Employe'], anchor: 'reflexive',
    fr: ['Une association réflexive : le rôle nomme la colonne', "Un employé a au plus un chef, qui est un employé. La règle de la patte (0,1) s'applique, dans la même table. Le rôle de la patte préfixe la colonne pour la distinguer de l'identifiant : chef_matricule."],
    en: ['A recursive relationship: the role names the column', 'An employee has at most one manager, who is an employee. The (0,1) leg rule applies, inside the same table. The leg role prefixes the column so it differs from the identifier: chef_matricule.'],
  },
  {
    id: '10-emploi-du-temps', association: 'enseigner', tables: ['enseigner'], anchor: 'ternaire',
    fr: ['Une association ternaire, et sa CIF', "Une association à trois pattes devient une table de jonction. La CIF dit que la classe et la matière suffisent à trouver l'enseignant : elles seules forment la clé primaire. L'enseignant reste une clé étrangère obligatoire, hors de la clé."],
    en: ['A ternary relationship and its CIF', 'A three-legged relationship becomes a junction table. The functional integrity constraint (CIF) says that class and subject are enough to find the teacher: they alone make the primary key. The teacher stays a mandatory foreign key outside the key.'],
  },
  {
    id: '09-hotel', association: 'comporter', tables: ['Hotel', 'Chambre'], anchor: 'relative',
    fr: ['Une identification relative : une clé composée', "Les chambres sont numérotées dans chaque hôtel. La patte marquée (R) place l'identifiant de l'hôtel en tête de la clé primaire de Chambre, suivi du numéro de chambre. La chambre 12 de l'hôtel 3 et celle de l'hôtel 5 sont deux lignes distinctes."],
    en: ['Relative identification: a composite key', 'Rooms are numbered within each hotel. The leg marked (R) puts the hotel identifier first in the primary key of Chambre, followed by the room number. Room 12 of hotel 3 and room 12 of hotel 5 are two separate rows.'],
  },
]

const STRATEGIES = {
  fr: { 'subtype-tables': ['Une table par fille, clé héritée', 'Le choix par défaut. Chaque fille garde sa table, et sa clé primaire est celle de la mère, qui est aussi une clé étrangère.'], 'single-table': ['Une table unique, avec discriminant', 'Les filles rejoignent la table de la mère. Une colonne dit de quel type est chaque ligne, et les colonnes des filles deviennent facultatives.'], 'push-down': ['Attributs de la mère poussés dans les filles', "La mère n'a plus de table. Ses attributs et ses associations sont recopiés dans chaque fille."] },
  en: { 'subtype-tables': ['One table per child, inherited key', 'The default. Each child keeps its table, and its primary key is the parent key, which is also a foreign key.'], 'single-table': ['A single table with a discriminator', 'The children join the parent table. One column says which type each row is, and the child columns become optional.'], 'push-down': ['Parent attributes pushed into the children', 'The parent has no table. Its attributes and relationships are copied into each child.'] },
}

/* ------------------------------------------------------------------ */
/* Conventions du modèle                                               */

/**
 * Le modèle d'un cours venu d'UML ou d'un framework : `id` et une date de
 * création dans chaque entité. Un client passe des commandes, une
 * commande contient des produits. Le même modèle sert en Merise classique
 * (refusé à la validation) et en style Souple.
 */
const SHOP = {
  fr: {
    name: 'Boutique (conventions souples)', places: 'passer', contains: 'contenir', quantity: 'quantite',
    entities: [
      ['client', 'Client', [['id', 'entier'], ['nom', 'texte', 50], ['dateCreation', 'datetime']]],
      ['commande', 'Commande', [['id', 'entier'], ['dateCreation', 'datetime']]],
      ['produit', 'Produit', [['id', 'entier'], ['libelle', 'texte', 80], ['prix', 'decimal']]],
    ],
  },
  en: {
    name: 'Shop (flexible conventions)', places: 'places', contains: 'contains', quantity: 'quantity',
    entities: [
      ['client', 'Customer', [['id', 'entier'], ['name', 'texte', 50], ['createdAt', 'datetime']]],
      ['commande', 'Order', [['id', 'entier'], ['createdAt', 'datetime']]],
      ['produit', 'Product', [['id', 'entier'], ['label', 'texte', 80], ['price', 'decimal']]],
    ],
  },
}

export function shopModel(lang, conventions) {
  const shop = SHOP[lang]
  const properties = []
  const entities = shop.entities.map(([id, name, attributes]) => ({
    id, name,
    attributes: attributes.map(([attribute, type, size], i) => {
      const propertyId = `${id}-${attribute}`
      properties.push({ id: propertyId, name: attribute, type, ...(size ? { size } : {}) })
      return { propertyId, isIdentifier: i === 0 }
    }),
  }))
  properties.push({ id: 'quantite', name: shop.quantity, type: 'entier' })
  const mcd = {
    properties, entities,
    associations: [
      { id: 'passer', name: shop.places, attributes: [], legs: [
        { id: 'passer-client', entityId: 'client', cardinality: { min: 0, max: 'n' } },
        { id: 'passer-commande', entityId: 'commande', cardinality: { min: 1, max: 1 } },
      ] },
      { id: 'contenir', name: shop.contains, attributes: [{ propertyId: 'quantite', isIdentifier: false }], legs: [
        { id: 'contenir-commande', entityId: 'commande', cardinality: { min: 1, max: 'n' } },
        { id: 'contenir-produit', entityId: 'produit', cardinality: { min: 0, max: 'n' } },
      ] },
    ],
    ...(conventions ? { conventions } : {}),
  }
  const layout = { client: { x: 40, y: 80 }, passer: { x: 330, y: 110 }, commande: { x: 560, y: 80 }, contenir: { x: 850, y: 110 }, produit: { x: 1080, y: 80 } }
  return { mcd, layout }
}

function conventionsSection(app, lang) {
  const fr = lang === 'fr'
  const flexible = { sharedAttributeNames: true, customTableNames: true, pluralTables: lang, foreignKeyFormat: 'entity_key', singularKeys: true, tableCase: 'snake', revision: 2 }
  const classic = shopModel(lang)
  const relaxed = shopModel(lang, flexible)
  // Les messages de validation sont traduits par le runtime de l'appli.
  app.runtime.setLanguage(lang)
  const errors = [...new Set(app.validate.validationErrors(app.validate.validate(classic.mcd)).map((problem) => problem.message))]
  app.runtime.setLanguage('fr')
  const tables = app.mld.mcdToMld(relaxed.mcd)
  const link = shareLink(lang, app.persistence.serializeModel({ ...relaxed, umlLayout: {} }, app.mpd.DEFAULT_MPD_SETTINGS, SHOP[lang].name))
  const view = modelView(app, lang, classic.mcd)
  const laravel = sourceLink('laravelEloquent', lang, fr ? 'Laravel, par exemple, attend une clé nommée id et une table au pluriel' : 'Laravel, for one, expects a key named id and a plural table name')
  const t = fr
    ? {
      h2: 'Conventions du modèle : id partout, tables au pluriel, clés en client_id',
      intro: [
        "En Merise, une propriété porte un nom unique dans tout le dictionnaire. On écrit numeroClient et numeroCommande, jamais deux fois id : le nom dit à lui seul d'où vient la donnée, et la clé étrangère garde ce nom dans l'autre table. C'est la règle que Meriz applique par défaut.",
        `D'autres cours partent d'UML ou d'un framework web. ${laravel} pour chaque modèle. Un professeur qui enseigne ainsi n'a pas à changer sa méthode pour utiliser Meriz : les conventions du modèle se règlent pour chaque document, dans le panneau de droite, quand rien n'est sélectionné.`,
      ],
      classic: 'Le même modèle en Merise classique',
      classicText: 'Un client passe des commandes, une commande contient des produits. Chaque entité a son id, et deux d’entre elles une dateCreation.',
      refused: 'La validation refuse ces noms en double, et indique où lever la règle :',
      flexible: 'Le même modèle en style Souple',
      flexibleText: 'Le style Souple active les règles ci-dessous. Chacune peut aussi être choisie seule, et d’autres réglages s’y ajoutent.',
      rules: [
        "<strong>Noms d'attributs partagés.</strong> Le même nom dans plusieurs entités, jamais deux fois dans la même. Chaque id reste une propriété à part dans le dictionnaire, et une propriété est toujours placée une seule fois.",
        "<strong>Nom de table au choix.</strong> Un champ « Nom de la table » s'ajoute à la fiche de chaque entité et association. Le nom saisi passe avant toute autre règle.",
        '<strong>Tables au pluriel.</strong> Selon la règle française (client → clients, journal → journaux) ou anglaise (customer → customers, category → categories). Les tables nées d’une association gardent leur nom.',
        '<strong>Noms des tables en minuscules.</strong> Commandes devient commandes. Les majuscules (COMMANDES) et le PascalCase existent aussi, comme un préfixe (tbl_) et un nom de table de jonction tiré de ses entités.',
        '<strong>Clés étrangères au format client_id.</strong> La clé prend le nom de l’entité visée au singulier, puis son identifiant. Selon les habitudes, id_client, clientId ou ClientId se choisissent dans la même liste, et un nom mal mis au singulier se corrige dans la fiche de l’entité.',
      ],
      mld: 'Au MLD',
      prefix: "Chaque clé étrangère dit d'où elle vient : client_id dans commandes, commande_id et produit_id dans contenir. Aucune colonne ne se répète dans une table, et un framework comme Laravel ou Yii devine les relations à partir de ces noms.",
      sql: 'En SQL (MySQL)',
      after: "Le fichier garde ses conventions : un élève qui ouvre le sujet retrouve les mêmes règles, et la co-édition les partage, avec un historique de chaque changement. Un fichier sans convention s'ouvre en Merise classique, comme avant. D'autres réglages s'ajoutent au style choisi : la notation du MLD avec les étiquettes PK et FK, plus répandue hors de France, ou l'écriture des colonnes. « Mon réglage » garde vos conventions pour les retrouver dans chaque nouveau document, et un devoir peut imposer les siennes à toute la classe. La génération Laravel et Symfony garde des classes au singulier et reprend le nom des tables.",
      open: 'Ouvrir ce modèle en style Souple',
    }
    : {
      h2: 'Model conventions: id everywhere, plural tables, keys like customer_id',
      intro: [
        'In Merise, a property has a unique name across the whole data dictionary. You write numeroClient and numeroCommande, never id twice: the name alone says where the data comes from, and the foreign key keeps that name in the other table. Meriz applies this rule by default.',
        `Other courses start from UML or a web framework. ${laravel} for each model. A teacher who works this way does not have to change their method to use Meriz: model conventions are set per document, in the right-hand panel, with nothing selected.`,
      ],
      classic: 'The same model in Classic Merise',
      classicText: 'A customer places orders, an order contains products. Each entity has its id, and two of them a createdAt.',
      refused: 'Validation refuses these duplicate names, and says where to lift the rule:',
      flexible: 'The same model in the Flexible style',
      flexibleText: 'The Flexible style turns on the rules below. Each one can also be chosen on its own, and more settings can be added.',
      rules: [
        '<strong>Shared attribute names.</strong> The same name in several entities, never twice in the same one. Each id stays a separate property in the dictionary, and a property is still placed only once.',
        '<strong>Custom table names.</strong> A “Table name” field appears on every entity and relationship. The name you type wins over every other rule.',
        '<strong>Plural table names.</strong> Following the English rule (customer → customers, category → categories, box → boxes) or the French one (client → clients). Tables that come from a relationship keep their name.',
        '<strong>Lowercase table names.</strong> Orders becomes orders. Uppercase (ORDERS) and PascalCase are there too, as well as a prefix (tbl_) and junction tables named after their entities.',
        '<strong>Foreign keys like customer_id.</strong> The key takes the singular name of the entity it points to, then its identifier. Depending on your habits, id_customer, customerId or CustomerId are in the same list, and a name put in the singular the wrong way is fixed in the entity panel.',
      ],
      mld: 'In the relational model',
      prefix: 'Each foreign key says where it comes from: customer_id in orders, order_id and product_id in contains. No column is repeated within a table, and a framework like Laravel or Yii infers relationships from these names.',
      sql: 'In SQL (MySQL)',
      after: 'The file keeps its conventions: a student who opens the assignment gets the same rules, and co-editing shares them, with a history of every change. A file without conventions opens in Classic Merise, as before. More settings add to the chosen style: the relational model notation with PK and FK labels, more common outside France, or the column name style. “My settings” keeps your conventions for every new document, and an assignment can enforce its own on the whole class. Laravel and Symfony code generation keeps singular class names and uses the table names.',
      open: 'Open this model in the Flexible style',
    }
  return `
  <section style="margin-top:48px" aria-labelledby="conventions"><h2 class="mz-h2" id="conventions">${t.h2}</h2>
    ${t.intro.map((text) => `<p class="mz-ex-text">${text}</p>`).join('\n    ')}
    <article class="mz-ex-rule">
      <h3 class="mz-h3">${t.classic}</h3>
      <p class="mz-ex-text">${t.classicText}</p>
      <div class="mz-ex-ents">
      ${view.entities}
      </div>
      ${associationTable(lang, view)}
      <p class="mz-ex-text">${t.refused}</p>
      <ul class="mz-ex-pitfalls">
        ${errors.map((message) => `<li>${esc(message)}</li>`).join('\n        ')}
      </ul>
    </article>
    <article class="mz-ex-rule">
      <h3 class="mz-h3">${t.flexible}</h3>
      <p class="mz-ex-text">${t.flexibleText}</p>
      <ul class="mz-ex-pitfalls">
        ${t.rules.map((rule) => `<li>${rule}</li>`).join('\n        ')}
      </ul>
      <h4 class="mz-ex-h4">${t.mld}</h4>
      <p class="mz-pre mz-ex-mld">${mldTableLines(tables)}</p>
      <p class="mz-ex-text">${t.prefix}</p>
      <h4 class="mz-ex-h4">${t.sql}</h4>
      <pre class="mz-pre mz-ex-sql" tabindex="0">${esc(sqlFor(app, tables, 'mysql'))}</pre>
      <p class="mz-ex-text">${t.after}</p>
      <div style="margin-top:24px"><a class="mz-btn mz-btn-p" href="${esc(link)}">${t.open}</a></div>
    </article>
  </section>`
}

export function erdToSqlPage(app, lang, list) {
  const fr = lang === 'fr'
  const tr = (text, values = []) => app.runtime.translate(text, values, lang)
  const path = CONVERSION_PATHS.sql[lang]
  const page = {
    path, fr: CONVERSION_PATHS.sql.fr, en: CONVERSION_PATHS.sql.en,
    title: fr ? 'Du MCD au SQL : les règles de passage, avec des exemples' : 'From ERD to SQL: the Merise mapping rules, with examples',
    description: fr
      ? 'Comment un MCD devient un MLD puis un script SQL, règle par règle : clés étrangères, tables de jonction, CIF, entité faible, héritage. MySQL et PostgreSQL.'
      : 'How a Merise conceptual model becomes a relational model and an SQL script, rule by rule: foreign keys, junction tables, CIF, weak entities, inheritance.',
    crumbs: [{ name: L[lang].home, path: fr ? '/' : '/en/' }, { name: fr ? 'Du MCD au SQL' : 'From ERD to SQL', path }],
  }
  page.jsonLd = [breadcrumbLd(page), techArticleLd(page, lang)]
  page.sources = sourcesNote(lang, ['pgConstraints', 'mysqlForeignKeys', 'pgTypes', 'laravelEloquent'])

  const t = fr
    ? { eyebrow: 'Passage au relationnel', h1: 'Du MCD au script SQL', lead: "Le MCD décrit les données et leurs liens, sans penser aux tables. Le passage au MLD applique quelques règles fixes, toujours les mêmes, puis le MPD donne à chaque colonne un type SQL. Voici ces règles, chacune sur un exercice corrigé, avec le résultat que Meriz produit.", rules: 'Les règles, une par une', inMcd: 'Dans le MCD', inMld: 'Au MLD', inSql: 'En SQL (MySQL)', from: 'Exemple tiré de l’exercice', inheritance: "L'héritage : trois façons de faire", inheritanceText: "Une spécialisation n'a pas de traduction unique. Meriz propose trois stratégies, choisies pour tout le document. Les voici sur l'exercice", types: 'Les types, de Merise à la base', typesText: "Le MCD ne connaît que sept types. Le MPD les traduit selon la base visée, et chaque colonne peut ensuite recevoir un autre type à la main. Un texte prend la taille de sa propriété, 255 caractères sans taille.", type: 'Type du MCD', full: 'Un script complet, dans les deux bases', fullText: "L'exercice Bibliothèque en entier. Les tables sont créées dans l'ordre de leurs dépendances, puis les clés étrangères sont ajoutées par ALTER TABLE.", open: 'Ouvrir cet exemple dans Meriz', limits: 'Ce que Meriz ne fait pas', limitsList: ['Deux bases seulement : MySQL et PostgreSQL. Pas d’Oracle, de SQL Server ni de SQLite.', 'Les index, les vues, les déclencheurs et les contraintes CHECK ne sont pas générés.', "La génération de code Laravel et Symfony crée les tables et les clés de l'héritage, mais pas de méthode de relation pour le lien « est un »."], other: 'Le chemin inverse, d’un script existant vers un MCD, est décrit dans', otherLink: 'voir un script SQL en schéma', practise: 'Pour vous entraîner, chaque', practiseLink: 'exercice corrigé', practiseEnd: 'donne son MLD et son SQL.' }
    : { eyebrow: 'Relational mapping', h1: 'From conceptual model to SQL script', lead: 'The conceptual model describes data and the links between them, without thinking about tables. Mapping it to the relational model applies a few fixed rules, always the same, then the physical model gives each column an SQL type. Here are those rules, each on a solved exercise, with the output Meriz produces.', rules: 'The rules, one by one', inMcd: 'In the conceptual model', inMld: 'In the relational model', inSql: 'In SQL (MySQL)', from: 'Example from the exercise', inheritance: 'Inheritance: three ways to map it', inheritanceText: 'A specialisation has no single translation. Meriz offers three strategies, chosen for the whole document. Here they are on the exercise', types: 'Types, from Merise to the database', typesText: 'The conceptual model knows only seven types. The physical model translates them for the target database, and each column can then be given another type by hand. A text takes the size of its property, 255 characters without one.', type: 'Conceptual type', full: 'A complete script, for both databases', fullText: 'The whole Library exercise. Tables are created in dependency order, then foreign keys are added with ALTER TABLE.', open: 'Open this example in Meriz', limits: 'What Meriz does not do', limitsList: ['Two databases only: MySQL and PostgreSQL. No Oracle, SQL Server or SQLite.', 'Indexes, views, triggers and CHECK constraints are not generated.', 'Laravel and Symfony code generation creates the inheritance tables and keys, but no relation method for the “is a” link.'], other: 'The reverse path, from an existing script to a conceptual model, is described in', otherLink: 'see a SQL script as a diagram', practise: 'To practise, each', practiseLink: 'solved exercise', practiseEnd: 'gives its relational model and SQL.' }

  const rules = SQL_RULES.map((rule, i) => {
    const ex = find(list, rule.id)
    const mcd = ex.parsed.state.mcd
    const part = fragment(mcd, rule)
    const tables = tablesFor(app, mcd, rule.tables)
    const [heading, text] = rule[lang]
    return `
    <article class="mz-ex-rule" aria-labelledby="regle-${rule.anchor}">
      <h3 class="mz-h3" id="regle-${rule.anchor}"><span class="mz-ex-rule-n">${i + 1}</span> ${esc(heading)}</h3>
      <p class="mz-ex-text">${esc(text)}</p>
      <p class="mz-small">${t.from} <a href="${ex.path}">${esc(ex.title)}</a>.</p>
      <h4 class="mz-ex-h4">${t.inMcd}</h4>
      ${fragmentView(app, lang, part)}
      <h4 class="mz-ex-h4">${t.inMld}</h4>
      <p class="mz-pre mz-ex-mld">${mldTableLines(tables)}</p>
      <h4 class="mz-ex-h4">${t.inSql}</h4>
      <pre class="mz-pre mz-ex-sql" tabindex="0">${esc(sqlFor(app, tables, 'mysql'))}</pre>
    </article>`
  }).join('\n')

  const hospital = find(list, '11-hopital')
  const hierarchy = ['Personnel', 'Medecin', 'Infirmier']
  const strategies = Object.entries(STRATEGIES[lang]).map(([strategy, [name, text]]) => `
      <div class="mz-ex-strategy">
        <h4 class="mz-ex-h4">${esc(name)}</h4>
        <p class="mz-ex-text">${esc(text)}</p>
        <p class="mz-pre mz-ex-mld">${mldTableLines(tablesFor(app, hospital.parsed.state.mcd, hierarchy, strategy))}</p>
      </div>`).join('')

  const types = app.mcd.ATTRIBUTE_TYPES.map((type) => `<tr><th scope="row">${esc(tr(type))}</th><td class="mz-mono">${esc(app.mpd.proposedSqlType(type, undefined, 'mysql'))}</td><td class="mz-mono">${esc(app.mpd.proposedSqlType(type, undefined, 'postgresql'))}</td></tr>`).join('\n        ')

  const library = find(list, '02-bibliotheque')
  const libraryTables = app.mld.mcdToMld(library.parsed.state.mcd)
  const link = shareLink(lang, app.persistence.serializeModel(library.parsed.state, library.parsed.mpdSettings ?? app.mpd.DEFAULT_MPD_SETTINGS, fr ? `${library.title} (corrigé)` : `${library.title} (solution)`))

  const main = `
  <div class="mz-eb" style="margin-top:24px"><span class="mz-eb-d"></span><span class="mz-eb-l"></span><span class="mz-eb-t">${t.eyebrow}</span></div>
  <h1 class="mz-h1" style="margin-top:18px">${t.h1}</h1>
  <p class="mz-lead" style="margin-top:20px">${t.lead}</p>

  <section style="margin-top:44px" aria-labelledby="regles"><h2 class="mz-h2" id="regles">${t.rules}</h2>
${rules}
  </section>

  <section style="margin-top:48px" aria-labelledby="heritage"><h2 class="mz-h2" id="heritage">${t.inheritance}</h2>
    <p class="mz-ex-text">${t.inheritanceText} <a href="${hospital.path}">${esc(hospital.title)}</a>.</p>
    ${fragmentView(app, lang, fragment(hospital.parsed.state.mcd, { entities: hierarchy }))}
${strategies}
  </section>

  <section style="margin-top:48px" aria-labelledby="types"><h2 class="mz-h2" id="types">${t.types}</h2>
    <p class="mz-ex-text">${t.typesText}</p>
    <div class="mz-ex-scroll" tabindex="0"><table class="mz-ex-table">
      <thead><tr><th scope="col">${t.type}</th><th scope="col">MySQL</th><th scope="col">PostgreSQL</th></tr></thead>
      <tbody>
        ${types}
      </tbody>
    </table></div>
  </section>

  <section style="margin-top:48px" aria-labelledby="complet"><h2 class="mz-h2" id="complet">${t.full}</h2>
    <p class="mz-ex-text">${t.fullText}</p>
    <h3 class="mz-h3" style="margin-top:20px">MySQL</h3>
    <pre class="mz-pre mz-ex-sql" tabindex="0">${esc(sqlFor(app, libraryTables, 'mysql'))}</pre>
    <h3 class="mz-h3" style="margin-top:20px">PostgreSQL</h3>
    <pre class="mz-pre mz-ex-sql" tabindex="0">${esc(sqlFor(app, libraryTables, 'postgresql'))}</pre>
    <div style="margin-top:24px"><a class="mz-btn mz-btn-p" href="${esc(link)}">${t.open}</a></div>
  </section>
${conventionsSection(app, lang)}

  <section style="margin-top:48px" aria-labelledby="limites"><h2 class="mz-h2" id="limites">${t.limits}</h2>
    <ul class="mz-ex-pitfalls">
      ${t.limitsList.map((item) => `<li>${esc(item)}</li>`).join('\n      ')}
    </ul>
    <p style="margin-top:24px">${t.other} <a href="${L[lang].sql}">${t.otherLink}</a>. ${t.practise} <a href="${L[lang].index}">${t.practiseLink}</a> ${t.practiseEnd}</p>
  </section>`
  return document(lang, page, main)
}

/* ------------------------------------------------------------------ */
/* Du MCD à l'UML                                                      */

function umlRelations(lang, diagram, names) {
  const className = new Map(diagram.classes.map((c) => [c.id, c.name]))
  const fr = lang === 'fr'
  const kind = { direct: fr ? 'trait simple' : 'plain line', point: fr ? 'trait par un point' : 'line through a point', diamond: fr ? 'losange n-aire' : 'n-ary diamond' }
  return diagram.associations.filter((a) => names.includes(a.name)).map((a) => {
    const ends = a.ends.map((end) => `<li>${esc(className.get(end.classId))}${end.role ? ` <span class="mz-muted">(${esc(end.role)})</span>` : ''} <span class="mz-card">${esc(end.multiplicity)}</span>${end.composite ? ` <span class="mz-card">composition</span>` : ''}</li>`).join('')
    const extra = a.associationClassId ? (fr ? 'classe-association ' : 'association class ') + esc(className.get(a.associationClassId)) : ''
    return `<tr><th scope="row" class="mz-mono">${esc(a.name)}</th><td><ul class="mz-ex-legs">${ends}</ul></td><td>${kind[a.hub]}${extra ? `<br>${extra}` : ''}</td></tr>`
  }).join('\n        ')
}

function umlClasses(app, lang, diagram, names) {
  const tr = (text) => app.runtime.translate(text, [], lang)
  return diagram.classes.filter((c) => names.includes(c.name)).map((c) => {
    const rows = c.attributes.map((attribute) => `<div class="mz-tbl-r"><span${attribute.isIdentifier ? ' class="mz-id"' : ''}>${esc(attribute.name)}</span><span>${esc(tr(attribute.type))}${attribute.isIdentifier ? ' {id}' : ''}</span></div>`).join('')
    return `<div class="mz-tbl"><div class="mz-tbl-h">${c.associationOf ? `<span class="mz-small">${lang === 'fr' ? 'classe-association' : 'association class'}</span> ` : ''}${esc(c.name)}</div>${rows}</div>`
  }).join('\n      ')
}

const UML_EXAMPLES = [
  { id: '12-universite', associations: ['inscrire', 'tutorer'], classes: ['Etudiant', 'Cours', 'inscrire'],
    fr: ['Classe d’association et rôles', "L'inscription porte la note finale : elle devient une classe-association rattachée au lien. Le tutorat relie un étudiant à un autre ; les rôles tuteur et tutoré passent aux bouts du lien."],
    en: ['Association class and roles', 'Enrolment carries the final mark: it becomes an association class attached to the link. Tutoring links one student to another; the tuteur and tutore roles go to the ends of the link.'] },
  { id: '09-hotel', associations: ['comporter'], classes: [],
    fr: ['Identification relative et composition', "Une chambre n'existe que dans son hôtel. La patte (R) devient une composition, losange plein du côté de l'hôtel."],
    en: ['Relative identification and composition', 'A room only exists within its hotel. The (R) leg becomes a composition, with the filled diamond on the hotel side.'] },
  { id: '10-emploi-du-temps', associations: ['enseigner'], classes: [],
    fr: ['Association ternaire et CIF', "Une association à trois pattes passe par un losange. Ses bouts valent *, sauf la cible de la CIF : une classe et une matière déterminent au plus un enseignant, d'où 0..1."],
    en: ['Ternary relationship and CIF', 'A three-legged relationship goes through a diamond. Its ends are *, except the CIF target: a class and a subject determine at most one teacher, hence 0..1.'] },
]

export function erdToUmlPage(app, lang, list) {
  const fr = lang === 'fr'
  const path = CONVERSION_PATHS.uml[lang]
  const page = {
    path, fr: CONVERSION_PATHS.uml.fr, en: CONVERSION_PATHS.uml.en,
    title: fr ? 'Du MCD au diagramme de classes UML : les correspondances' : 'From Merise ERD to UML class diagram: how each concept maps',
    description: fr
      ? 'Comment lire un MCD Merise en diagramme de classes UML : cardinalités et multiplicités, classe d’association, composition, généralisation, CIF. Exemples.'
      : 'How a Merise conceptual model reads as a UML class diagram: cardinalities and multiplicities, association classes, composition, generalisation, CIF.',
    crumbs: [{ name: L[lang].home, path: fr ? '/' : '/en/' }, { name: fr ? 'Du MCD à l’UML' : 'From ERD to UML', path }],
  }
  page.jsonLd = [breadcrumbLd(page), techArticleLd(page, lang)]
  page.sources = sourcesNote(lang, ['omgUml'])

  const cardinalities = [{ min: 0, max: 1 }, { min: 1, max: 1 }, { min: 0, max: 'n' }, { min: 1, max: 'n' }]
  const t = fr
    ? { eyebrow: 'Deux notations, un modèle', h1: 'Du MCD au diagramme de classes UML', lead: "Merise et UML décrivent les mêmes données avec deux notations. Une entité devient une classe, une association une relation, une spécialisation une généralisation. Le piège tient dans les cardinalités : elles ne s'écrivent pas du même côté. Les exemples ci-dessous sont produits par la vue UML de Meriz à partir des exercices corrigés.", map: 'Les correspondances', merise: 'Merise', uml: 'UML', card: 'Cardinalités et multiplicités', cardText: "En Merise, la cardinalité se lit depuis l'entité : la patte d'un livre dit à combien d'éditeurs un livre est lié. En UML, ce nombre s'écrit à l'autre bout, près de la classe Editeur. Les valeurs se traduisent ainsi :", cardinality: 'Cardinalité Merise', multiplicityHead: 'Multiplicité UML', examples: 'Sur les exercices', relation: 'Relation', ends: 'Bouts et multiplicités', drawn: 'Tracé', notes: 'Ce que la notation UML ne porte pas', where: 'Dans Meriz', whereList: ["Le diagramme de classes est l'onglet UML de l'interface Complet. Il est absent de l'interface Débutant.", 'Son contenu vient du MCD et suit chaque changement. Les classes s’y déplacent, et leur place est enregistrée avec le document.', "Il n'a pas encore d'export d'image propre : les exports PNG, SVG et PDF concernent le MCD."], sql: 'Pour le passage vers les tables, voyez', sqlLink: 'du MCD au SQL', conventions: 'Un cours qui part d’UML met souvent un attribut id dans chaque classe. Meriz l’accepte, au choix du document, avec les', conventionsLink: 'conventions du modèle' }
    : { eyebrow: 'Two notations, one model', h1: 'From conceptual model to UML class diagram', lead: 'Merise and UML describe the same data with two notations. An entity becomes a class, a relationship an association, a specialisation a generalisation. The trap is in the cardinalities: they are not written on the same side. The examples below are produced by the UML view of Meriz from the solved exercises.', map: 'How the concepts map', merise: 'Merise', uml: 'UML', card: 'Cardinalities and multiplicities', cardText: 'In Merise, a cardinality is read from the entity: the leg of a book says how many publishers a book is linked to. In UML, that number is written at the other end, next to the Editeur class. Values translate as follows:', cardinality: 'Merise cardinality', multiplicityHead: 'UML multiplicity', examples: 'On the exercises', relation: 'Association', ends: 'Ends and multiplicities', drawn: 'Drawn as', notes: 'What UML notation does not carry', where: 'In Meriz', whereList: ['The class diagram is the UML tab of the Complete interface. It is not in the Beginner interface.', 'Its content comes from the conceptual model and follows every change. Classes can be moved, and their positions are saved with the document.', 'It has no image export of its own yet: PNG, SVG and PDF exports cover the conceptual model.'], sql: 'For the mapping to tables, see', sqlLink: 'from ERD to SQL', conventions: 'A course that starts from UML often puts an id attribute in every class. Meriz accepts it, per document, with', conventionsLink: 'model conventions' }
  const mapping = fr
    ? [['Entité', 'Classe'], ['Propriété, identifiant', 'Attribut, identifiant marqué {id}'], ['Association binaire', 'Relation entre deux classes'], ["Association porteuse d'attributs", 'Relation et classe-association'], ['Rôle sur une patte', 'Nom du bout de relation'], ['Association n-aire', 'Relation par un losange'], ['Patte (R), identification relative', 'Composition, losange plein côté entité forte'], ['Spécialisation', 'Généralisation, avec {complete|incomplete, disjoint|overlapping}'], ['CIF', 'Multiplicité 0..1 sur la cible, sinon une note']]
    : [['Entity', 'Class'], ['Property, identifier', 'Attribute, identifier marked {id}'], ['Binary relationship', 'Association between two classes'], ['Relationship with attributes', 'Association and association class'], ['Role on a leg', 'Association end name'], ['N-ary relationship', 'Association through a diamond'], ['(R) leg, relative identification', 'Composition, filled diamond on the strong entity side'], ['Specialisation', 'Generalisation, with {complete|incomplete, disjoint|overlapping}'], ['CIF', '0..1 multiplicity on the target, otherwise a note']]

  app.runtime.setLanguage(lang)
  const notes = new Set()
  const examples = UML_EXAMPLES.map((example) => {
    const ex = find(list, example.id)
    const diagram = app.uml.mcdToUml(ex.parsed.state.mcd)
    diagram.notes.forEach((note) => notes.add(note))
    const [heading, text] = example[lang]
    const classes = example.classes.length ? `
      <div class="mz-ex-ents">
      ${umlClasses(app, lang, diagram, example.classes)}
      </div>` : ''
    return `
    <article class="mz-ex-rule">
      <h3 class="mz-h3">${esc(heading)}</h3>
      <p class="mz-ex-text">${esc(text)}</p>
      <p class="mz-small">${fr ? 'Exercice' : 'Exercise'} <a href="${ex.path}">${esc(ex.title)}</a>.</p>${classes}
      <div class="mz-ex-scroll" tabindex="0"><table class="mz-ex-table">
        <thead><tr><th scope="col">${t.relation}</th><th scope="col">${t.ends}</th><th scope="col">${t.drawn}</th></tr></thead>
        <tbody>
        ${umlRelations(lang, diagram, example.associations)}
        </tbody>
      </table></div>
    </article>`
  }).join('\n')
  const hospital = find(list, '11-hopital')
  const generalization = app.uml.mcdToUml(hospital.parsed.state.mcd).generalizations[0]
  app.runtime.setLanguage('fr')
  const names = new Map(hospital.parsed.state.mcd.entities.map((e) => [e.id, e.name]))
  const generalizationText = fr
    ? `Dans l'exercice <a href="${hospital.path}">${esc(hospital.title)}</a>, ${esc(generalization.childIds.map((id) => names.get(id)).join(' et '))} héritent de ${esc(names.get(generalization.parentId))}, avec la contrainte <span class="mz-ic">${esc(generalization.constraint)}</span> : un membre du personnel peut n'être ni l'un ni l'autre, et jamais les deux.`
    : `In the <a href="${hospital.path}">${esc(hospital.title)}</a> exercise, ${esc(generalization.childIds.map((id) => names.get(id)).join(' and '))} inherit from ${esc(names.get(generalization.parentId))}, with the constraint <span class="mz-ic">${esc(generalization.constraint)}</span>: a staff member can be neither, and never both.`

  const main = `
  <div class="mz-eb" style="margin-top:24px"><span class="mz-eb-d"></span><span class="mz-eb-l"></span><span class="mz-eb-t">${t.eyebrow}</span></div>
  <h1 class="mz-h1" style="margin-top:18px">${t.h1}</h1>
  <p class="mz-lead" style="margin-top:20px">${t.lead}</p>

  <section style="margin-top:44px" aria-labelledby="correspondances"><h2 class="mz-h2" id="correspondances">${t.map}</h2>
    <div class="mz-ex-scroll" tabindex="0"><table class="mz-ex-table">
      <thead><tr><th scope="col">${t.merise}</th><th scope="col">${t.uml}</th></tr></thead>
      <tbody>
      ${mapping.map(([a, b]) => `<tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join('\n      ')}
      </tbody>
    </table></div>
  </section>

  <section style="margin-top:48px" aria-labelledby="multiplicites"><h2 class="mz-h2" id="multiplicites">${t.card}</h2>
    <p class="mz-ex-text">${t.cardText}</p>
    <div class="mz-ex-scroll" tabindex="0"><table class="mz-ex-table">
      <thead><tr><th scope="col">${t.cardinality}</th><th scope="col">${t.multiplicityHead}</th></tr></thead>
      <tbody>
      ${cardinalities.map((c) => `<tr><th scope="row"><span class="mz-card">${c.min},${c.max}</span></th><td class="mz-mono">${esc(app.uml.multiplicity(c))}</td></tr>`).join('\n      ')}
      </tbody>
    </table></div>
  </section>

  <section style="margin-top:48px" aria-labelledby="exemples"><h2 class="mz-h2" id="exemples">${t.examples}</h2>
${examples}
    <article class="mz-ex-rule">
      <h3 class="mz-h3">${fr ? 'Spécialisation et généralisation' : 'Specialisation and generalisation'}</h3>
      <p class="mz-ex-text">${generalizationText}</p>
    </article>
  </section>

  <section style="margin-top:48px" aria-labelledby="notes"><h2 class="mz-h2" id="notes">${t.notes}</h2>
    <ul class="mz-ex-pitfalls">
      ${[...notes].map((note) => `<li>${esc(note)}</li>`).join('\n      ')}
    </ul>
  </section>

  <section style="margin-top:48px" aria-labelledby="dans-meriz"><h2 class="mz-h2" id="dans-meriz">${t.where}</h2>
    <ul class="mz-ex-pitfalls">
      ${t.whereList.map((item) => `<li>${esc(item)}</li>`).join('\n      ')}
    </ul>
    <p style="margin-top:24px">${t.conventions} <a href="${CONVERSION_PATHS.sql[lang]}#conventions">${t.conventionsLink}</a>.</p>
    <p style="margin-top:12px">${t.sql} <a href="${CONVERSION_PATHS.sql[lang]}">${t.sqlLink}</a>. <a href="${APP}?lang=${lang}">${fr ? 'Ouvrir Meriz' : 'Open Meriz'}</a>.</p>
  </section>`
  return document(lang, page, main)
}
