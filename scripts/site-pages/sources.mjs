/**
 * Sources et bibliographie. Chaque adresse extérieure citée par les pages
 * générées vit ici, une seule fois : la page /sources.html la liste, et
 * les autres pages la citent par sa clé (sourceUrl, sourcesNote).
 *
 * Chaque lien a été ouvert avant d'être écrit (date dans CHECKED). Un
 * livre sans copie libre est cité avec son ISBN et sa notice de
 * bibliothèque, jamais avec un lien marchand.
 */
import { L, ORIGIN, breadcrumbLd, document, esc, updatedOf } from './layout.mjs'

export const SOURCES_PATH = { fr: '/sources.html', en: '/en/sources.html' }
const CHECKED = { fr: '30 novembre 2026', en: '30 November 2026' }

/*
 * Une valeur { fr, en } change selon la langue de la page : article
 * Wikipédia dans la langue du lecteur, par exemple. `base` : Meriz s'en
 * sert vraiment (règles, formats, types). Sans `base` : lecture conseillée.
 */
const WIKIPEDIA = { fr: 'Wikipédia', en: 'Wikipedia' }

const S = {
  /* Merise */
  wikiMerise: {
    theme: 'merise', base: true,
    url: { fr: 'https://fr.wikipedia.org/wiki/Merise_(informatique)', en: 'https://en.wikipedia.org/wiki/Merise' },
    title: { fr: 'Merise (informatique)', en: 'Merise' }, by: WIKIPEDIA, lang: { fr: 'fr', en: 'en' },
    text: {
      fr: 'La porte d’entrée : l’équipe d’Aix-en-Provence à l’origine de la méthode, le projet du ministère de l’Industrie au début des années 1980, les niveaux conceptuel, logique et physique. L’article cite les ouvrages de référence avec leur ISBN.',
      en: 'A short entry point in English: the three stages of the data view, conceptual, logical and physical, and the method’s use in France from the early 1980s. The French article is far more detailed.',
    },
  },
  merise1983: {
    theme: 'merise', base: true,
    catalogue: 'https://www.sudoc.fr/021911444',
    title: { fr: 'La méthode Merise, tome 1 : Principes et outils', en: 'La méthode Merise, volume 1: Principes et outils' },
    by: 'Hubert Tardieu, Arnold Rochfeld, René Colletti, Éditions d’Organisation', year: '1983', lang: 'fr', isbn: '2-7081-0551-5',
    text: {
      fr: 'Le livre fondateur, écrit par les auteurs de la méthode. La notice Sudoc dit quelles bibliothèques universitaires l’ont.',
      en: 'The founding book, by the authors of the method. The Sudoc record lists the French university libraries that hold it.',
    },
  },
  merise2: {
    theme: 'merise',
    url: 'https://pageperso.lis-lab.fr/bernard.espinasse/index.php/livre-merise',
    title: { fr: 'Ingénierie des systèmes d’information : Merise deuxième génération', en: 'Ingénierie des systèmes d’information : Merise deuxième génération' },
    by: 'Dominique Nanci, Bernard Espinasse et al., Vuibert, 4e édition', lang: 'fr', isbn: '2-7117-8674-9',
    text: {
      fr: 'Un manuel complet de Merise, du MCD aux traitements, par deux membres de l’équipe d’origine. Les auteurs ont récupéré leurs droits et le proposent en téléchargement gratuit sur cette page.',
      en: 'A complete Merise textbook, in French, by two members of the original team. The authors got their rights back and offer it as a free download on this page.',
    },
  },

  /* Modèle entité-association */
  chen1976: {
    theme: 'er', base: true,
    url: 'https://doi.org/10.1145/320434.320440',
    title: { fr: 'The Entity-Relationship Model: Toward a Unified View of Data', en: 'The Entity-Relationship Model: Toward a Unified View of Data' },
    by: 'Peter P. Chen, ACM Transactions on Database Systems', year: '1976', lang: 'en',
    text: {
      fr: 'L’article qui pose les entités, les associations et leurs cardinalités : le cadre du MCD.',
      en: 'The paper that introduced entities, relationships and their cardinalities: the frame of the conceptual model.',
    },
  },
  wikiEr: {
    theme: 'er',
    url: { fr: 'https://fr.wikipedia.org/wiki/Mod%C3%A8le_entit%C3%A9-association', en: 'https://en.wikipedia.org/wiki/Entity%E2%80%93relationship_model' },
    title: { fr: 'Modèle entité-association', en: 'Entity–relationship model' }, by: WIKIPEDIA, lang: { fr: 'fr', en: 'en' },
    text: {
      fr: 'Les notions du modèle, ses principales notations et son histoire.',
      en: 'The concepts of the model, its main notations and its history.',
    },
  },

  /* Modèle relationnel et normalisation */
  codd1970: {
    theme: 'relational', base: true,
    url: 'https://doi.org/10.1145/362384.362685',
    title: { fr: 'A Relational Model of Data for Large Shared Data Banks', en: 'A Relational Model of Data for Large Shared Data Banks' },
    by: 'Edgar F. Codd, Communications of the ACM', year: '1970', lang: 'en',
    text: {
      fr: 'L’article qui fonde le modèle relationnel : des relations, des clés, et l’idée de séparer les données de leur rangement sur disque. Le MLD de Meriz en applique les notions : relation, clé primaire, clé étrangère.',
      en: 'The paper that founded the relational model: relations, keys, and the idea of separating data from how it is stored. The logical model in Meriz applies its concepts: relation, primary key, foreign key.',
    },
  },
  codd1971: {
    theme: 'relational', base: true,
    url: 'https://research.ibm.com/publications/normalized-data-base-structure-a-brief-tutorial',
    title: { fr: 'Normalized Data Base Structure: A Brief Tutorial', en: 'Normalized Data Base Structure: A Brief Tutorial' },
    by: 'Edgar F. Codd, IBM Research', year: '1971', lang: 'en',
    text: {
      fr: 'Le tutoriel de Codd sur la structure normalisée d’une base, publié par IBM Research.',
      en: 'Codd’s tutorial on normalised database structure, published by IBM Research.',
    },
  },
  kent1983: {
    theme: 'relational',
    url: 'https://www.bkent.net/Doc/simple5.htm',
    title: { fr: 'A Simple Guide to Five Normal Forms in Relational Database Theory', en: 'A Simple Guide to Five Normal Forms in Relational Database Theory' },
    by: 'William Kent, Communications of the ACM', year: '1983', lang: 'en',
    doi: 'https://doi.org/10.1145/358024.358054',
    text: {
      fr: 'Les cinq formes normales expliquées en quelques pages, chacune avec un exemple. Copie libre sur le site de l’auteur, version publiée par son DOI.',
      en: 'The five normal forms explained in a few pages, each with an example. Free copy on the author’s site, published version through its DOI.',
    },
  },
  wikiNormal: {
    theme: 'relational',
    url: { fr: 'https://fr.wikipedia.org/wiki/Forme_normale_(bases_de_donn%C3%A9es_relationnelles)', en: 'https://en.wikipedia.org/wiki/Database_normalization' },
    title: { fr: 'Forme normale (bases de données relationnelles)', en: 'Database normalization' }, by: WIKIPEDIA, lang: { fr: 'fr', en: 'en' },
    text: {
      fr: 'Chaque forme normale avec sa définition, de la 1FN à la forme de Boyce-Codd et au-delà.',
      en: 'Each normal form with its definition, from 1NF to Boyce-Codd normal form and beyond.',
    },
  },
  wikiRelational: {
    theme: 'relational',
    url: { fr: 'https://fr.wikipedia.org/wiki/Mod%C3%A8le_relationnel', en: 'https://en.wikipedia.org/wiki/Relational_model' },
    title: { fr: 'Modèle relationnel', en: 'Relational model' }, by: WIKIPEDIA, lang: { fr: 'fr', en: 'en' },
    text: {
      fr: 'Relations, attributs, clés primaires et étrangères : le vocabulaire du MLD, défini simplement.',
      en: 'Relations, attributes, primary and foreign keys: the vocabulary of the logical model, plainly defined.',
    },
  },

  /* SQL */
  isoSql: {
    theme: 'sql', base: true,
    url: 'https://www.iso.org/standard/76584.html',
    title: { fr: 'ISO/IEC 9075-2:2023, SQL/Foundation', en: 'ISO/IEC 9075-2:2023, SQL/Foundation' },
    by: 'ISO/IEC', year: '2023', lang: 'en',
    text: {
      fr: 'La norme du langage SQL, dont la partie 2 décrit CREATE TABLE, les clés et les contraintes. Le texte est payant : la page ISO en donne le résumé et l’édition en vigueur.',
      en: 'The SQL language standard. Part 2 covers CREATE TABLE, keys and constraints. The text is paid: the ISO page gives the summary and the current edition.',
    },
  },
  pgConstraints: {
    theme: 'sql', base: true,
    url: 'https://www.postgresql.org/docs/current/ddl-constraints.html',
    title: { fr: 'PostgreSQL : Constraints', en: 'PostgreSQL: Constraints' }, by: 'PostgreSQL Global Development Group', lang: 'en',
    text: {
      fr: 'Clés primaires, clés étrangères, unicité et actions ON DELETE, telles que PostgreSQL les applique. Le script PostgreSQL de Meriz s’écrit d’après cette page.',
      en: 'Primary keys, foreign keys, uniqueness and ON DELETE actions as PostgreSQL applies them. The PostgreSQL script in Meriz is written from this page.',
    },
  },
  pgTypes: {
    theme: 'sql', base: true,
    url: 'https://www.postgresql.org/docs/current/datatype.html',
    title: { fr: 'PostgreSQL : Data Types', en: 'PostgreSQL: Data Types' }, by: 'PostgreSQL Global Development Group', lang: 'en',
    text: {
      fr: 'Les types de PostgreSQL. C’est la référence du passage des types conceptuels de Meriz (texte, entier, date…) aux types SQL du MPD.',
      en: 'The PostgreSQL types. They are the reference for turning the conceptual types of Meriz (text, integer, date…) into the SQL types of the physical model.',
    },
  },
  mysqlForeignKeys: {
    theme: 'sql', base: true,
    url: 'https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html',
    title: { fr: 'MySQL 8.4 : FOREIGN KEY Constraints', en: 'MySQL 8.4: FOREIGN KEY Constraints' }, by: 'Oracle', lang: 'en',
    text: {
      fr: 'Les clés étrangères de MySQL, avec leurs conditions (moteur InnoDB, colonnes de même type, index). Le script MySQL de Meriz les respecte.',
      en: 'Foreign keys in MySQL, with their requirements (InnoDB engine, matching column types, indexes). The MySQL script in Meriz follows them.',
    },
  },
  mysqlTypes: {
    theme: 'sql', base: true,
    url: 'https://dev.mysql.com/doc/refman/8.4/en/data-types.html',
    title: { fr: 'MySQL 8.4 : Data Types', en: 'MySQL 8.4: Data Types' }, by: 'Oracle', lang: 'en',
    text: {
      fr: 'Les types de MySQL, et leurs tailles. Même rôle que la page PostgreSQL pour le MPD.',
      en: 'The MySQL types and their sizes. Same role as the PostgreSQL page for the physical model.',
    },
  },
  wikiSql: {
    theme: 'sql',
    url: { fr: 'https://fr.wikipedia.org/wiki/Structured_Query_Language', en: 'https://en.wikipedia.org/wiki/SQL' },
    title: { fr: 'Structured Query Language', en: 'SQL' }, by: WIKIPEDIA, lang: { fr: 'fr', en: 'en' },
    text: {
      fr: 'L’histoire du langage et de sa normalisation.',
      en: 'The history of the language and of its standardisation.',
    },
  },

  /* UML */
  omgUml: {
    theme: 'uml', base: true,
    url: 'https://www.omg.org/spec/UML/2.5.1',
    title: { fr: 'Unified Modeling Language, version 2.5.1', en: 'Unified Modeling Language, version 2.5.1' }, by: 'Object Management Group', year: '2017', lang: 'en',
    text: {
      fr: 'La spécification officielle, en accès libre. La vue UML de Meriz en suit les noms : classe, multiplicité, classe d’association, composition, généralisation.',
      en: 'The official specification, free to read. The UML view in Meriz follows its terms: class, multiplicity, association class, composition, generalisation.',
    },
  },
  wikiClass: {
    theme: 'uml',
    url: { fr: 'https://fr.wikipedia.org/wiki/Diagramme_de_classes', en: 'https://en.wikipedia.org/wiki/Class_diagram' },
    title: { fr: 'Diagramme de classes', en: 'Class diagram' }, by: WIKIPEDIA, lang: { fr: 'fr', en: 'en' },
    text: {
      fr: 'Une présentation plus courte que la spécification, avec des exemples de diagrammes.',
      en: 'A shorter introduction than the specification, with example diagrams.',
    },
  },

  /* Programmes officiels */
  rncp: {
    theme: 'programmes', base: true,
    url: 'https://www.francecompetences.fr/recherche/rncp/40792/',
    title: { fr: 'RNCP40792 : BTS Services informatiques aux organisations', en: 'RNCP40792: BTS Services informatiques aux organisations' }, by: 'France compétences', lang: 'fr',
    text: {
      fr: 'La fiche officielle du BTS SIO. Le bloc 3 de l’option B demande de concevoir ou adapter une base de données et de l’exploiter en SQL.',
      en: 'The official record of the French BTS SIO. Block 3 of option B asks students to design or adapt a database and to query it in SQL.',
    },
  },
  butProgramme: {
    theme: 'programmes', base: true,
    url: 'https://www.enseignementsup-recherche.gouv.fr/sites/default/files/2023-12/informatique-30855.pdf',
    title: { fr: 'Programme national du BUT Informatique', en: 'National programme of the BUT in computer science' }, by: 'Ministère de l’Enseignement supérieur et de la Recherche', year: '2023', lang: 'fr',
    text: {
      fr: 'Le programme en vigueur. La ressource R1.05 commence par le modèle conceptuel de données et sa traduction vers le modèle relationnel.',
      en: 'The programme in force. Module R1.05 starts with the conceptual data model and its translation into the relational model.',
    },
  },
  butBo2022: {
    theme: 'programmes',
    url: 'https://www.enseignementsup-recherche.gouv.fr/fr/bo/22/Special4/ESRS2211617A.htm',
    title: { fr: 'Bulletin officiel spécial n° 4 du 26 mai 2022', en: 'Bulletin officiel spécial no. 4, 26 May 2022' }, by: 'Ministère de l’Enseignement supérieur et de la Recherche', year: '2022', lang: 'fr',
    text: {
      fr: 'L’arrêté du 15 avril 2022 qui a créé les programmes nationaux du BUT, avec leurs annexes par spécialité.',
      en: 'The order of 15 April 2022 that created the national BUT programmes, with one annex per field.',
    },
  },

  /* Générateurs de code */
  laravelMigrations: {
    theme: 'frameworks', base: true,
    url: 'https://laravel.com/docs/migrations',
    title: { fr: 'Laravel : Database Migrations', en: 'Laravel: Database Migrations' }, by: 'Laravel', lang: 'en',
    text: {
      fr: 'La syntaxe des migrations que Meriz écrit pour Laravel : tables, colonnes, clés étrangères.',
      en: 'The migration syntax Meriz writes for Laravel: tables, columns, foreign keys.',
    },
  },
  laravelRelations: {
    theme: 'frameworks', base: true,
    url: 'https://laravel.com/docs/eloquent-relationships',
    title: { fr: 'Laravel : Eloquent Relationships', en: 'Laravel: Eloquent Relationships' }, by: 'Laravel', lang: 'en',
    text: {
      fr: 'Les méthodes de relation (hasMany, belongsTo, belongsToMany) que Meriz tire des cardinalités.',
      en: 'The relationship methods (hasMany, belongsTo, belongsToMany) Meriz derives from cardinalities.',
    },
  },
  laravelEloquent: {
    theme: 'frameworks',
    url: 'https://laravel.com/docs/eloquent#table-names',
    title: { fr: 'Laravel : Eloquent, conventions des modèles', en: 'Laravel: Eloquent model conventions' }, by: 'Laravel', lang: 'en',
    text: {
      fr: 'Une table au pluriel du nom de la classe, une clé primaire nommée id : les conventions qu’un cours tourné vers Laravel enseigne, et que le style Souple de Meriz accepte.',
      en: 'A table named after the plural of the class, a primary key named id: the conventions a Laravel-minded course teaches, which the Flexible style in Meriz accepts.',
    },
  },
  symfonyDoctrine: {
    theme: 'frameworks', base: true,
    url: 'https://symfony.com/doc/current/doctrine.html',
    title: { fr: 'Symfony : Databases and the Doctrine ORM', en: 'Symfony: Databases and the Doctrine ORM' }, by: 'Symfony', lang: 'en',
    text: {
      fr: 'Les entités Doctrine que Meriz génère pour Symfony, et la façon de créer le schéma à partir d’elles.',
      en: 'The Doctrine entities Meriz generates for Symfony, and how to build the schema from them.',
    },
  },

  sqliteTypes: {
    theme: 'sql', base: true,
    url: 'https://www.sqlite.org/datatype3.html',
    title: { fr: 'SQLite : Datatypes In SQLite', en: 'SQLite: Datatypes In SQLite' }, by: 'SQLite', lang: 'en',
    text: {
      fr: 'Les cinq affinités de type de SQLite (INTEGER, TEXT, REAL, NUMERIC, BLOB), les dates rangées en texte ISO 8601 et les booléens en 0 ou 1. Les types SQLite proposés par Meriz en viennent.',
      en: 'The five SQLite type affinities (INTEGER, TEXT, REAL, NUMERIC, BLOB), dates stored as ISO 8601 text and booleans as 0 or 1. The SQLite types Meriz proposes come from this page.',
    },
  },
  sqliteForeignKeys: {
    theme: 'sql', base: true,
    url: 'https://www.sqlite.org/foreignkeys.html',
    title: { fr: 'SQLite : Foreign Key Support', en: 'SQLite: Foreign Key Support' }, by: 'SQLite', lang: 'en',
    text: {
      fr: 'Les clés étrangères de SQLite, éteintes par défaut : chaque connexion doit les allumer avec PRAGMA foreign_keys = ON. C’est la première ligne du script SQLite de Meriz.',
      en: 'Foreign keys in SQLite, off by default: each connection must turn them on with PRAGMA foreign_keys = ON. It is the first line of the SQLite script in Meriz.',
    },
  },
  sqliteAutoincrement: {
    theme: 'sql', base: true,
    url: 'https://www.sqlite.org/autoinc.html',
    title: { fr: 'SQLite : Autoincrement', en: 'SQLite: Autoincrement' }, by: 'SQLite', lang: 'en',
    text: {
      fr: 'INTEGER PRIMARY KEY suffit à numéroter les lignes ; AUTOINCREMENT empêche seulement de réutiliser un numéro supprimé. Meriz l’écrit, pour qu’il se lise comme l’AUTO_INCREMENT de MySQL.',
      en: 'INTEGER PRIMARY KEY is enough to number rows; AUTOINCREMENT only prevents a deleted number from being reused. Meriz writes it, so it reads like MySQL’s AUTO_INCREMENT.',
    },
  },

  /* Autres outils */
  sqlitebrowser: {
    theme: 'tools',
    url: 'https://sqlitebrowser.org/',
    title: { fr: 'DB Browser for SQLite', en: 'DB Browser for SQLite' }, by: 'Projet libre', lang: 'en',
    text: {
      fr: 'Un logiciel libre pour ouvrir un fichier SQLite, voir ses tables et lancer des requêtes, sous Windows, macOS et Linux. Il ouvre la base .sqlite que Meriz télécharge.',
      en: 'An open-source tool to open an SQLite file, browse its tables and run queries, on Windows, macOS and Linux. It opens the .sqlite database Meriz downloads.',
    },
  },
  analysesi: {
    theme: 'tools', base: true,
    url: 'https://launchpad.net/analysesi',
    title: { fr: 'AnalyseSI', en: 'AnalyseSI' }, by: 'Projet libre, GNU GPL v2', lang: 'en',
    text: {
      fr: 'Le logiciel libre en Java avec lequel Merise s’apprenait dans le cours d’où vient Meriz. Meriz est né pour le remplacer sans changer la méthode.',
      en: 'The free Java tool used in the course Meriz comes from. Meriz was built to replace it without changing the method.',
    },
  },
  mocodo: {
    theme: 'tools', base: true,
    url: 'https://github.com/laowantong/mocodo',
    title: { fr: 'Mocodo', en: 'Mocodo' }, by: 'Aristide Grange', lang: 'fr',
    text: {
      fr: 'Le code et la documentation de Mocodo, qui décrit un MCD en texte. Meriz lit ce format à l’import.',
      en: 'The code and documentation of Mocodo, which describes a conceptual model as text. Meriz reads this format on import.',
    },
  },
  looping: {
    theme: 'tools', base: true,
    url: 'https://www.looping-mcd.fr/',
    title: { fr: 'Looping', en: 'Looping' }, by: 'Université de Toulouse', lang: 'fr',
    text: {
      fr: 'Un logiciel de modélisation gratuit, publié par l’Université de Toulouse. Meriz ouvre ses fichiers .loo.',
      en: 'A free modelling tool published by the University of Toulouse. Meriz opens its .loo files.',
    },
  },

  /* Accessibilité */
  wcag21: {
    theme: 'a11y', base: true,
    url: { fr: 'https://www.w3.org/Translations/WCAG21-fr/', en: 'https://www.w3.org/TR/WCAG21/' },
    title: { fr: 'Règles pour l’accessibilité des contenus web (WCAG) 2.1', en: 'Web Content Accessibility Guidelines (WCAG) 2.1' }, by: 'W3C', year: '2018', lang: { fr: 'fr', en: 'en' },
    text: {
      fr: 'Le niveau AA de ces règles est l’objectif de Meriz : clavier, contrastes, focus visible, libellés. Traduction française autorisée par le W3C.',
      en: 'Level AA of these guidelines is the target of Meriz: keyboard, contrast, visible focus, labels.',
    },
  },
  rgaa: {
    theme: 'a11y',
    url: 'https://accessibilite.numerique.gouv.fr/',
    title: { fr: 'Référentiel général d’amélioration de l’accessibilité (RGAA)', en: 'Référentiel général d’amélioration de l’accessibilité (RGAA)' }, by: 'Direction interministérielle du numérique', lang: 'fr',
    text: {
      fr: 'La méthode française pour vérifier ces règles, critère par critère, avec des tests concrets.',
      en: 'The French method to check these guidelines criterion by criterion, with concrete tests.',
    },
  },

  /* Pour aller plus loin */
  rigaux: {
    theme: 'further',
    url: 'https://rigaux.github.io/sql/',
    title: { fr: 'Cours de bases de données : modèles et langages', en: 'Cours de bases de données : modèles et langages' }, by: 'Philippe Rigaux', lang: 'fr',
    text: {
      fr: 'Un cours complet et libre (Creative Commons) : modèle relationnel, conception, SQL, transactions. Une bonne suite en français une fois le MCD acquis.',
      en: 'A complete free course in French (Creative Commons): relational model, design, SQL, transactions.',
    },
  },
  cmu: {
    theme: 'further',
    url: 'https://15445.courses.cs.cmu.edu/fall2026/',
    title: { fr: 'Intro to Database Systems (15-445/645)', en: 'Intro to Database Systems (15-445/645)' }, by: 'Carnegie Mellon University', year: '2026', lang: 'en',
    text: {
      fr: 'Le cours de Carnegie Mellon, avec ses supports en ligne. Il part du relationnel et descend jusqu’au moteur : stockage, index, exécution des requêtes. Pour qui veut savoir ce qui se passe sous le SQL.',
      en: 'The Carnegie Mellon course, with its materials online. It starts from the relational model and goes down into the engine: storage, indexes, query execution.',
    },
  },
  dbBook: {
    theme: 'further',
    url: 'https://www.db-book.com/',
    title: { fr: 'Database System Concepts, 7e édition', en: 'Database System Concepts, 7th edition' }, by: 'Avi Silberschatz, Henry F. Korth, S. Sudarshan, McGraw-Hill', lang: 'en',
    text: {
      fr: 'Le manuel de référence de nombreuses universités. Le site du livre donne gratuitement les diapositives de chaque chapitre.',
      en: 'The reference textbook in many universities. The book’s site gives free slides for every chapter.',
    },
  },
}

const THEMES = {
  fr: {
    merise: ['merise', 'La méthode Merise'],
    er: ['entite-association', 'Le modèle entité-association'],
    relational: ['relationnel', 'Le modèle relationnel et la normalisation'],
    sql: ['sql', 'Le langage SQL'],
    uml: ['uml', 'UML'],
    programmes: ['programmes', 'Les programmes officiels'],
    frameworks: ['frameworks', 'Laravel et Symfony'],
    tools: ['outils', 'Les autres outils'],
    a11y: ['accessibilite', 'L’accessibilité'],
    further: ['plus-loin', 'Pour aller plus loin'],
  },
  en: {
    merise: ['merise', 'The Merise method'],
    er: ['entite-association', 'The entity-relationship model'],
    relational: ['relationnel', 'The relational model and normalisation'],
    sql: ['sql', 'The SQL language'],
    uml: ['uml', 'UML'],
    programmes: ['programmes', 'French official programmes'],
    frameworks: ['frameworks', 'Laravel and Symfony'],
    tools: ['outils', 'Other tools'],
    a11y: ['accessibilite', 'Accessibility'],
    further: ['plus-loin', 'Further reading'],
  },
}

const pick = (value, lang) => (typeof value === 'object' ? value[lang] : value)

/** Adresse d'une source, dans la langue de la page. */
export function sourceUrl(key, lang) {
  const source = S[key]
  if (!source) throw new Error(`Source inconnue : ${key}`)
  return pick(source.url ?? source.catalogue, lang)
}

/** Lien vers une source, l'ancre est le texte qui porte l'affirmation. */
export function sourceLink(key, lang, anchor) {
  return `<a href="${esc(sourceUrl(key, lang))}">${anchor}</a>`
}

/** Ligne « Sources » en bas d'une page : quelques liens, puis la page complète. */
export function sourcesNote(lang, keys) {
  const fr = lang === 'fr'
  const links = keys.map((key) => sourceLink(key, lang, esc(pick(S[key].title, lang)))).join(', ')
  return `<p class="mz-small" style="margin-top:40px">Sources${fr ? ' ' : ''}: ${links}. ${fr ? 'Toutes les références sont dans' : 'All references are in'} <a href="${SOURCES_PATH[lang]}">${fr ? 'Sources et bibliographie' : 'Sources and bibliography'}</a>.</p>`
}

function entry(lang, source) {
  const fr = lang === 'fr'
  const title = esc(pick(source.title, lang))
  const url = pick(source.url, lang)
  const language = pick(source.lang, lang)
  const meta = [
    esc(pick(source.by, lang)),
    source.year,
    language !== lang ? (language === 'en' ? (fr ? 'en anglais' : 'in English') : (fr ? 'en français' : 'in French')) : '',
    source.isbn ? `ISBN ${source.isbn}` : '',
  ].filter(Boolean).join(' · ')
  const extra = [
    source.doi ? `<a href="${source.doi}">${fr ? 'Version publiée de l’article (DOI)' : 'Published version of the paper (DOI)'}</a>` : '',
    source.catalogue ? `<a href="${source.catalogue}">${fr ? `Notice Sudoc de ${title}` : `Sudoc library record for ${title}`}</a>` : '',
  ].filter(Boolean).join(' · ')
  return `<div class="mz-ex-term"><dt>${url ? `<a href="${esc(url)}">${title}</a>` : `<cite>${title}</cite>`}</dt><dd><span class="mz-small">${meta}</span><br>${pick(source.text, lang)}${extra ? `<br>${extra}` : ''}</dd></div>`
}

export function sourcesPage(lang) {
  const fr = lang === 'fr'
  const path = SOURCES_PATH[lang]
  const list = Object.values(S)
  const page = {
    path, fr: SOURCES_PATH.fr, en: SOURCES_PATH.en,
    title: fr ? 'Sources et bibliographie : Merise, MCD, SQL et UML' : 'Sources and bibliography: Merise, ER modelling, SQL and UML',
    description: fr
      ? `Les ${list.length} sources de Meriz : articles fondateurs de Chen et Codd, livres sur Merise, norme SQL, docs PostgreSQL et MySQL, UML, programmes du BTS SIO et du BUT.`
      : `The ${list.length} sources behind Meriz: the founding papers by Chen and Codd, Merise books, the SQL standard, PostgreSQL and MySQL docs, UML, French curricula.`,
    crumbs: [{ name: L[lang].home, path: fr ? '/' : '/en/' }, { name: fr ? 'Sources et bibliographie' : 'Sources and bibliography', path }],
  }
  page.jsonLd = [breadcrumbLd(page), {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: fr ? 'Sources et bibliographie' : 'Sources and bibliography',
    description: page.description,
    inLanguage: lang,
    url: `${ORIGIN}${path}`,
    dateModified: updatedOf(path),
    author: { '@type': 'Person', name: L[lang].author },
  }]
  const themes = Object.entries(THEMES[lang])
  const section = ([theme, [anchor, heading]]) => {
    const items = list.filter((source) => source.theme === theme)
    const base = items.filter((source) => source.base)
    const more = items.filter((source) => !source.base)
    const group = (sources, label) => sources.length === 0 ? '' : `${label && base.length && more.length ? `
    <h3 class="mz-h3" style="margin-top:24px">${label}</h3>` : ''}
    <dl class="mz-ex-glossary" style="margin-top:12px">
      ${sources.map((source) => entry(lang, source)).join('\n      ')}
    </dl>`
    return `
  <section style="margin-top:48px" aria-labelledby="${anchor}"><h2 class="mz-h2" id="${anchor}">${heading}</h2>${group(base, fr ? 'Ce sur quoi Meriz s’appuie' : 'What Meriz relies on')}${group(more, fr ? 'Pour aller plus loin' : 'To go further')}
  </section>`
  }
  const main = `
  <div class="mz-eb" style="margin-top:24px"><span class="mz-eb-d"></span><span class="mz-eb-l"></span><span class="mz-eb-t">${fr ? 'Référence' : 'Reference'}</span></div>
  <h1 class="mz-h1" style="margin-top:18px">${fr ? 'Sources et bibliographie' : 'Sources and bibliography'}</h1>
  <p class="mz-lead" style="margin-top:20px">${fr
    ? 'Meriz est né dans un cours de BUT où Merise s’apprenait avec AnalyseSI et les explications du professeur. Cette page rassemble les textes écrits qui fondent les règles de l’outil et du site : articles d’origine, normes, documentations officielles, programmes.'
    : 'Meriz was born in a French BUT course where Merise was taught with AnalyseSI and the teacher’s explanations. This page gathers the written texts behind the rules of the tool and of this site: original papers, standards, official documentation, curricula.'}</p>
  <p style="margin-top:16px;max-width:760px">${fr
    ? 'Chaque thème sépare deux usages. « Ce sur quoi Meriz s’appuie » : les textes qui ont servi à écrire l’outil. « Pour aller plus loin » : des lectures conseillées. Wikipédia sert de porte d’entrée, toujours à côté d’une source d’origine. Les livres sans copie libre sont cités avec leur ISBN et leur notice de bibliothèque, sans lien marchand.'
    : 'Each topic separates two uses. “What Meriz relies on”: the texts used to build the tool. “To go further”: recommended reading. Wikipedia is an entry point, always next to an original source. Books without a free copy are cited with their ISBN and library record, never with a shop link. Several sources are in French, as Merise is a French method.'}</p>
  <p class="mz-small" style="margin-top:12px">${fr ? `Liens vérifiés le ${CHECKED.fr}.` : `Links checked on ${CHECKED.en}.`}</p>
  <nav aria-label="${fr ? 'Thèmes' : 'Topics'}"><ol class="mz-ex-toc">${themes.map(([, [anchor, heading]]) => `<li><a href="#${anchor}">${heading}</a></li>`).join('')}</ol></nav>
${themes.map(section).join('\n')}

  <p style="margin-top:40px;max-width:760px">${fr
    ? 'Les définitions courtes sont dans le <a href="/glossaire-merise.html">glossaire Merise</a>, la méthode pas à pas dans <a href="/merise.html">la page Merise</a>. Une source manque, ou un lien ne répond plus ? Écrivez-nous depuis la <a href="/contact.html">page contact</a>.'
    : 'Short definitions are in the <a href="/en/merise-glossary.html">Merise glossary</a>, the method step by step on <a href="/en/merise.html">the Merise page</a>. A source is missing, or a link is broken? Tell us through the <a href="/en/contact.html">contact page</a>.'}</p>`
  return document(lang, page, main)
}
