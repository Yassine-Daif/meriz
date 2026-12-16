/**
 * Guides : cardinalités, normalisation, glossaire. Les exemples de modèle
 * sont construits ici puis passés aux fonctions de l'application : le MLD
 * montré et les messages de vérification sont ceux que Meriz produit.
 */
import { APP, L, ORIGIN, UPDATED, breadcrumbLd, document, esc, mldTableLines, shareLink, techArticleLd } from './layout.mjs'
import { CONVERSION_PATHS } from './conversions.mjs'
import { sourceUrl, sourcesNote } from './sources.mjs'

export const GUIDE_PATHS = {
  cardinalities: { fr: '/cardinalites-merise.html', en: '/en/merise-cardinalities.html' },
  normalization: { fr: '/normalisation-base-de-donnees.html', en: '/en/database-normalization.html' },
  glossary: { fr: '/glossaire-merise.html', en: '/en/merise-glossary.html' },
}

const home = (lang) => ({ name: L[lang].home, path: lang === 'fr' ? '/' : '/en/' })
const merise = (lang, anchor) => `${L[lang].merise}#${anchor}`

/* ------------------------------------------------------------------ */
/* Petits modèles                                                      */

/**
 * Un MCD à partir d'une description courte.
 * entities : [{ key, name, attrs: [[nom, type, identifiant?]] }]
 * associations : [{ name, legs: [[clé d'entité, min, max, rôle?]], attrs: [[nom, type]] }]
 */
function buildMcd({ entities, associations }) {
  const properties = []
  const property = (name, type) => {
    const id = `p-${properties.length + 1}`
    properties.push({ id, name, type })
    return id
  }
  const refs = (attrs) => attrs.map(([name, type, isIdentifier = false], order) => ({ order, propertyId: property(name, type), isIdentifier }))
  const ids = new Map()
  const builtEntities = entities.map((e) => {
    const id = `e-${e.key}`
    ids.set(e.key, id)
    return { id, name: e.name, attributes: refs(e.attrs) }
  })
  const builtAssociations = associations.map((a, i) => ({
    id: `a-${i + 1}`,
    name: a.name,
    attributes: refs(a.attrs ?? []).map((ref) => ({ ...ref, isIdentifier: false })),
    legs: a.legs.map(([key, min, max, role], j) => ({ id: `l-${i + 1}-${j + 1}`, entityId: ids.get(key), cardinality: { min, max }, ...(role ? { role } : {}) })),
  }))
  return { properties, entities: builtEntities, associations: builtAssociations }
}

/**
 * Positions du modèle réuni : deux rangées d'entités, chaque association
 * entre ses deux entités, la réflexive sous le salarié. Aucun lien ne se
 * croise à l'ouverture.
 */
const EXAMPLES_LAYOUT = {
  entities: { client: [0, 0], commande: [420, 0], produit: [840, 0], bureau: [0, 300], salarie: [420, 300], badge: [840, 300] },
  associations: [[230, 30], [230, 330], [660, 30], [660, 330], [450, 540]],
  // Les deux pattes de la réflexive relient les mêmes nœuds : leurs
  // étiquettes écartées les courbent, sinon elles se superposent.
  legLabels: { 'l-5-1': [380, 450], 'l-5-2': [580, 450] },
}

function examplesLayout(mcd) {
  const layout = {}
  mcd.entities.forEach((e) => {
    const [x, y] = EXAMPLES_LAYOUT.entities[e.id.slice(2)]
    layout[e.id] = { x, y }
  })
  mcd.associations.forEach((a, i) => {
    const [x, y] = EXAMPLES_LAYOUT.associations[i]
    layout[a.id] = { x, y }
  })
  Object.entries(EXAMPLES_LAYOUT.legLabels).forEach(([id, [x, y]]) => { layout[id] = { x, y } })
  return layout
}

/** Les cinq situations de pattes, nommées dans la langue de la page. */
function cardinalityCases(lang) {
  const fr = lang === 'fr'
  const N = fr
    ? { client: 'Client', commande: 'Commande', produit: 'Produit', salarie: 'Salarie', bureau: 'Bureau', badge: 'Badge', passer: 'passer', contenir: 'contenir', occuper: 'occuper', porter: 'porter', encadrer: 'encadrer', responsable: 'responsable', subordonne: 'subordonne' }
    : { client: 'Customer', commande: 'Order', produit: 'Product', salarie: 'Employee', bureau: 'Office', badge: 'Badge', passer: 'place', contenir: 'contain', occuper: 'occupy', porter: 'wear', encadrer: 'manage', responsable: 'manager', subordonne: 'report' }
  const E = {
    client: { key: 'client', name: N.client, attrs: [[fr ? 'numeroClient' : 'customerNumber', 'entier', true], [fr ? 'nomClient' : 'customerName', 'texte']] },
    commande: { key: 'commande', name: N.commande, attrs: [[fr ? 'numeroCommande' : 'orderNumber', 'entier', true], [fr ? 'dateCommande' : 'orderDate', 'date']] },
    produit: { key: 'produit', name: N.produit, attrs: [[fr ? 'referenceProduit' : 'productCode', 'texte', true], [fr ? 'libelleProduit' : 'productLabel', 'texte']] },
    salarie: { key: 'salarie', name: N.salarie, attrs: [[fr ? 'matricule' : 'staffNumber', 'entier', true], [fr ? 'nomSalarie' : 'employeeName', 'texte']] },
    bureau: { key: 'bureau', name: N.bureau, attrs: [[fr ? 'numeroBureau' : 'officeNumber', 'entier', true], [fr ? 'etage' : 'floor', 'entier']] },
    badge: { key: 'badge', name: N.badge, attrs: [[fr ? 'numeroBadge' : 'badgeNumber', 'entier', true], [fr ? 'dateEmission' : 'issueDate', 'date']] },
  }
  return [
    {
      id: 'un-a-plusieurs',
      pair: '(0,n) · (1,1)',
      reading: fr ? 'Un client passe zéro ou plusieurs commandes. Une commande est passée par un client, et un seul.' : 'A customer places zero or more orders. An order is placed by exactly one customer.',
      spec: { entities: [E.client, E.commande], associations: [{ name: N.passer, legs: [['client', 0, 'n'], ['commande', 1, 1]] }] },
    },
    {
      id: 'facultatif',
      pair: '(0,n) · (0,1)',
      reading: fr ? 'Un bureau accueille zéro ou plusieurs salariés. Un salarié occupe au plus un bureau : certains, en télétravail, n’en ont pas.' : 'An office hosts zero or more employees. An employee occupies at most one office: some work remotely and have none.',
      spec: { entities: [E.bureau, E.salarie], associations: [{ name: N.occuper, legs: [['bureau', 0, 'n'], ['salarie', 0, 1]] }] },
    },
    {
      id: 'plusieurs-a-plusieurs',
      pair: '(1,n) · (0,n)',
      reading: fr ? 'Une commande contient au moins un produit. Un produit figure dans zéro ou plusieurs commandes, avec une quantité à chaque fois.' : 'An order contains at least one product. A product appears in zero or more orders, with a quantity each time.',
      spec: { entities: [E.commande, E.produit], associations: [{ name: N.contenir, legs: [['commande', 1, 'n'], ['produit', 0, 'n']], attrs: [[fr ? 'quantite' : 'quantity', 'entier']] }] },
    },
    {
      id: 'un-a-un',
      pair: '(0,1) · (1,1)',
      reading: fr ? 'Un salarié porte au plus un badge. Un badge est porté par un salarié, et un seul.' : 'An employee wears at most one badge. A badge is worn by exactly one employee.',
      spec: { entities: [E.salarie, E.badge], associations: [{ name: N.porter, legs: [['salarie', 0, 1], ['badge', 1, 1]] }] },
    },
    {
      id: 'reflexive',
      pair: fr ? '(0,n) · (0,1), sur la même entité' : '(0,n) · (0,1), on the same entity',
      reading: fr ? 'Un salarié encadre zéro ou plusieurs salariés. Un salarié a au plus un responsable : la directrice n’en a pas.' : 'An employee manages zero or more employees. An employee has at most one manager: the director has none.',
      spec: { entities: [E.salarie], associations: [{ name: N.encadrer, legs: [['salarie', 0, 'n', N.responsable], ['salarie', 0, 1, N.subordonne]] }] },
    },
  ]
}

/** Clés étrangères d'un MLD, avec leur caractère obligatoire. */
function foreignKeys(tables, lang) {
  const fr = lang === 'fr'
  const keys = tables.flatMap((table) => table.columns.filter((c) => c.references).map((c) => ({ table: table.name, column: c.name, nullable: c.nullable, primary: c.isPrimaryKey })))
  if (keys.length === 0) return fr ? 'aucune' : 'none'
  return keys.map((k) => `<span class="mz-mono">${esc(k.table)}.${esc(k.column)}</span> : ${k.primary ? (fr ? 'dans la clé primaire' : 'part of the primary key') : k.nullable ? (fr ? 'facultative' : 'optional') : (fr ? 'obligatoire' : 'mandatory')}`).join('<br>')
}

/* ------------------------------------------------------------------ */
/* Cardinalités                                                        */

export function cardinalitiesPage(app, lang, exerciseList) {
  const fr = lang === 'fr'
  const path = GUIDE_PATHS.cardinalities[lang]
  const page = {
    path, fr: GUIDE_PATHS.cardinalities.fr, en: GUIDE_PATHS.cardinalities.en,
    title: fr ? 'Cardinalités Merise : lire, choisir et éviter les pièges' : 'Merise cardinalities: how to read them, choose them, avoid mistakes',
    description: fr
      ? 'Les cardinalités d’un MCD expliquées : sens de lecture, choix du minimum et du maximum, effet de chaque paire sur les tables, et ce que Meriz signale.'
      : 'Cardinalities in a Merise conceptual model: reading direction, choosing the minimum and maximum, what each pair does to the tables, and what Meriz flags.',
    crumbs: [home(lang), { name: fr ? 'Cardinalités Merise' : 'Merise cardinalities', path }],
  }
  page.jsonLd = [breadcrumbLd(page), techArticleLd(page, lang)]
  page.sources = sourcesNote(lang, ['chen1976', 'wikiEr'])

  app.runtime.setLanguage(lang)
  const cases = cardinalityCases(lang).map((c) => {
    const mcd = buildMcd(c.spec)
    const tables = app.mld.mcdToMld(mcd)
    return { ...c, mcd, tables }
  })
  // Messages réels de la vérification : un « un à un », une réflexive sans rôles.
  const oneToOne = app.validate.validate(cases.find((c) => c.id === 'un-a-un').mcd).map((p) => p.message)
  const reflexive = cases.find((c) => c.id === 'reflexive').mcd
  const withoutRoles = { ...reflexive, associations: reflexive.associations.map((a) => ({ ...a, legs: a.legs.map(({ role: _role, ...leg }) => leg) })) }
  const rolesMissing = app.validate.validate(withoutRoles).filter((p) => p.severity === 'error').map((p) => p.message)
  app.runtime.setLanguage('fr')

  const all = buildMcd({
    entities: cardinalityCases(lang).flatMap((c) => c.spec.entities).filter((e, i, list) => list.findIndex((o) => o.key === e.key) === i),
    associations: cardinalityCases(lang).flatMap((c) => c.spec.associations),
  })
  const link = shareLink(lang, app.persistence.serializeModel({ mcd: all, layout: examplesLayout(all) }, app.mpd.DEFAULT_MPD_SETTINGS, fr ? 'Cardinalités, exemples' : 'Cardinalities, examples'))
  const sportsClub = exerciseList.find((ex) => ex.id.startsWith('01-'))

  const t = fr
    ? {
        eyebrow: 'Guide', h1: 'Les cardinalités en Merise',
        lead: 'Une cardinalité dit combien de fois une occurrence d’entité participe à une association, au minimum et au maximum. Elle se lit depuis l’entité. C’est elle qui décide, au passage au relationnel, où va la clé étrangère et si elle peut rester vide.',
        read: 'Lire une patte', readText: `Placez-vous sur l’entité, prenez <em>une seule</em> de ses occurrences, et répondez à deux questions : participe-t-elle forcément à l’association ? Peut-elle y participer plusieurs fois ? Le couple de réponses donne la cardinalité. Les quatre valeurs et leur lecture sont rappelées dans <a href="${merise(lang, 'etape-5')}">la page Merise</a>.`,
        min: 'Choisir le minimum', minList: [
          '<strong>0</strong> si une occurrence peut exister sans participer. Un client vient de créer son compte et n’a encore rien commandé : 0.',
          '<strong>1</strong> si elle ne peut pas exister sans. Une commande sans client n’a pas de sens : 1.',
          'Pensez au moment de la création. Si l’occurrence est saisie avant que le lien existe, le minimum est 0, même si le lien viendra presque toujours.',
        ],
        max: 'Choisir le maximum', maxList: [
          '<strong>1</strong> si l’occurrence ne participe jamais deux fois. Attention au temps : un exemplaire de livre n’est emprunté que par un adhérent <em>à la fois</em>, mais par beaucoup au fil des années. Si le modèle doit garder l’historique, le maximum est n.',
          '<strong>n</strong> dès que deux participations sont possibles, sur la durée de vie que la base doit couvrir.',
        ],
        effect: 'Ce que chaque paire produit au relationnel',
        effectText: 'Cinq petits modèles, passés au MLD par Meriz. Le tableau montre les tables obtenues et le statut de chaque clé étrangère : obligatoire (NOT NULL) ou facultative.',
        head: ['Pattes', 'Lecture', 'Tables', 'Clés étrangères'],
        flagged: 'Ce que Meriz signale', flaggedText: 'La vérification tourne en continu. Sur ces exemples, voici ses messages, tels que l’application les affiche :',
        oneToOne: 'Sur le « un à un » salarié et badge :', roles: 'Sur la réflexive, si les pattes n’ont pas de rôle :',
        mistakes: 'Les erreurs les plus fréquentes', mistakeList: [
          'Lire depuis l’association au lieu de l’entité. Le maximum se retrouve du mauvais côté, et la clé étrangère part dans la mauvaise table.',
          'Mettre 1,1 par réflexe. Chaque 1 minimal devient une contrainte NOT NULL : vérifiez qu’aucune occurrence ne doit exister seule, même un instant.',
          'Confondre « à la fois » et « au total ». Un maximum 1 interdit tout historique.',
          'Écrire les cardinalités côté UML. En UML, la multiplicité se note à l’autre bout du lien. Le détail est dans <a href="' + CONVERSION_PATHS.uml.fr + '#multiplicites">du MCD à l’UML</a>.',
          'Ajouter des cardinalités comme 2,2 ou 0,5. Meriz s’en tient aux quatre valeurs de Merise : une limite chiffrée se dit dans une règle de gestion, puis dans le code.',
        ],
        relative: 'Et la patte (R) ?', relativeText: `Une patte (1,1) peut porter la marque (R) : l’entité est alors identifiée en partie par l’entité en face, comme une ligne de commande par sa commande. La notion a <a href="${merise(lang, 'entite-faible')}">sa section dans la page Merise</a>.`,
        open: 'Ouvrir ces exemples dans Meriz', openNote: 'Les cinq modèles réunis dans un seul document, à ouvrir sans compte. Modifiez une cardinalité et regardez le MLD changer.',
        practise: 'Pour pratiquer sur un cas complet :', glossary: 'Les mots du sujet sont définis dans le', glossaryLink: 'glossaire Merise',
      }
    : {
        eyebrow: 'Guide', h1: 'Cardinalities in Merise',
        lead: 'A cardinality says how many times an entity occurrence takes part in a relationship, at least and at most. It is read from the entity. When the model becomes tables, it decides where the foreign key goes and whether it may stay empty.',
        read: 'Reading a leg', readText: `Stand on the entity, take <em>one</em> of its occurrences, and answer two questions: must it take part in the relationship? Can it take part more than once? The pair of answers is the cardinality. The four values and how to read them are on <a href="${merise(lang, 'etape-5')}">the Merise page</a>.`,
        min: 'Choosing the minimum', minList: [
          '<strong>0</strong> if an occurrence can exist without taking part. A customer has just signed up and has not ordered anything yet: 0.',
          '<strong>1</strong> if it cannot exist without it. An order without a customer makes no sense: 1.',
          'Think of the moment of creation. If the occurrence is entered before the link exists, the minimum is 0, even if the link nearly always follows.',
        ],
        max: 'Choosing the maximum', maxList: [
          '<strong>1</strong> if the occurrence never takes part twice. Watch out for time: a copy of a book is borrowed by one member <em>at a time</em>, but by many over the years. If the model must keep the history, the maximum is n.',
          '<strong>n</strong> as soon as two participations are possible over the lifetime the database must cover.',
        ],
        effect: 'What each pair produces in the relational model',
        effectText: 'Five small models, turned into a logical model by Meriz. The table shows the resulting tables and the status of each foreign key: mandatory (NOT NULL) or optional.',
        head: ['Legs', 'Reading', 'Tables', 'Foreign keys'],
        flagged: 'What Meriz flags', flaggedText: 'The model check runs all the time. On these examples, here are its messages as the app shows them:',
        oneToOne: 'On the one-to-one employee and badge link:', roles: 'On the recursive relationship, if the legs have no role:',
        mistakes: 'The most common mistakes', mistakeList: [
          'Reading from the relationship instead of the entity. The maximum ends up on the wrong side, and the foreign key goes into the wrong table.',
          'Putting 1,1 by reflex. Each minimum of 1 becomes a NOT NULL constraint: check that no occurrence ever needs to exist on its own, even briefly.',
          'Mixing up “at a time” and “in total”. A maximum of 1 rules out any history.',
          'Writing cardinalities the UML way. In UML the multiplicity sits at the other end of the line. See <a href="' + CONVERSION_PATHS.uml.en + '#multiplicites">from ERD to UML</a>.',
          'Adding cardinalities such as 2,2 or 0,5. Meriz keeps to the four Merise values: a numeric limit belongs in a business rule, then in code.',
        ],
        relative: 'What about the (R) leg?', relativeText: `A (1,1) leg can carry the (R) mark: the entity is then partly identified by the entity on the other side, like an order line by its order. The concept has <a href="${merise(lang, 'entite-faible')}">its own section on the Merise page</a>.`,
        open: 'Open these examples in Meriz', openNote: 'The five models in one document, to open without an account. Change a cardinality and watch the logical model change.',
        practise: 'To practise on a full case:', glossary: 'The terms used here are defined in the', glossaryLink: 'Merise glossary',
      }

  const rows = cases.map((c) => `<tr><th scope="row" class="mz-mono">${esc(c.pair)}</th><td>${esc(c.reading)}</td><td class="mz-mono">${mldTableLines(c.tables)}</td><td>${foreignKeys(c.tables, lang)}</td></tr>`).join('\n        ')
  const main = `
  <div class="mz-eb" style="margin-top:24px"><span class="mz-eb-d"></span><span class="mz-eb-l"></span><span class="mz-eb-t">${t.eyebrow}</span></div>
  <h1 class="mz-h1" style="margin-top:18px">${t.h1}</h1>
  <p class="mz-lead" style="margin-top:20px">${t.lead}</p>

  <section style="margin-top:44px" aria-labelledby="lire"><h2 class="mz-h2" id="lire">${t.read}</h2>
    <p class="mz-ex-text">${t.readText}</p>
  </section>

  <section style="margin-top:48px" aria-labelledby="minimum"><h2 class="mz-h2" id="minimum">${t.min}</h2>
    <ul class="mz-ex-pitfalls">
      ${t.minList.map((item) => `<li>${item}</li>`).join('\n      ')}
    </ul>
  </section>

  <section style="margin-top:48px" aria-labelledby="maximum"><h2 class="mz-h2" id="maximum">${t.max}</h2>
    <ul class="mz-ex-pitfalls">
      ${t.maxList.map((item) => `<li>${item}</li>`).join('\n      ')}
    </ul>
  </section>

  <section style="margin-top:48px" aria-labelledby="effet"><h2 class="mz-h2" id="effet">${t.effect}</h2>
    <p class="mz-ex-text">${t.effectText}</p>
    <div class="mz-ex-scroll" tabindex="0"><table class="mz-ex-table">
      <thead><tr>${t.head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
      <tbody>
        ${rows}
      </tbody>
    </table></div>
    <p class="mz-small" style="margin-top:12px">${fr ? 'Souligné : clé primaire. # : clé étrangère.' : 'Underlined: primary key. #: foreign key.'}</p>
  </section>

  <section style="margin-top:48px" aria-labelledby="signale"><h2 class="mz-h2" id="signale">${t.flagged}</h2>
    <p class="mz-ex-text">${t.flaggedText}</p>
    <h3 class="mz-h3" style="margin-top:20px">${t.oneToOne}</h3>
    <ul class="mz-ex-pitfalls">
      ${oneToOne.map((message) => `<li>${esc(message)}</li>`).join('\n      ')}
    </ul>
    <h3 class="mz-h3" style="margin-top:20px">${t.roles}</h3>
    <ul class="mz-ex-pitfalls">
      ${rolesMissing.map((message) => `<li>${esc(message)}</li>`).join('\n      ')}
    </ul>
  </section>

  <section style="margin-top:48px" aria-labelledby="erreurs"><h2 class="mz-h2" id="erreurs">${t.mistakes}</h2>
    <ul class="mz-ex-pitfalls">
      ${t.mistakeList.map((item) => `<li>${item}</li>`).join('\n      ')}
    </ul>
  </section>

  <section style="margin-top:48px" aria-labelledby="relative"><h2 class="mz-h2" id="relative">${t.relative}</h2>
    <p class="mz-ex-text">${t.relativeText}</p>
    <div style="margin-top:28px"><a class="mz-btn mz-btn-p" href="${esc(link)}">${t.open}</a></div>
    <p class="mz-small" style="margin-top:14px;max-width:720px">${t.openNote}</p>
    <p style="margin-top:24px">${t.practise} <a href="${sportsClub.path}">${esc(sportsClub.title)}</a>. ${t.glossary} <a href="${GUIDE_PATHS.glossary[lang]}">${t.glossaryLink}</a>.</p>
  </section>`
  return document(lang, page, main)
}

/* ------------------------------------------------------------------ */
/* Normalisation                                                       */

export function normalizationPage(app, lang, exerciseList) {
  const fr = lang === 'fr'
  const path = GUIDE_PATHS.normalization[lang]
  const shop = exerciseList.find((ex) => ex.id.startsWith('04-'))
  const page = {
    path, fr: GUIDE_PATHS.normalization.fr, en: GUIDE_PATHS.normalization.en,
    title: fr ? 'Normalisation d’une base de données : 1FN, 2FN, 3FN expliquées' : 'Database normalization: 1NF, 2NF and 3NF explained on one table',
    description: fr
      ? 'Les formes normales sur un seul exemple : une table de commandes décomposée pas à pas jusqu’à la 3FN, puis comparée au MLD qu’un MCD Merise donne directement.'
      : 'Normal forms on a single example: an orders table split step by step up to 3NF, then compared with the logical model a Merise conceptual model gives directly.',
    crumbs: [home(lang), { name: fr ? 'Normalisation' : 'Normalization', path }],
  }
  page.jsonLd = [breadcrumbLd(page), techArticleLd(page, lang)]
  page.sources = sourcesNote(lang, ['codd1970', 'kent1983', 'wikiNormal'])
  const meriz = app.mld.mcdToMld(shop.parsed.state.mcd)
  const link = shareLink(lang, app.persistence.serializeModel(shop.parsed.state, shop.parsed.mpdSettings ?? app.mpd.DEFAULT_MPD_SETTINGS, fr ? `${shop.title} (corrigé)` : `${shop.title} (solution)`))

  // La table de départ et ses décompositions, écrites à la main : c'est la démarche qu'on enseigne.
  const u = (name) => `<span class="mz-id">${name}</span>`
  const k = (name) => `<span class="mz-kw">${name}</span>`
  const steps = fr
    ? {
        flat: `${k('Commande')} (${u('numeroCommande')}, dateCommande, numeroClient, nomClient, emailClient, produits)`,
        flatNote: 'La colonne <span class="mz-mono">produits</span> contient une liste : « REF12 Stylo ×3, REF40 Cahier ×1 ».',
        nf1: `${k('LigneCommande')} (${u('numeroCommande')}, ${u('referenceProduit')}, dateCommande, numeroClient, nomClient, emailClient, libelleProduit, prixUnitaire, quantite)`,
        nf2: `${k('Commande')} (${u('numeroCommande')}, dateCommande, numeroClient, nomClient, emailClient)<br>${k('Produit')} (${u('referenceProduit')}, libelleProduit, prixUnitaire)<br>${k('LigneCommande')} (${u('#numeroCommande')}, ${u('#referenceProduit')}, quantite)`,
        nf3: `${k('Client')} (${u('numeroClient')}, nomClient, emailClient)<br>${k('Commande')} (${u('numeroCommande')}, dateCommande, #numeroClient)<br>${k('Produit')} (${u('referenceProduit')}, libelleProduit, prixUnitaire)<br>${k('LigneCommande')} (${u('#numeroCommande')}, ${u('#referenceProduit')}, quantite)`,
      }
    : {
        flat: `${k('CustomerOrder')} (${u('orderNumber')}, orderDate, customerNumber, customerName, customerEmail, products)`,
        flatNote: 'The <span class="mz-mono">products</span> column holds a list: “REF12 Pen ×3, REF40 Notebook ×1”.',
        nf1: `${k('OrderLine')} (${u('orderNumber')}, ${u('productCode')}, orderDate, customerNumber, customerName, customerEmail, productLabel, unitPrice, quantity)`,
        nf2: `${k('CustomerOrder')} (${u('orderNumber')}, orderDate, customerNumber, customerName, customerEmail)<br>${k('Product')} (${u('productCode')}, productLabel, unitPrice)<br>${k('OrderLine')} (${u('#orderNumber')}, ${u('#productCode')}, quantity)`,
        nf3: `${k('Customer')} (${u('customerNumber')}, customerName, customerEmail)<br>${k('CustomerOrder')} (${u('orderNumber')}, orderDate, #customerNumber)<br>${k('Product')} (${u('productCode')}, productLabel, unitPrice)<br>${k('OrderLine')} (${u('#orderNumber')}, ${u('#productCode')}, quantity)`,
      }
  const t = fr
    ? {
        eyebrow: 'Guide', h1: 'La normalisation d’une base de données',
        lead: 'Normaliser, c’est découper les tables pour qu’une information ne soit écrite qu’à un seul endroit. Sinon, la changer oblige à la changer partout, et un oubli laisse la base se contredire. Les formes normales sont des paliers : chacun retire une sorte de répétition.',
        df: 'Une seule notion à connaître', dfText: 'Une <strong>dépendance fonctionnelle</strong> A → B dit qu’une valeur de A détermine une seule valeur de B. Le numéro d’un client détermine son nom : numeroClient → nomClient. Toutes les formes normales se formulent avec elle. Edgar F. Codd, l’auteur du modèle relationnel, les a définies au début des années 1970, entre autres dans <a href="' + sourceUrl('codd1971', lang) + '">son tutoriel de 1971 sur la structure normalisée des bases</a>.',
        start: 'Le point de départ', startText: 'Une boutique range tout dans une seule table :',
        nf1Title: 'Première forme normale (1FN)', nf1Rule: 'Chaque colonne contient une valeur simple, pas une liste ni un groupe répété.',
        nf1Text: 'La liste de produits casse la règle : impossible de chercher les commandes qui contiennent un stylo sans découper le texte. On fait une ligne par produit commandé. La clé devient le couple numéro de commande et référence du produit :',
        nf2Title: 'Deuxième forme normale (2FN)', nf2Rule: 'En 1FN, et chaque colonne hors clé dépend de toute la clé, pas d’une partie.',
        nf2Text: 'Le libellé et le prix dépendent de la seule référence du produit. La date et le client dépendent du seul numéro de commande. Seule la quantité dépend des deux. Chaque groupe part dans sa table :',
        nf3Title: 'Troisième forme normale (3FN)', nf3Rule: 'En 2FN, et aucune colonne hors clé ne dépend d’une autre colonne hors clé.',
        nf3Text: 'Dans la commande, nomClient et emailClient dépendent de numeroClient, qui n’est pas la clé. Le nom d’un client serait recopié dans chacune de ses commandes. Le client prend sa table :',
        bcnf: 'Et la forme de Boyce-Codd ?', bcnfText: 'Elle durcit la 3FN : toute dépendance doit partir d’une clé candidate. L’écart n’apparaît que si une table a plusieurs clés candidates qui se chevauchent, un cas rare dans les exercices de modélisation.',
        merise: 'Ce que Merise fait à la place', meriseText: `En Merise, on ne part pas d’une grande table. On recense les propriétés dans le dictionnaire, on les range dans des entités et des associations, puis le passage au relationnel produit les tables. Voici le MLD que Meriz tire du corrigé de l’exercice <a href="${shop.path}">${esc(shop.title)}</a>, construit sans jamais écrire la table de départ :`,
        same: 'On retrouve les quatre tables de la 3FN. Ce n’est pas un hasard : chaque entité porte les propriétés que son identifiant détermine, et une propriété n’est placée qu’une fois. Un MCD bien construit donne en général des tables en 3FN.',
        notAlways: 'Quand ce n’est pas le cas', notAlwaysList: [
          'Une propriété placée dans la mauvaise entité. Mettre la ville du client dans la commande recrée la dépendance que la 3FN chasse.',
          'Une propriété calculable gardée dans le modèle, comme un montant total égal à la somme des lignes. C’est une redondance.',
          'Deux noms pour une même information, ou un nom pour deux informations. Ce sont les synonymes et les polysèmes de l’<a href="' + merise('fr', 'epuration') + '">épuration du dictionnaire</a>.',
        ],
        tool: 'Ce que Meriz vérifie, et ce qu’il ne vérifie pas', toolText: 'Meriz ne calcule pas les formes normales : il ne connaît pas vos dépendances fonctionnelles. Il tient la règle d’unicité, chaque propriété dans au plus une entité ou association. Son épuration du dictionnaire propose les synonymes, polysèmes et redondances probables, que vous confirmez ou écartez. Le jugement reste le vôtre.',
        open: 'Ouvrir le corrigé de la boutique dans Meriz', also: 'Pour la suite :', cardinalities: 'les cardinalités', sql: 'du MCD au SQL', glossary: 'le glossaire',
      }
    : {
        eyebrow: 'Guide', h1: 'Database normalization',
        lead: 'Normalizing means splitting tables so that each fact is stored in one place only. Otherwise, changing it means changing it everywhere, and one miss leaves the database contradicting itself. Normal forms are steps: each one removes one kind of repetition.',
        df: 'The one concept you need', dfText: 'A <strong>functional dependency</strong> A → B says that a value of A determines a single value of B. A customer’s number determines their name: customerNumber → customerName. Every normal form is stated with it. Edgar F. Codd, who created the relational model, defined them in the early 1970s, among others in <a href="' + sourceUrl('codd1971', lang) + '">his 1971 tutorial on normalized database structure</a>.',
        start: 'The starting point', startText: 'A shop keeps everything in a single table:',
        nf1Title: 'First normal form (1NF)', nf1Rule: 'Each column holds a single value, not a list or a repeating group.',
        nf1Text: 'The product list breaks the rule: you cannot find the orders containing a pen without parsing text. We write one row per ordered product. The key becomes the pair order number and product code:',
        nf2Title: 'Second normal form (2NF)', nf2Rule: 'In 1NF, and every non-key column depends on the whole key, not part of it.',
        nf2Text: 'The label and price depend on the product code alone. The date and the customer depend on the order number alone. Only the quantity depends on both. Each group gets its own table:',
        nf3Title: 'Third normal form (3NF)', nf3Rule: 'In 2NF, and no non-key column depends on another non-key column.',
        nf3Text: 'In the order, customerName and customerEmail depend on customerNumber, which is not the key. A customer’s name would be copied into each of their orders. The customer gets a table:',
        bcnf: 'What about Boyce-Codd normal form?', bcnfText: 'It tightens 3NF: every dependency must start from a candidate key. The difference only shows when a table has several overlapping candidate keys, which is rare in modelling exercises.',
        merise: 'What Merise does instead', meriseText: `In Merise you do not start from one big table. You list the properties in the data dictionary, place them in entities and relationships, and the move to the relational model produces the tables. Here is the logical model Meriz derives from the solution of the <a href="${shop.path}">${esc(shop.title)}</a> exercise, built without ever writing the starting table (names are the French ones used in the app’s exercise files):`,
        same: 'The four 3NF tables are there. That is no accident: each entity holds the properties its identifier determines, and a property is placed once only. A well-built conceptual model usually gives tables in 3NF.',
        notAlways: 'When it does not', notAlwaysList: [
          'A property placed in the wrong entity. Putting the customer’s city in the order recreates the dependency 3NF removes.',
          'A derivable property kept in the model, such as a total equal to the sum of the lines. That is redundancy.',
          'Two names for one fact, or one name for two facts. These are the synonyms and polysemes of the <a href="' + merise('en', 'epuration') + '">data dictionary cleanup</a>.',
        ],
        tool: 'What Meriz checks, and what it does not', toolText: 'Meriz does not compute normal forms: it does not know your functional dependencies. It enforces the uniqueness rule, each property in at most one entity or relationship. Its dictionary cleanup suggests likely synonyms, polysemes and redundancies, which you confirm or dismiss. The judgement stays yours.',
        open: 'Open the shop solution in Meriz', also: 'Next:', cardinalities: 'cardinalities', sql: 'from ERD to SQL', glossary: 'the glossary',
      }

  const step = (id, title, rule, text, model) => `
  <section style="margin-top:48px" aria-labelledby="${id}"><h2 class="mz-h2" id="${id}">${title}</h2>
    <p class="mz-ex-text"><strong>${rule}</strong></p>
    <p class="mz-ex-text">${text}</p>
    <p class="mz-pre mz-ex-mld">${model}</p>
  </section>`
  const main = `
  <div class="mz-eb" style="margin-top:24px"><span class="mz-eb-d"></span><span class="mz-eb-l"></span><span class="mz-eb-t">${t.eyebrow}</span></div>
  <h1 class="mz-h1" style="margin-top:18px">${t.h1}</h1>
  <p class="mz-lead" style="margin-top:20px">${t.lead}</p>

  <section style="margin-top:44px" aria-labelledby="dependance"><h2 class="mz-h2" id="dependance">${t.df}</h2>
    <p class="mz-ex-text">${t.dfText}</p>
  </section>

  <section style="margin-top:48px" aria-labelledby="depart"><h2 class="mz-h2" id="depart">${t.start}</h2>
    <p class="mz-ex-text">${t.startText}</p>
    <p class="mz-pre mz-ex-mld">${steps.flat}</p>
    <p class="mz-small">${steps.flatNote}</p>
  </section>
${step('fn1', t.nf1Title, t.nf1Rule, t.nf1Text, steps.nf1)}
${step('fn2', t.nf2Title, t.nf2Rule, t.nf2Text, steps.nf2)}
${step('fn3', t.nf3Title, t.nf3Rule, t.nf3Text, steps.nf3)}

  <section style="margin-top:48px" aria-labelledby="bcnf"><h2 class="mz-h2" id="bcnf">${t.bcnf}</h2>
    <p class="mz-ex-text">${t.bcnfText}</p>
  </section>

  <section style="margin-top:48px" aria-labelledby="merise"><h2 class="mz-h2" id="merise">${t.merise}</h2>
    <p class="mz-ex-text">${t.meriseText}</p>
    <p class="mz-pre mz-ex-mld">${mldTableLines(meriz)}</p>
    <p class="mz-ex-text">${t.same}</p>
    <h3 class="mz-h3" style="margin-top:24px">${t.notAlways}</h3>
    <ul class="mz-ex-pitfalls">
      ${t.notAlwaysList.map((item) => `<li>${item}</li>`).join('\n      ')}
    </ul>
  </section>

  <section style="margin-top:48px" aria-labelledby="dans-meriz"><h2 class="mz-h2" id="dans-meriz">${t.tool}</h2>
    <p class="mz-ex-text">${t.toolText}</p>
    <div style="margin-top:24px"><a class="mz-btn mz-btn-p" href="${esc(link)}">${t.open}</a></div>
    <p style="margin-top:24px">${t.also} <a href="${GUIDE_PATHS.cardinalities[lang]}">${t.cardinalities}</a>, <a href="${CONVERSION_PATHS.sql[lang]}">${t.sql}</a>, <a href="${GUIDE_PATHS.glossary[lang]}">${t.glossary}</a>.</p>
  </section>`
  return document(lang, page, main)
}

/* ------------------------------------------------------------------ */
/* Glossaire                                                           */

/** [ancre, terme, définition, lien de référence ou null] */
function glossaryTerms(lang) {
  const m = (anchor) => merise(lang, anchor)
  const g = GUIDE_PATHS
  const sql = CONVERSION_PATHS.sql[lang]
  if (lang === 'fr') {
    return [
      ['association', 'Association', 'Lien entre deux entités ou plus, nommé par un verbe à l’infinitif. Elle peut porter des attributs.', m('etape-4')],
      ['association-n-aire', 'Association n-aire', 'Association qui relie trois entités ou plus. Elle devient une table de jonction.', m('cif')],
      ['association-reflexive', 'Association réflexive', 'Association dont deux pattes vont vers la même entité, comme un salarié qui en encadre d’autres. Chaque patte porte alors un rôle.', g.cardinalities.fr + '#effet'],
      ['attribut', 'Attribut', 'Propriété placée dans une entité ou une association.', m('etape-3')],
      ['cardinalite', 'Cardinalité', 'Couple (minimum, maximum) porté par une patte, lu depuis l’entité. Valeurs : (0,1), (1,1), (0,n), (1,n).', g.cardinalities.fr],
      ['cif', 'CIF', 'Contrainte d’intégrité fonctionnelle. Sur une association n-aire, elle dit que certaines pattes en déterminent une autre. La cible sort de la clé de la table de jonction.', m('cif')],
      ['cle-etrangere', 'Clé étrangère', 'Colonne qui reprend la clé primaire d’une autre table pour s’y relier. Notée # dans le MLD.', sql],
      ['cle-primaire', 'Clé primaire', 'Colonne ou groupe de colonnes qui identifie chaque ligne d’une table. Elle vient de l’identifiant.', sql],
      ['couverture', 'Couverture', 'Contrainte d’une spécialisation. Totale : toute occurrence de la mère est aussi dans une fille. Partielle sinon.', m('heritage')],
      ['dependance-fonctionnelle', 'Dépendance fonctionnelle', 'A → B : une valeur de A détermine une seule valeur de B. La base de la normalisation.', g.normalization.fr + '#dependance'],
      ['dictionnaire', 'Dictionnaire des données', 'Liste de toutes les propriétés du système, chacune avec un nom et un type, définie une seule fois.', m('etape-2')],
      ['entite', 'Entité', 'Objet du domaine qu’on veut retenir, comme un client ou une commande. Elle porte des attributs et un identifiant.', m('etape-3')],
      ['entite-faible', 'Entité faible', 'Entité identifiée en partie par une autre, par une patte (1,1) marquée (R). Sa clé réunit l’identifiant de l’entité forte et le sien.', m('entite-faible')],
      ['epuration', 'Épuration', 'Relecture du dictionnaire qui chasse les synonymes, les polysèmes et les redondances.', m('epuration')],
      ['exclusion', 'Exclusion', 'Contrainte d’une spécialisation. Exclusive : une occurrence est dans une seule fille. Avec recouvrement : elle peut être dans plusieurs.', m('heritage')],
      ['forme-normale', 'Forme normale', 'Palier de qualité d’une table (1FN, 2FN, 3FN, Boyce-Codd). Chaque palier retire une sorte de répétition.', g.normalization.fr],
      ['identifiant', 'Identifiant', 'Attribut, ou groupe d’attributs, qui distingue chaque occurrence d’une entité. Il devient la clé primaire.', m('etape-3')],
      ['identification-relative', 'Identification relative (R)', 'Marque d’une patte (1,1) : l’entité au bout est identifiée en partie par l’entité en face.', m('entite-faible')],
      ['merise', 'Merise', 'Méthode française d’analyse et de conception des systèmes d’information, née dans les années 1970.', m('etape-1')],
      ['mcd', 'MCD', 'Modèle conceptuel des données : entités, associations et cardinalités, sans aucun choix technique.', m('etape-1')],
      ['mld', 'MLD', 'Modèle logique des données : les tables, leurs clés primaires et étrangères, tirées du MCD par des règles fixes.', m('etape-6')],
      ['mpd', 'MPD', 'Modèle physique des données : le MLD adapté à un SGBD, avec les types SQL réels comme VARCHAR ou INT.', m('etape-7')],
      ['occurrence', 'Occurrence', 'Un élément précis d’une entité : le client numéro 42 est une occurrence de Client.', m('etape-3')],
      ['patte', 'Patte', 'Trait qui relie une association à une entité. Elle porte une cardinalité.', m('etape-4')],
      ['polyseme', 'Polysème', 'Un même nom pour deux informations différentes, comme « date » pour la commande et pour la livraison.', m('epuration')],
      ['propriete', 'Propriété', 'Information élémentaire du dictionnaire : un nom et un type conceptuel (texte, entier, date…). Placée dans au plus une entité ou association.', m('etape-2')],
      ['redondance', 'Redondance', 'Information déjà présente ailleurs, ou calculable, comme un total égal à la somme des lignes.', m('epuration')],
      ['regle-de-gestion', 'Règle de gestion', 'Phrase de l’énoncé qui fixe un fait du métier : « une commande est passée par un seul client ». Les cardinalités en découlent.', L.fr.index],
      ['role', 'Rôle', 'Nom donné à une patte pour dire ce que joue l’entité, indispensable sur une association réflexive.', g.cardinalities.fr + '#signale'],
      ['specialisation', 'Spécialisation', 'Héritage entre entités : une entité mère et des filles qui en héritent l’identifiant. Au MLD, trois stratégies de tables.', m('heritage')],
      ['synonyme', 'Synonyme', 'Deux noms pour une même information, comme « nomClient » et « nomAcheteur ».', m('epuration')],
      ['table-de-jonction', 'Table de jonction', 'Table issue d’une association dont toutes les pattes ont un maximum n. Sa clé réunit les identifiants des entités reliées.', sql],
    ]
  }
  return [
    ['association', 'Relationship (association)', 'A link between two or more entities, named with a verb. It can carry attributes.', m('etape-4')],
    ['association-n-aire', 'N-ary relationship', 'A relationship linking three or more entities. It becomes a junction table.', m('cif')],
    ['association-reflexive', 'Recursive relationship', 'A relationship whose two legs go to the same entity, like an employee who manages others. Each leg then carries a role.', g.cardinalities.en + '#effet'],
    ['attribut', 'Attribute', 'A property placed in an entity or a relationship.', m('etape-3')],
    ['cardinalite', 'Cardinality', 'The (minimum, maximum) pair carried by a leg, read from the entity. Values: (0,1), (1,1), (0,n), (1,n).', g.cardinalities.en],
    ['cif', 'CIF (functional integrity constraint)', 'On an n-ary relationship, it states that some legs determine another one. The target leaves the key of the junction table.', m('cif')],
    ['cle-etrangere', 'Foreign key', 'A column that repeats another table’s primary key to link to it. Marked # in the logical model.', sql],
    ['cle-primaire', 'Primary key', 'The column or columns that identify each row of a table. It comes from the identifier.', sql],
    ['couverture', 'Coverage', 'A specialisation constraint. Total: every occurrence of the parent is also in a child. Partial otherwise.', m('heritage')],
    ['dependance-fonctionnelle', 'Functional dependency', 'A → B: a value of A determines a single value of B. The basis of normalization.', g.normalization.en + '#dependance'],
    ['dictionnaire', 'Data dictionary', 'The list of every property in the system, each with a name and a type, defined once.', m('etape-2')],
    ['entite', 'Entity', 'A thing of the domain worth keeping, such as a customer or an order. It carries attributes and an identifier.', m('etape-3')],
    ['entite-faible', 'Weak entity', 'An entity partly identified by another, through a (1,1) leg marked (R). Its key combines the strong entity’s identifier and its own.', m('entite-faible')],
    ['epuration', 'Dictionary cleanup', 'A review of the data dictionary that removes synonyms, polysemes and redundancies.', m('epuration')],
    ['exclusion', 'Exclusivity', 'A specialisation constraint. Exclusive: an occurrence is in one child only. Overlapping: it can be in several.', m('heritage')],
    ['forme-normale', 'Normal form', 'A quality level of a table (1NF, 2NF, 3NF, Boyce-Codd). Each level removes one kind of repetition.', g.normalization.en],
    ['identifiant', 'Identifier', 'The attribute or attributes that tell each occurrence of an entity apart. It becomes the primary key.', m('etape-3')],
    ['identification-relative', 'Relative identification (R)', 'A mark on a (1,1) leg: the entity at that end is partly identified by the entity on the other side.', m('entite-faible')],
    ['merise', 'Merise', 'A French method for analysing and designing information systems, created in the 1970s.', m('etape-1')],
    ['mcd', 'MCD (conceptual data model)', 'Entities, relationships and cardinalities, with no technical choice yet.', m('etape-1')],
    ['mld', 'MLD (logical data model)', 'The tables, their primary and foreign keys, derived from the conceptual model by fixed rules.', m('etape-6')],
    ['mpd', 'MPD (physical data model)', 'The logical model fitted to a database engine, with real SQL types such as VARCHAR or INT.', m('etape-7')],
    ['occurrence', 'Occurrence', 'One specific item of an entity: customer number 42 is an occurrence of Customer.', m('etape-3')],
    ['patte', 'Leg', 'The line linking a relationship to an entity. It carries a cardinality.', m('etape-4')],
    ['polyseme', 'Polyseme', 'One name used for two different facts, such as “date” for the order and for the delivery.', m('epuration')],
    ['propriete', 'Property', 'A basic item of the data dictionary: a name and a conceptual type (text, integer, date…). Placed in at most one entity or relationship.', m('etape-2')],
    ['redondance', 'Redundancy', 'A fact already stored elsewhere, or derivable, such as a total equal to the sum of the lines.', m('epuration')],
    ['regle-de-gestion', 'Business rule', 'A sentence of the brief that sets a business fact: “an order is placed by one customer”. Cardinalities follow from it.', L.en.index],
    ['role', 'Role', 'A name given to a leg to say what the entity plays, required on a recursive relationship.', g.cardinalities.en + '#signale'],
    ['specialisation', 'Specialisation', 'Inheritance between entities: a parent entity and children that inherit its identifier. Three table strategies in the logical model.', m('heritage')],
    ['synonyme', 'Synonym', 'Two names for the same fact, such as “customerName” and “buyerName”.', m('epuration')],
    ['table-de-jonction', 'Junction table', 'A table that comes from a relationship whose legs all have a maximum of n. Its key combines the identifiers of the linked entities.', sql],
  ]
}

export function glossaryPage(lang) {
  const fr = lang === 'fr'
  const path = GUIDE_PATHS.glossary[lang]
  const terms = glossaryTerms(lang).sort((a, b) => a[1].localeCompare(b[1], lang))
  const page = {
    path, fr: GUIDE_PATHS.glossary.fr, en: GUIDE_PATHS.glossary.en,
    title: fr ? 'Glossaire Merise : les mots du MCD, du MLD et du MPD' : 'Merise glossary: the terms of conceptual, logical and physical models',
    description: fr
      ? `${terms.length} termes de Merise définis en une ou deux phrases : entité, association, cardinalité, CIF, (R), spécialisation, clés, formes normales.`
      : `${terms.length} Merise terms defined in one or two sentences: entity, relationship, cardinality, CIF, (R), specialisation, keys, normal forms.`,
    crumbs: [home(lang), { name: fr ? 'Glossaire Merise' : 'Merise glossary', path }],
  }
  page.jsonLd = [breadcrumbLd(page), {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    name: fr ? 'Glossaire Merise' : 'Merise glossary',
    inLanguage: lang,
    url: `${ORIGIN}${path}`,
    dateModified: UPDATED,
    hasDefinedTerm: terms.map(([anchor, term, definition]) => ({ '@type': 'DefinedTerm', name: term, description: definition, url: `${ORIGIN}${path}#${anchor}` })),
  }]
  page.sources = sourcesNote(lang, ['wikiMerise', 'chen1976', 'codd1970'])
  const letters = [...new Set(terms.map(([, term]) => term.charAt(0).toUpperCase().normalize('NFD').charAt(0)))]
  const main = `
  <div class="mz-eb" style="margin-top:24px"><span class="mz-eb-d"></span><span class="mz-eb-l"></span><span class="mz-eb-t">${fr ? 'Référence' : 'Reference'}</span></div>
  <h1 class="mz-h1" style="margin-top:18px">${fr ? 'Glossaire Merise' : 'Merise glossary'}</h1>
  <p class="mz-lead" style="margin-top:20px">${fr
    ? 'Les mots de la méthode, du dictionnaire des données au script SQL. Chaque définition renvoie à la page où la notion est expliquée sur un exemple. Ce sont aussi les mots qu’emploie Meriz.'
    : 'The words of the method, from the data dictionary to the SQL script. Each definition links to the page where the concept is explained on an example. Meriz uses the same words, in French in its models.'}</p>
  <nav class="mz-ex-notions mz-ex-letters" aria-label="${fr ? 'Lettres' : 'Letters'}" style="margin-top:24px">${letters.map((letter) => `<a class="mz-card" href="#lettre-${letter.toLowerCase()}">${letter}</a>`).join(' ')}</nav>
  <dl class="mz-ex-glossary" style="margin-top:32px">
    ${terms.map(([anchor, term, definition, reference], i) => {
      const letter = term.charAt(0).toUpperCase().normalize('NFD').charAt(0)
      const first = terms.findIndex(([, other]) => other.charAt(0).toUpperCase().normalize('NFD').charAt(0) === letter) === i
      return `<div class="mz-ex-term"${first ? ` id="lettre-${letter.toLowerCase()}"` : ''}><dt id="${anchor}">${esc(term)}</dt><dd>${esc(definition)}${reference ? ` <a href="${reference}" aria-label="${fr ? `En savoir plus : ${esc(term)}` : `Learn more: ${esc(term)}`}">${fr ? 'En savoir plus' : 'Learn more'}</a>` : ''}</dd></div>`
    }).join('\n    ')}
  </dl>
  <p style="margin-top:32px">${fr ? 'Pour voir ces notions en action, ouvrez' : 'To see these concepts at work, open'} <a href="${APP}?lang=${lang}">Meriz</a> ${fr ? 'ou parcourez les' : 'or browse the'} <a href="${L[lang].index}">${fr ? 'exercices corrigés' : 'solved exercises'}</a>.</p>`
  return document(lang, page, main)
}
