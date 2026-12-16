/**
 * Pages par public : BTS SIO, BUT Informatique, professeurs. Les faits
 * sur les diplômes viennent des textes officiels, lus à la date VERIFIED.
 * Les fonctions de Meriz citées sont celles que l'application a.
 * À relire au moins une fois par an : les référentiels changent.
 */
import { APP, L, breadcrumbLd, document, esc, techArticleLd } from './layout.mjs'
import { CONVERSION_PATHS } from './conversions.mjs'
import { GUIDE_PATHS } from './guides.mjs'
import { sourceUrl, sourcesNote } from './sources.mjs'

export const AUDIENCE_PATHS = {
  bts: { fr: '/meriz-bts-sio.html', en: '/en/meriz-bts-sio.html' },
  but: { fr: '/meriz-but-informatique.html', en: '/en/meriz-but-informatique.html' },
  teachers: { fr: '/professeurs.html', en: '/en/teachers.html' },
}

const VERIFIED = { fr: '28 novembre 2026', en: '28 November 2026' }
const SOURCES = { rncp: sourceUrl('rncp', 'fr'), but: sourceUrl('butProgramme', 'fr') }
const PAGES = {
  features: { fr: '/fonctionnalites.html', en: '/en/features.html' },
  download: { fr: '/telecharger.html', en: '/en/download.html' },
  contact: { fr: '/contact.html', en: '/en/contact.html' },
}

const home = (lang) => ({ name: L[lang].home, path: lang === 'fr' ? '/' : '/en/' })
const list = (items) => `<ul class="mz-ex-pitfalls">
      ${items.map((item) => `<li>${item}</li>`).join('\n      ')}
    </ul>`
const section = (id, title, body, first = false) => `
  <section style="margin-top:${first ? 44 : 48}px" aria-labelledby="${id}"><h2 class="mz-h2" id="${id}">${title}</h2>
    ${body}
  </section>`
const intro = (eyebrow, h1, lead) => `
  <div class="mz-eb" style="margin-top:24px"><span class="mz-eb-d"></span><span class="mz-eb-l"></span><span class="mz-eb-t">${eyebrow}</span></div>
  <h1 class="mz-h1" style="margin-top:18px">${h1}</h1>
  <p class="mz-lead" style="margin-top:20px">${lead}</p>`
const exerciseLinks = (exercises, level) => exercises.filter((ex) => ex.level === level).map((ex) => `<a href="${ex.path}">${esc(ex.title)}</a>`).join(', ')

/* ------------------------------------------------------------------ */
/* BTS SIO                                                             */

export function btsPage(lang, exercises) {
  const fr = lang === 'fr'
  const path = AUDIENCE_PATHS.bts[lang]
  const page = {
    path, fr: AUDIENCE_PATHS.bts.fr, en: AUDIENCE_PATHS.bts.en,
    title: fr ? 'Meriz pour le BTS SIO : concevoir une base de données en SLAM' : 'Meriz for the French BTS SIO: designing a database in the SLAM option',
    description: fr
      ? 'Ce que le référentiel du BTS SIO demande sur les bases de données, option SLAM, et comment Meriz s’en sert : MCD, MLD, script SQL, code Laravel et Symfony.'
      : 'What the French BTS SIO vocational degree asks about databases in its SLAM option, and how Meriz covers it: conceptual model, tables, SQL, Laravel and Symfony code.',
    crumbs: [home(lang), { name: fr ? 'Meriz pour le BTS SIO' : 'Meriz for the BTS SIO', path }],
  }
  page.jsonLd = [breadcrumbLd(page), techArticleLd(page, lang)]
  page.sources = sourcesNote(lang, ['rncp'])
  const main = fr
    ? intro('Pour les étudiants', 'Meriz pour le BTS SIO', 'En option SLAM, vous concevez des bases de données et les applications qui s’en servent. Meriz couvre la partie conception : du dictionnaire des données au script SQL, puis au code d’un framework. Gratuit, sans compte obligatoire.')
      + section('referentiel', 'Ce que dit le référentiel', `
    <p class="mz-ex-text">La fiche officielle du diplôme, <a href="${SOURCES.rncp}">RNCP40792 sur le site de France compétences</a>, range la conception de bases dans le bloc 3 de l’option B, « Conception et développement d’applications ». Sous l’activité « Gérer les données », elle cite :</p>
    ${list(['exploiter des données à l’aide d’un langage de requêtes ;', 'développer des fonctionnalités applicatives au sein d’un système de gestion de base de données ;', 'concevoir ou adapter une base de données.'])}
    <p class="mz-ex-text">Le même bloc parle de modéliser une solution applicative et d’exploiter les ressources d’un framework. Le référentiel ne nomme pas de méthode de modélisation : c’est votre enseignant qui la choisit. Si c’est Merise, la suite de cette page vous concerne.</p>
    <p class="mz-small">Fiche lue le ${VERIFIED.fr}.</p>`, true)
      + section('chaine', 'Du besoin à la base, dans un seul outil', list([
        `<strong>Le dictionnaire des données.</strong> Chaque propriété y est définie une fois, avant d’être placée. L’<a href="${L.fr.merise}#epuration">épuration</a> propose les synonymes et les redondances à écarter.`,
        `<strong>Le MCD.</strong> Entités, associations, <a href="${GUIDE_PATHS.cardinalities.fr}">cardinalités</a>, héritage, (R) et CIF. La vérification signale chaque erreur et mène à l’élément concerné.`,
        `<strong>Le MLD et le script SQL.</strong> Les tables sortent des règles de passage, pour MySQL ou PostgreSQL. <a href="${CONVERSION_PATHS.sql.fr}">Le détail règle par règle</a>.`,
        '<strong>Le code.</strong> Migrations et modèles Eloquent pour Laravel, entités Doctrine pour Symfony, dans l’interface Complet. C’est le lien avec la partie « framework » du bloc.',
      ]))
      + section('exercices', 'Par où commencer', `
    <p class="mz-ex-text">Douze <a href="${L.fr.index}">exercices corrigés</a>, chacun avec ses règles de gestion et ses pièges :</p>
    ${list([`pour débuter : ${exerciseLinks(exercises, 'debuter')} ;`, `pour s’entraîner : ${exerciseLinks(exercises, 'entrainer')} ;`, `pour approfondir : ${exerciseLinks(exercises, 'approfondir')}.`])}
    <p class="mz-ex-text">Les mots de la méthode sont dans le <a href="${GUIDE_PATHS.glossary.fr}">glossaire Merise</a>.</p>`)
      + section('classe', 'En classe et en épreuve', list([
        'Votre professeur peut créer une classe : vous la rejoignez avec un code, et vous rendez vos devoirs depuis l’outil.',
        'En mode examen, vous n’atteignez que votre devoir, avec les outils que le professeur a laissés. Les sorties d’onglet sont notées dans un journal qu’il lit.',
        `Sur un poste du lycée, Meriz s’ouvre dans le navigateur, sans installation. Le <a href="${PAGES.download.fr}">logiciel de bureau</a> (Windows, macOS, Linux) marche aussi hors ligne.`,
      ]))
      + section('limites', 'Ce que Meriz ne fait pas', list([
        'Il ne fait pas tourner de base de données. Pour tester vos requêtes, exécutez le script dans MySQL ou PostgreSQL.',
        'Il ne remplit pas les tables : le jeu d’essai reste à écrire.',
        'Il ne prépare pas le dossier de l’épreuve. Il produit le schéma et le script que vous y mettez, en image PNG, SVG ou PDF et en fichier .sql.',
      ]) + `
    <div style="margin-top:28px"><a class="mz-btn mz-btn-p" href="${APP}?lang=fr">Ouvrir Meriz</a></div>`)
    : intro('For students', 'Meriz for the BTS SIO', 'The BTS SIO is a French two-year vocational degree in IT. In its SLAM option, students design databases and the applications that use them. Meriz covers the design part: from the data dictionary to the SQL script, then to framework code. Free, no account required.')
      + section('referentiel', 'What the official framework says', `
    <p class="mz-ex-text">The degree’s official record, <a href="${SOURCES.rncp}">RNCP40792 on the France compétences site</a> (in French), places database design in block 3 of option B, “Application design and development”. Under the activity “Managing data”, it lists:</p>
    ${list(['working with data through a query language;', 'developing application features inside a database management system;', 'designing or adapting a database.'])}
    <p class="mz-ex-text">The same block mentions modelling an application and using a framework’s resources. The framework names no modelling method: the teacher chooses. When it is Merise, the rest of this page applies.</p>
    <p class="mz-small">Record read on ${VERIFIED.en}.</p>`, true)
      + section('chaine', 'From needs to database, in one tool', list([
        `<strong>The data dictionary.</strong> Each property is defined once, before it is placed. The <a href="${L.en.merise}#epuration">cleanup</a> suggests synonyms and redundancies to remove.`,
        `<strong>The conceptual model.</strong> Entities, relationships, <a href="${GUIDE_PATHS.cardinalities.en}">cardinalities</a>, inheritance, (R) and CIF. The check flags every error and takes you to the element.`,
        `<strong>The logical model and SQL script.</strong> Tables come from the mapping rules, for MySQL or PostgreSQL. <a href="${CONVERSION_PATHS.sql.en}">Each rule in detail</a>.`,
        '<strong>The code.</strong> Laravel migrations and Eloquent models, Doctrine entities for Symfony, in the Complete interface. That is the link with the “framework” part of the block.',
      ]))
      + section('exercices', 'Where to start', `
    <p class="mz-ex-text">Twelve <a href="${L.en.index}">solved exercises</a>, each with its business rules and common mistakes:</p>
    ${list([`to begin: ${exerciseLinks(exercises, 'debuter')};`, `to practise: ${exerciseLinks(exercises, 'entrainer')};`, `to go further: ${exerciseLinks(exercises, 'approfondir')}.`])}
    <p class="mz-ex-text">The words of the method are in the <a href="${GUIDE_PATHS.glossary.en}">Merise glossary</a>.</p>`)
      + section('classe', 'In class and in exams', list([
        'Your teacher can create a class: you join it with a code and hand in your work from the app.',
        'In exam mode you only reach your assignment, with the tools the teacher left on. Leaving the tab is recorded in a log the teacher reads.',
        `On a school computer, Meriz opens in the browser with nothing to install. The <a href="${PAGES.download.en}">desktop app</a> (Windows, macOS, Linux) also works offline.`,
      ]))
      + section('limites', 'What Meriz does not do', list([
        'It does not run a database. To test your queries, run the script in MySQL or PostgreSQL.',
        'It does not fill the tables: the test data is yours to write.',
        'It does not prepare your exam file. It produces the diagram and the script you put in it, as PNG, SVG or PDF and as a .sql file.',
      ]) + `
    <div style="margin-top:28px"><a class="mz-btn mz-btn-p" href="${APP}?lang=en">Open Meriz</a></div>`)
  return document(lang, page, main)
}

/* ------------------------------------------------------------------ */
/* BUT Informatique                                                    */

export function butPage(lang, exercises) {
  const fr = lang === 'fr'
  const path = AUDIENCE_PATHS.but[lang]
  const page = {
    path, fr: AUDIENCE_PATHS.but.fr, en: AUDIENCE_PATHS.but.en,
    title: fr ? 'Meriz pour le BUT Informatique : R1.05, SAÉ 1.04 et la suite' : 'Meriz for the French BUT in computer science: database modules',
    description: fr
      ? 'Ce que le programme national du BUT Informatique demande en conception de bases de données, de R1.05 à R4.03, et ce que Meriz apporte à chaque étape.'
      : 'What the national programme of the French BUT in computer science asks about database design, from R1.05 to R4.03, and what Meriz brings at each step.',
    crumbs: [home(lang), { name: fr ? 'Meriz pour le BUT Informatique' : 'Meriz for the BUT', path }],
  }
  page.jsonLd = [breadcrumbLd(page), techArticleLd(page, lang)]
  page.sources = sourcesNote(lang, ['butProgramme', 'butBo2022'])
  const source = fr
    ? `<a href="${SOURCES.but}">programme national du BUT Informatique</a> (2022, mis à jour en 2023)`
    : `<a href="${SOURCES.but}">national programme of the BUT in computer science</a> (2022, updated 2023, in French)`
  const main = fr
    ? intro('Pour les étudiants', 'Meriz pour le BUT Informatique', 'Le BUT pose la conception de bases de données dès le premier semestre, puis y revient. Voici où, d’après le texte officiel, et ce que Meriz fait à chaque étape.')
      + section('programme', 'Où sont les bases de données dans le programme', `
    <p class="mz-ex-text">D’après le ${source} :</p>
    ${list([
      '<strong>R1.05, Introduction aux bases de données et SQL</strong> (36 heures dont 18 de TP). Ses savoirs commencent par « modèle conceptuel de données et traduction vers le modèle relationnel », avec contraintes simples et redondance.',
      '<strong>SAÉ 1.04, Création d’une base de données.</strong> À partir du besoin d’un client, on rend un jeu de données, un modèle de données, un rapport et un script de création.',
      '<strong>R2.06, Exploitation d’une base de données</strong> : SQL avancé, visualisation, premiers droits d’administration.',
      '<strong>R4.03, Qualité et au-delà du relationnel</strong>, en deuxième année : qualité de schéma et normalisation.',
    ])}
    <p class="mz-small">Programme lu le ${VERIFIED.fr}. Les numéros et volumes peuvent varier d’un IUT à l’autre pour les heures fixées localement.</p>`, true)
      + section('sae', 'La SAÉ 1.04 avec Meriz', list([
        '<strong>Le modèle de données.</strong> Le MCD et le MLD, exportés en PNG, SVG ou PDF pour le rapport.',
        `<strong>Le script de création.</strong> Le CREATE TABLE complet, en fichier .sql, pour MySQL ou PostgreSQL. <a href="${CONVERSION_PATHS.sql.fr}">Chaque règle de passage expliquée</a>.`,
        '<strong>Le travail en groupe.</strong> Plusieurs personnes éditent le même MCD en même temps, avec les curseurs des autres à l’écran.',
        '<strong>Le jeu de données</strong> reste à faire à part : Meriz ne remplit pas les tables.',
      ]))
      + section('suite', 'Plus tard dans la formation', list([
        `Pour R4.03, le guide <a href="${GUIDE_PATHS.normalization.fr}">normalisation</a> part d’une table et monte jusqu’à la 3FN, puis compare avec ce que donne un MCD.`,
        '<strong>Code Laravel et Symfony</strong> : migrations et modèles, ou entités Doctrine, tirés du même modèle, dans l’interface Complet.',
        `Une base existante sans schéma ? <a href="${L.fr.sql}">Collez son script SQL</a> pour en tirer un MCD à relire.`,
      ]))
      + section('exercices', 'Pour s’entraîner', `
    <p class="mz-ex-text">Les <a href="${L.fr.index}">exercices corrigés</a> du niveau « approfondir » vont jusqu’à l’héritage, aux ternaires et aux CIF : ${exerciseLinks(exercises, 'approfondir')}. Les <a href="${GUIDE_PATHS.cardinalities.fr}">cardinalités</a> ont leur guide, et les mots de la méthode leur <a href="${GUIDE_PATHS.glossary.fr}">glossaire</a>.</p>
    <div style="margin-top:28px"><a class="mz-btn mz-btn-p" href="${APP}?lang=fr">Ouvrir Meriz</a></div>`)
    : intro('For students', 'Meriz for the BUT in computer science', 'The BUT is a three-year French university degree in technology. In computer science, database design starts in the first semester and comes back later. Here is where, according to the official text, and what Meriz does at each step.')
      + section('programme', 'Where databases sit in the programme', `
    <p class="mz-ex-text">According to the ${source}:</p>
    ${list([
      '<strong>R1.05, Introduction to databases and SQL</strong> (36 hours, 18 of them lab work). Its content starts with “conceptual data model and translation into the relational model”, with simple constraints and redundancy.',
      '<strong>SAÉ 1.04, Creating a database.</strong> Starting from a client’s need, students hand in a data set, a data model, a report and a creation script.',
      '<strong>R2.06, Using a database</strong>: advanced SQL, visualisation, first administration rights.',
      '<strong>R4.03, Quality and beyond the relational model</strong>, in the second year: schema quality and normalization.',
    ])}
    <p class="mz-small">Programme read on ${VERIFIED.en}. Numbering and hours set locally may vary between institutes.</p>`, true)
      + section('sae', 'SAÉ 1.04 with Meriz', list([
        '<strong>The data model.</strong> The conceptual and logical models, exported as PNG, SVG or PDF for the report.',
        `<strong>The creation script.</strong> The full CREATE TABLE as a .sql file, for MySQL or PostgreSQL. <a href="${CONVERSION_PATHS.sql.en}">Each mapping rule explained</a>.`,
        '<strong>Group work.</strong> Several people edit the same model at once, with each other’s cursors on screen.',
        '<strong>The data set</strong> is still yours to make: Meriz does not fill the tables.',
      ]))
      + section('suite', 'Later in the degree', list([
        `For R4.03, the <a href="${GUIDE_PATHS.normalization.en}">normalization</a> guide starts from one table up to 3NF, then compares with what a conceptual model gives.`,
        '<strong>Laravel and Symfony code</strong>: migrations and models, or Doctrine entities, from the same model, in the Complete interface.',
        `An existing database with no diagram? <a href="${L.en.sql}">Paste its SQL script</a> to get a conceptual model to review.`,
      ]))
      + section('exercices', 'To practise', `
    <p class="mz-ex-text">The “go further” <a href="${L.en.index}">solved exercises</a> cover inheritance, ternary relationships and CIFs: ${exerciseLinks(exercises, 'approfondir')}. <a href="${GUIDE_PATHS.cardinalities.en}">Cardinalities</a> have their own guide, and the method’s words their <a href="${GUIDE_PATHS.glossary.en}">glossary</a>.</p>
    <div style="margin-top:28px"><a class="mz-btn mz-btn-p" href="${APP}?lang=en">Open Meriz</a></div>`)
  return document(lang, page, main)
}

/* ------------------------------------------------------------------ */
/* Professeurs                                                         */

export function teachersPage(lang) {
  const fr = lang === 'fr'
  const path = AUDIENCE_PATHS.teachers[lang]
  const page = {
    path, fr: AUDIENCE_PATHS.teachers.fr, en: AUDIENCE_PATHS.teachers.en,
    title: fr ? 'Enseigner Merise avec Meriz : classes, devoirs, examen' : 'Teaching Merise with Meriz: classes, assignments, exams',
    description: fr
      ? 'Pour les professeurs : une séance de modélisation avec Meriz, de la création de la classe à la correction, le mode examen, et ce que l’outil ne fait pas.'
      : 'For teachers: a data modelling lesson with Meriz, from creating the class to marking, the exam mode, and what the tool does not do.',
    crumbs: [home(lang), { name: fr ? 'Pour les professeurs' : 'For teachers', path }],
  }
  page.jsonLd = [breadcrumbLd(page), techArticleLd(page, lang)]
  page.sources = sourcesNote(lang, ['rncp', 'butProgramme'])
  const main = fr
    ? intro('Pour les professeurs', 'Enseigner Merise avec Meriz', 'Une classe, des devoirs, un suivi pendant la séance et une correction sur le schéma lui-même. Gratuit, dans le navigateur, sans rien installer dans la salle.')
      + section('demarrer', 'Ouvrir votre espace', `
    <p class="mz-ex-text">Créez un compte, choisissez Professeur et confirmez une adresse scolaire ou universitaire : l’espace professeur s’active. Vous créez ensuite une classe, et vos élèves la rejoignent avec son code.</p>
    <p class="mz-ex-text">Votre établissement utilise une adresse que Meriz ne reconnaît pas ? À l’inscription ou depuis votre profil, demandez une vérification : indiquez votre établissement, l’éditeur vérifie à la main et vous répond par email.</p>
    <p class="mz-ex-text">Pour une SAE ou un module partagé, invitez vos collègues comme co-profs par leur adresse email. Vous cochez ce que chacun peut faire : corriger, créer les devoirs, gérer les élèves, gérer les cours. Chaque note indique qui l’a donnée.</p>`, true)
      + section('seance', 'Une séance, de bout en bout', list([
        `<strong>Préparer.</strong> Un devoir porte un énoncé, une image facultative, une base de départ et un corrigé. Partez d’un des <a href="${L.fr.index}">douze exercices corrigés</a> ou de votre propre sujet. Vous réglez l’interface de l’élève, Débutant ou Complet, et vous la prévisualisez. Votre cours nomme la clé id dans chaque table, ou met les tables au pluriel ? Fixez les <a href="${CONVERSION_PATHS.sql.fr}#conventions">conventions du modèle</a> dans l’onglet « Conventions du devoir » : clés en place_id ou id_place, tables au pluriel, notation PK/FK. Elles s’appliquent au travail de chaque élève, base comprise, et vous pouvez les imposer. Un rendu fait avec d’autres conventions est signalé à la correction. Pour débuter sans serveur, choisissez <a href="/sqlite-pour-debuter.html">SQLite</a> : l’élève télécharge sa base en un clic.`,
        '<strong>Expliquer.</strong> Les cours se composent de blocs, texte, images, vidéos, audios et exemples, publiés à la classe quand ils sont prêts.',
        '<strong>Suivre.</strong> Quand le suivi est ouvert, vous voyez le travail avancer pendant la séance, et vous pouvez entrer dans le modèle d’un élève pour corriger à deux.',
        '<strong>Corriger.</strong> Le rendu se compare au corrigé : ce qui correspond, ce qui manque, ce qui diffère. C’est une aide : un même énoncé admet souvent plusieurs modèles justes, et la note reste la vôtre. Un fil de discussion, des bulles sur le schéma et un crayon partagé servent au retour.',
      ]))
      + section('examen', 'Le mode examen', `
    <p class="mz-ex-text">Pendant l’épreuve, l’élève n’atteint que son devoir. Vous choisissez les outils laissés ouverts (cours, copier, exports), et vous lisez le journal : début, enregistrements, rendu, sorties d’onglet. Le verrou est tenu par le serveur, pas par la page.</p>
    <p class="mz-ex-text">Une page web ne verrouille pas l’ordinateur. Les sorties d’onglet sont signalées par le navigateur : elles sont indicatives, pas une preuve.</p>`)
      + section('annee', 'D’une année à l’autre', `
    <p class="mz-ex-text">« Préparer une nouvelle année » recrée vos classes avec de nouveaux codes. Les anciens élèves, rendus, notes et sessions ne sont pas copiés. Les ressources choisies reviennent en brouillon.</p>`)
      + section('limites', 'Ce que Meriz ne fait pas', list([
        'Pas encore de rattachement par la connexion de votre établissement : chacun crée son compte, et les élèves rejoignent la classe par code.',
        'Pas de liaison avec un ENT ou un logiciel de notes : les notes se lisent dans Meriz.',
        'Pas de base de données qui tourne : Meriz produit le script SQL, que l’élève exécute dans MySQL ou PostgreSQL.',
      ]) + `
    <p class="mz-ex-text">Toutes les fonctions sont sur la page <a href="${PAGES.features.fr}">Fonctionnalités</a>. Une question, une demande pour votre classe : <a href="${PAGES.contact.fr}">écrivez-nous</a>. Pour vos élèves, voyez aussi <a href="${AUDIENCE_PATHS.bts.fr}">Meriz pour le BTS SIO</a> et <a href="${AUDIENCE_PATHS.but.fr}">pour le BUT Informatique</a>.</p>
    <div style="margin-top:28px"><a class="mz-btn mz-btn-p" href="${APP}?lang=fr">Ouvrir Meriz</a></div>`)
    : intro('For teachers', 'Teaching Merise with Meriz', 'A class, assignments, live follow-up during the lesson, and feedback on the diagram itself. Free, in the browser, nothing to install in the room.')
      + section('demarrer', 'Opening your space', `
    <p class="mz-ex-text">Create an account, choose Teacher and confirm a school or university address: the teacher space switches on. You then create a class, and your students join it with its code.</p>
    <p class="mz-ex-text">Does your school use an address Meriz does not recognise? When you sign up or from your profile, request a verification: name your school, and the publisher checks it by hand and answers you by email.</p>
    <p class="mz-ex-text">For a shared project or module, invite your colleagues as co-teachers by their email address. You tick what each one may do: mark, create assignments, manage students, manage lessons. Every mark shows who gave it.</p>`, true)
      + section('seance', 'A lesson, start to finish', list([
        `<strong>Prepare.</strong> An assignment holds a brief, an optional image, a starting model and a solution. Start from one of the <a href="${L.en.index}">twelve solved exercises</a> or your own case. You set the student’s interface, Beginner or Complete, and preview it. Does your course name the key id in every table, or use plural table names? Set the <a href="${CONVERSION_PATHS.sql.en}#conventions">model conventions</a> in the “Assignment conventions” tab: keys like place_id or id_place, plural tables, PK/FK notation. They apply to each student’s work, starting model included, and you can enforce them. A submission made with other conventions is flagged when you mark it. To start without a server, choose <a href="/en/sqlite-for-beginners.html">SQLite</a>: students download their database in one click.`,
        '<strong>Explain.</strong> Lessons are made of blocks, text, images, videos, audio and examples, published to the class when ready.',
        '<strong>Follow.</strong> When tracking is open, you see work progress during the lesson, and you can step into a student’s model to fix it together.',
        '<strong>Mark.</strong> The submission is compared with the solution: what matches, what is missing, what differs. It is a help: one brief often allows several correct models, and the mark stays yours. A discussion thread, bubbles on the diagram and a shared pen carry your feedback.',
      ]))
      + section('examen', 'Exam mode', `
    <p class="mz-ex-text">During the exam, students only reach their assignment. You choose which tools stay open (lessons, copy, exports), and you read the log: start, saves, submission, tab exits. The lock is held by the server, not by the page.</p>
    <p class="mz-ex-text">A web page cannot lock a computer. Tab exits are reported by the browser: they are indicative, not proof.</p>`)
      + section('annee', 'From one year to the next', `
    <p class="mz-ex-text">“Prepare a new academic year” recreates your classes with new join codes. Previous students, submissions, grades and sessions are not copied. The resources you select come back as drafts.</p>`)
      + section('limites', 'What Meriz does not do', list([
        'No sign-in through your institution yet: everyone creates an account, and students join the class by code.',
        'No link to a school platform or grade book: marks are read in Meriz.',
        'No running database: Meriz produces the SQL script, which students run in MySQL or PostgreSQL.',
      ]) + `
    <p class="mz-ex-text">Every feature is on the <a href="${PAGES.features.en}">Features</a> page. A question or a request for your class: <a href="${PAGES.contact.en}">write to us</a>. For your students, see also <a href="${AUDIENCE_PATHS.bts.en}">Meriz for the BTS SIO</a> and <a href="${AUDIENCE_PATHS.but.en}">for the BUT</a>.</p>
    <div style="margin-top:28px"><a class="mz-btn mz-btn-p" href="${APP}?lang=en">Open Meriz</a></div>`)
  return document(lang, page, main)
}
