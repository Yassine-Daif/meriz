/**
 * Pages « alternative à » : ce que fait chaque outil, ce que Meriz fait
 * autrement, ce que l'autre fait et pas Meriz, comment passer de l'un à
 * l'autre. Écrites à la main.
 *
 * Chaque fait sur un autre outil vient de sa page officielle, lue à la
 * date VERIFIED, et le lien est posé sur la phrase qui le porte. Ce qui
 * n'a pas pu être lu n'est pas affirmé. À relire au moins une fois par an.
 */
import { L, breadcrumbLd, document, esc, ORIGIN, UPDATED } from './layout.mjs'

const VERIFIED = { fr: '28 novembre 2026', en: '28 November 2026' }

const ROOT = { fr: '/alternatives/', en: '/en/alternatives/' }

/** Ce que Meriz fait, d'après son code : la même colonne sur chaque page. */
const MERIZ = {
  fr: {
    licence: 'Libre (AGPL 3.0) et gratuit, sans compte pour modéliser',
    platforms: 'Navigateur, et logiciel pour Windows, macOS et Linux',
    levels: 'MCD, MLD, MPD et script SQL, plus une vue UML déduite du MCD',
    sql: 'MySQL et PostgreSQL',
    imports: 'Script SQL, fichier Looping 4 (.loo), texte Mocodo',
  },
  en: {
    licence: 'Open source (AGPL 3.0) and free, no account needed to model',
    platforms: 'Browser, and desktop app for Windows, macOS and Linux',
    levels: 'Conceptual, logical and physical models and SQL script, plus a UML view derived from it',
    sql: 'MySQL and PostgreSQL',
    imports: 'SQL script, Looping 4 file (.loo), Mocodo text',
  },
}

const ROWS = {
  fr: { licence: 'Licence et prix', platforms: 'Où il tourne', levels: 'Ce qu’il produit', sql: 'Bases visées par le SQL', imports: 'Ce que Meriz importe' },
  en: { licence: 'Licence and price', platforms: 'Where it runs', levels: 'What it produces', sql: 'SQL target databases', imports: 'What Meriz imports' },
}

export const TOOLS = [
  {
    slug: { fr: 'analysesi', en: 'analysesi' },
    name: 'AnalyseSI',
    fr: {
      title: 'Alternative à AnalyseSI : Meriz, le même MCD dans le navigateur',
      description: "AnalyseSI n'a plus de version publiée depuis 2017 et demande Java. Ce que Meriz reprend, ce qu'il fait autrement, et comment y passer avec le script SQL.",
      lead: "AnalyseSI a appris Merise à beaucoup d'étudiants : un logiciel libre, en Java, qui va du MCD au script SQL. Meriz est né pour le remplacer sans changer la méthode.",
      table: { licence: 'Libre (GPL v2), gratuit', platforms: 'Java, à installer', levels: 'MCD, MLD, script SQL', sql: 'Annonces de versions : syntaxe Oracle, AUTO_INCREMENT', imports: 'Pas de lecture du fichier .asi. Le script SQL passe.' },
      about: [
        `AnalyseSI est publié sur <a href="https://launchpad.net/analysesi">sa page Launchpad, sous licence GNU GPL v2, en Java</a>. La dernière version publiée est la 0.80, déposée le 28 février 2017. Le projet se décrit comme un outil pour modéliser une base de données avec la méthode Merise.`,
        "Il s'installe et demande une machine Java. Un rapport de bogue de 2018 sur la même page signale qu'il ne démarre pas avec Java 9 sous Ubuntu.",
      ],
      meriz: [
        "Rien à installer pour commencer : Meriz s'ouvre dans le navigateur, et le logiciel de bureau existe pour Windows, macOS et Linux.",
        "Le même chemin MCD, MLD, MPD, SQL, avec en plus l'héritage, l'identification relative et les CIF sur une association n-aire, que Meriz traduit au MLD.",
        'Le modèle est vérifié pendant que vous le dessinez : entité sans identifiant, propriété placée deux fois, identification relative sans (1,1).',
        'Pour un prof : classes, devoirs, corrections et mode examen, avec un compte.',
      ],
      theirs: [
        "Les annonces de version d'AnalyseSI parlent de la syntaxe Oracle. Meriz ne produit que du MySQL et du PostgreSQL.",
        'Vos fichiers .asi restent lisibles par AnalyseSI seulement : Meriz ne les ouvre pas.',
      ],
      move: "Ouvrez votre modèle dans AnalyseSI, générez son script SQL, puis dans Meriz choisissez « Importer depuis un autre outil » et collez le script. Meriz en tire une proposition de MCD et liste ce qu'il faut relire : surtout les cardinalités minimales et les noms d'associations, qu'un script ne contient pas.",
      keep: "Gardez AnalyseSI si votre cours rend ou corrige des fichiers .asi, ou si vous avez besoin du SQL pour Oracle.",
    },
    en: {
      title: 'AnalyseSI alternative: Meriz, the same Merise model in your browser',
      description: 'AnalyseSI has had no published release since 2017 and needs Java. What Meriz keeps, what it does differently, and how to move over with the SQL script.',
      lead: 'AnalyseSI taught Merise to many students: an open-source Java program that goes from conceptual model to SQL script. Meriz was built to replace it without changing the method.',
      table: { licence: 'Open source (GPL v2), free', platforms: 'Java, to install', levels: 'Conceptual model, logical model, SQL script', sql: 'Release notes mention Oracle syntax and AUTO_INCREMENT', imports: 'No .asi file reading. The SQL script works.' },
      about: [
        `AnalyseSI is published on <a href="https://launchpad.net/analysesi">its Launchpad page, under the GNU GPL v2, written in Java</a>. The latest published release is 0.80, uploaded on 28 February 2017. The project describes itself as a tool to model a database with the Merise method.`,
        'It is installed and needs a Java runtime. A 2018 bug report on the same page says it does not start with Java 9 on Ubuntu.',
      ],
      meriz: [
        'Nothing to install to get started: Meriz opens in the browser, and the desktop app exists for Windows, macOS and Linux.',
        'The same path from conceptual model to SQL, plus inheritance, relative identification and CIFs on n-ary relationships, which Meriz maps to the logical model.',
        'The model is checked while you draw it: an entity without an identifier, a property placed twice, relative identification without (1,1).',
        'For teachers: classes, assignments, reviews and exam mode, with an account.',
      ],
      theirs: [
        'AnalyseSI release notes mention Oracle syntax. Meriz only produces MySQL and PostgreSQL.',
        'Your .asi files stay readable by AnalyseSI only: Meriz does not open them.',
      ],
      move: 'Open your model in AnalyseSI and generate its SQL script. Then in Meriz choose “Import from another tool” and paste the script. Meriz builds a proposed model and lists what to review: mostly minimum cardinalities and relationship names, which a script does not contain.',
      keep: 'Keep AnalyseSI if your course hands in or marks .asi files, or if you need SQL for Oracle.',
    },
  },
  {
    slug: { fr: 'looping', en: 'looping' },
    name: 'Looping',
    fr: {
      title: 'Alternative à Looping : Meriz, en ligne et sur Mac ou Linux',
      description: 'Looping est gratuit et très utilisé en cours. Meriz ouvre ses fichiers .loo, tourne dans le navigateur, sur Mac et Linux. Ce qui passe et ce qui reste à refaire.',
      lead: "Looping est l'outil de modélisation que beaucoup de professeurs installent en salle. Meriz lit ses fichiers : vous pouvez essayer l'un sans quitter l'autre.",
      table: { licence: "Gratuit, « libre d'utilisation »", platforms: 'Programme à télécharger, en versions 32 et 64 bits', levels: 'Sa page montre des MCD et des diagrammes de classes UML', sql: 'Non vérifié sur sa page', imports: 'Fichiers .loo de Looping 4, positions comprises' },
      about: [
        `Looping est présenté sur <a href="https://www.looping-mcd.fr/">sa page officielle comme un logiciel gratuit et libre d'utilisation, de l'Université de Toulouse</a>. La version 4.1 date du 7 mars 2025, livrée en archive avec les versions 32 et 64 bits.`,
        "Les exemples de cette page montrent des MCD, mais aussi des diagrammes de classes UML dessinés dans Looping.",
      ],
      meriz: [
        "Meriz tourne dans le navigateur, sans installation, et en logiciel sur Windows, macOS et Linux.",
        'Le MLD, le MPD et le script SQL suivent le MCD à chaque modification, en MySQL ou en PostgreSQL.',
        'Le dictionnaire des données est la liste maîtresse des propriétés, avec une épuration qui signale synonymes et doublons.',
        'Partage par lien sans compte. Avec un compte : documents synchronisés, co-édition, et pour un prof des classes, des devoirs et un mode examen.',
      ],
      theirs: [
        "Dans Looping, le diagramme de classes UML se dessine. Dans Meriz, il est déduit du MCD : on y range les classes, le contenu se modifie dans le MCD.",
        "L'héritage et les CIF d'un fichier Looping ne sont pas repris à l'import : ils sont signalés et restent à refaire dans Meriz.",
        "Meriz ne sait pas enregistrer au format .loo : un fichier ouvert dans Meriz ne repart pas vers Looping.",
      ],
      move: "Dans Meriz, choisissez « Importer depuis un autre outil », puis la source « Looping », et donnez le fichier .loo d'une version 4. Entités, associations, propriétés et positions sont reprises. Les types sans équivalent passent en texte, et le rapport d'import liste ce qui a changé.",
      keep: "Gardez Looping si votre professeur attend un fichier .loo, ou si vous dessinez vos diagrammes UML à la main à côté du MCD.",
    },
    en: {
      title: 'Looping alternative: Meriz, online and on Mac or Linux',
      description: 'Looping is free and widely used in class. Meriz opens its .loo files and runs in the browser, on Mac and Linux. What carries over and what you redo.',
      lead: 'Looping is the modelling tool many teachers install in their classrooms. Meriz reads its files, so you can try one without leaving the other.',
      table: { licence: 'Free, “free to use”', platforms: 'Program to download, in 32-bit and 64-bit versions', levels: 'Its page shows conceptual models and UML class diagrams', sql: 'Not verified on its page', imports: 'Looping 4 .loo files, positions included' },
      about: [
        `Looping is presented on <a href="https://www.looping-mcd.fr/">its official page as free software, free to use, from the University of Toulouse</a>. Version 4.1 is dated 7 March 2025 and ships as an archive with 32-bit and 64-bit versions.`,
        'The examples on that page show conceptual models, and also UML class diagrams drawn in Looping.',
      ],
      meriz: [
        'Meriz runs in the browser with nothing to install, and as a desktop app on Windows, macOS and Linux.',
        'The logical model, physical model and SQL script follow the conceptual model on every change, for MySQL or PostgreSQL.',
        'The data dictionary is the master list of properties, with a review that flags synonyms and duplicates.',
        'Share links without an account. With an account: synced documents, shared editing, and for teachers classes, assignments and an exam mode.',
      ],
      theirs: [
        'In Looping, you draw the UML class diagram. In Meriz, it is derived from the conceptual model: you arrange the classes, and edit the content in the conceptual model.',
        'Inheritance and CIFs in a Looping file are not carried over on import: they are reported and need redoing in Meriz.',
        'Meriz cannot save to .loo: a file opened in Meriz does not go back to Looping.',
      ],
      move: 'In Meriz, choose “Import from another tool”, then the “Looping” source, and give it a .loo file from version 4. Entities, relationships, properties and positions are kept. Types without an equivalent become text, and the import report lists what changed.',
      keep: 'Keep Looping if your teacher expects a .loo file, or if you draw UML diagrams by hand next to the conceptual model.',
    },
  },
  {
    slug: { fr: 'jmerise', en: 'jmerise' },
    name: 'JMerise',
    fr: {
      title: 'Alternative à JMerise : Meriz, du MCD jusqu’au SQL',
      description: "JMerise se consacre au MCD, avec des cardinalités libres. Meriz va jusqu'au MLD et au SQL, sans activation. Ce qui les sépare, et ce que JMerise fait mieux.",
      lead: "JMerise est un éditeur de MCD soigné, centré sur le modèle conceptuel. Meriz couvre aussi la suite : MLD, MPD, script SQL.",
      table: { licence: "Activation obligatoire pour un usage professionnel ; version étudiant limitée", platforms: 'Annoncé multiplateforme ; une version en ligne est annoncée', levels: 'MCD seulement', sql: 'Sans objet', imports: 'Pas de lecture des fichiers JMerise' },
      about: [
        `D'après <a href="http://www.jfreesoft.com/JMerise/index.php">la page de JMerise chez jfreesoft</a>, l'outil « se concentre exclusivement sur les modèles conceptuels de données ». La version 0.6.3 date du 10 juin 2026. L'activation est obligatoire pour les professionnels, et une version étudiant limite le nombre d'entités du MCD.`,
        'La même page met en avant la spécialisation, les associations réflexives, les contraintes sur associations, les cardinalités personnalisées comme (2,2) ou (3,n), et une bibliothèque d’entités réutilisables.',
      ],
      meriz: [
        'Le MCD mène au MLD, au MPD et au script SQL, en MySQL ou en PostgreSQL, sans recopier le modèle ailleurs.',
        "Gratuit pour tous les usages, étudiant ou professionnel, sans clé d'activation, sans limite d'entités.",
        'Un diagramme de classes UML déduit du MCD, et la génération de code Laravel et Symfony.',
        'Des exercices corrigés et, pour un prof, des classes, des devoirs et un mode examen.',
      ],
      theirs: [
        'Les cardinalités libres comme (2,2) ou (3,n). Meriz s’en tient aux quatre de Merise : (0,1), (1,1), (0,n), (1,n).',
        "La bibliothèque d'entités et la gestion de l'historisation mises en avant par JMerise n'ont pas d'équivalent dans Meriz.",
      ],
      move: "Il n'y a pas de passage automatique : Meriz ne lit pas les fichiers JMerise. Le plus court est de remplir d'abord le dictionnaire des données dans Meriz, puis de placer les propriétés dans les entités et de tracer les associations.",
      keep: 'Gardez JMerise si vos modèles reposent sur des cardinalités comme (2,2), ou si vous ne faites que des MCD et tenez à sa bibliothèque d’entités.',
    },
    en: {
      title: 'JMerise alternative: Meriz, from conceptual model to SQL',
      description: 'JMerise focuses on the conceptual model, with free-form cardinalities. Meriz goes on to the logical model and SQL, with no activation. What JMerise does better.',
      lead: 'JMerise is a careful conceptual model editor, focused on that one level. Meriz also covers what comes next: logical model, physical model, SQL script.',
      table: { licence: 'Activation required for professional use; limited student version', platforms: 'Announced as cross-platform; an online version is announced', levels: 'Conceptual model only', sql: 'Not applicable', imports: 'No reading of JMerise files' },
      about: [
        `According to <a href="http://www.jfreesoft.com/JMerise/index.php">the JMerise page at jfreesoft</a>, the tool focuses exclusively on conceptual data models. Version 0.6.3 is dated 10 June 2026. Activation is required for professionals, and a student version limits the number of entities in a model.`,
        'The same page highlights specialisation, recursive relationships, constraints on relationships, custom cardinalities such as (2,2) or (3,n), and a library of reusable entities.',
      ],
      meriz: [
        'The conceptual model leads to the logical model, physical model and SQL script, for MySQL or PostgreSQL, without copying the model elsewhere.',
        'Free for every use, student or professional, with no activation key and no entity limit.',
        'A UML class diagram derived from the conceptual model, and Laravel and Symfony code generation.',
        'Solved exercises and, for teachers, classes, assignments and an exam mode.',
      ],
      theirs: [
        'Free-form cardinalities such as (2,2) or (3,n). Meriz keeps to the four Merise ones: (0,1), (1,1), (0,n), (1,n).',
        'The entity library and the history tracking that JMerise highlights have no equivalent in Meriz.',
      ],
      move: 'There is no automatic path: Meriz does not read JMerise files. The quickest way is to fill in the data dictionary in Meriz first, then place properties in entities and draw the relationships.',
      keep: 'Keep JMerise if your models rely on cardinalities such as (2,2), or if you only build conceptual models and value its entity library.',
    },
  },
  {
    slug: { fr: 'mocodo', en: 'mocodo' },
    name: 'Mocodo',
    fr: {
      title: 'Alternative à Mocodo : Meriz, le MCD à la souris plutôt qu’en texte',
      description: "Mocodo décrit un MCD en texte et produit MLD, SQL et UML. Meriz le dessine à la souris et lit le texte Mocodo. Quand préférer l'un ou l'autre.",
      lead: "Mocodo part d'un texte : on écrit les entités et les associations, l'outil dessine. Meriz part du dessin. Les deux mènent au MLD et au SQL, et Meriz sait lire un texte Mocodo.",
      table: { licence: 'Libre (MIT), gratuit', platforms: 'Python (pip), et une version en ligne pour un usage simple', levels: 'MCD, MLD, script SQL, diagramme de classes UML, dictionnaire', sql: 'Pas de liste de bases sur sa page', imports: 'Texte Mocodo et fichiers .mcd' },
      about: [
        `Mocodo est l'œuvre d'Aristide Grange, de l'Université de Lorraine. <a href="https://www.mocodo.net/">Sa page officielle</a> le présente comme libre et gratuit, en version 4.3.2. Il s'installe avec pip, en ligne de commande ou dans Jupyter. La version en ligne vise une utilisation basique et occasionnelle, et un travail enregistré sur son serveur est détruit au bout de 24 heures.`,
        `Le MCD s'y écrit dans un petit langage texte. Mocodo en tire le schéma, un MLD, un script SQL, un diagramme de classes UML et un dictionnaire des données. <a href="https://github.com/laowantong/mocodo">Le code est sur GitHub, sous licence MIT</a>.`,
      ],
      meriz: [
        "Le MCD se construit à la souris ou au clavier, et le modèle est vérifié pendant qu'on le dessine.",
        'Le dictionnaire des données vient en premier : une propriété est définie une fois, puis placée.',
        'Vos documents restent dans votre navigateur ou votre logiciel, et se synchronisent avec un compte. Rien ne disparaît au bout de 24 heures.',
        'Pour un prof : classes, devoirs, corrections, suivi en direct et mode examen.',
      ],
      theirs: [
        "Un modèle en texte se versionne dans Git, se compare ligne à ligne et se génère par script. Meriz n'a pas de format texte de ce genre.",
        'Mocodo produit plusieurs notations et formats, jusqu’à LaTeX et Mermaid. Meriz exporte le MCD en PNG, SVG et PDF.',
        "Les flèches, les agrégats et les dépendances fonctionnelles de Mocodo n'ont pas d'équivalent dans Meriz : l'import les ignore ou les change en associations, et le signale.",
      ],
      move: "Dans Meriz, choisissez « Importer depuis un autre outil », puis la source « Texte Mocodo », et collez le texte ou donnez le fichier .mcd. Entités, associations, cardinalités, héritage et CIF sont repris. Le rapport d'import dit ce qui a été laissé de côté.",
      keep: 'Gardez Mocodo si vous écrivez vos modèles en texte, les rangez dans Git ou les produisez dans un notebook.',
    },
    en: {
      title: 'Mocodo alternative: Meriz, draw the model instead of typing it',
      description: 'Mocodo describes a Merise model as text and outputs logical model, SQL and UML. Meriz draws it with the mouse and reads Mocodo text. When to prefer each.',
      lead: 'Mocodo starts from text: you write entities and relationships, the tool draws. Meriz starts from the drawing. Both lead to the logical model and SQL, and Meriz can read Mocodo text.',
      table: { licence: 'Open source (MIT), free', platforms: 'Python (pip), and an online version for simple use', levels: 'Conceptual model, logical model, SQL script, UML class diagram, data dictionary', sql: 'No database list on its page', imports: 'Mocodo text and .mcd files' },
      about: [
        `Mocodo is the work of Aristide Grange, at the University of Lorraine. <a href="https://www.mocodo.net/">Its official page</a> presents it as free and open source, at version 4.3.2. It installs with pip, as a command line tool or inside Jupyter. The online version is meant for basic, occasional use, and work saved on its server is deleted after 24 hours.`,
        `The model is written in a small text language. Mocodo draws the diagram and produces a logical model, an SQL script, a UML class diagram and a data dictionary. <a href="https://github.com/laowantong/mocodo">The code is on GitHub, under the MIT licence</a>.`,
      ],
      meriz: [
        'The model is built with mouse or keyboard, and checked while you draw it.',
        'The data dictionary comes first: a property is defined once, then placed.',
        'Your documents stay in your browser or desktop app, and sync with an account. Nothing disappears after 24 hours.',
        'For teachers: classes, assignments, reviews, live monitoring and exam mode.',
      ],
      theirs: [
        'A text model can be versioned in Git, compared line by line and generated by a script. Meriz has no text format of that kind.',
        'Mocodo outputs several notations and formats, including LaTeX and Mermaid. Meriz exports the conceptual model as PNG, SVG and PDF.',
        'Mocodo arrows, aggregates and functional dependencies have no equivalent in Meriz: the import ignores them or turns them into relationships, and says so.',
      ],
      move: 'In Meriz, choose “Import from another tool”, then the “Mocodo text” source, and paste the text or give the .mcd file. Entities, relationships, cardinalities, inheritance and CIFs are carried over. The import report says what was left out.',
      keep: 'Keep Mocodo if you write your models as text, keep them in Git or produce them in a notebook.',
    },
  },
  {
    slug: { fr: 'windesign', en: 'windesign' },
    name: "Win'Design",
    fr: {
      title: "Alternative à Win'Design : Meriz, gratuit pour apprendre Merise",
      description: "Win'Design est une suite commerciale d'architecture d'entreprise. Meriz se limite à la modélisation des données, gratuitement. Ce que chacun couvre.",
      lead: "Win'Design est une suite professionnelle qui va des processus métier aux bases de données. Meriz ne fait que la partie données, pour apprendre et pour les projets qui n'ont besoin que de ça.",
      table: { licence: 'Commercial ; offre Éducation gratuite pour l’enseignant', platforms: 'Non précisé sur les pages lues', levels: 'MCD Merise/2, MLD, modèles physiques, UML (module Object), processus', sql: '« La plupart des SGBD du marché »', imports: 'Pas de lecture des fichiers. Le script SQL passe.' },
      about: [
        `<a href="https://www.win-design.com/">Win'Design est édité par CECIMA</a> comme une solution de modélisation d'architecture d'entreprise, en version 25.0. Il compte trois modules : Business Process, Database et Object.`,
        `<a href="https://www.win-design.com/windesign-database/">Le module Database</a> couvre le MCD en Merise/2, le MLD et les modèles physiques pour la plupart des SGBD du marché, avec la rétro-ingénierie d'une base vers son schéma. <a href="https://www.win-design.com/conditions-pedagogiques">L'offre Éducation</a> donne une licence gratuite à l'enseignant et un code de prêt aux étudiants, pour les établissements rattachés à l'Éducation nationale ou sous contrat.`,
      ],
      meriz: [
        "Gratuit pour tout le monde, étudiant, enseignant ou professionnel, sans dossier d'établissement.",
        "S'ouvre dans le navigateur sans installation ; logiciel pour Windows, macOS et Linux.",
        "Pensé pour apprendre : vérification du modèle en continu, exercices corrigés, et pour un prof des classes, des devoirs et un mode examen.",
      ],
      theirs: [
        "Le SQL pour de nombreux SGBD. Meriz s'arrête à MySQL et PostgreSQL.",
        "La rétro-ingénierie d'une base en service. Meriz part d'un script SQL, pas d'une connexion à la base.",
        'La modélisation des processus et la cartographie du système d’information, absentes de Meriz.',
      ],
      move: "Générez le script SQL de votre modèle dans Win'Design, en MySQL ou en PostgreSQL de préférence, puis importez-le dans Meriz par « Importer depuis un autre outil ». Les noms d'associations et les cardinalités minimales sont à relire.",
      keep: "Gardez Win'Design pour un système d'information d'entreprise : plusieurs SGBD, processus, rétro-ingénierie d'une base existante, équipe qui partage ses référentiels.",
    },
    en: {
      title: "Win'Design alternative: Meriz, free for learning Merise",
      description: "Win'Design is a commercial enterprise architecture suite. Meriz sticks to data modelling, for free. What each one covers.",
      lead: "Win'Design is a professional suite that goes from business processes to databases. Meriz only does the data part, for learning and for projects that need nothing more.",
      table: { licence: 'Commercial; free Education offer for teachers', platforms: 'Not stated on the pages read', levels: 'Merise/2 conceptual model, logical model, physical models, UML (Object module), processes', sql: '“Most DBMS on the market”', imports: 'No file reading. The SQL script works.' },
      about: [
        `<a href="https://www.win-design.com/">Win'Design is published by CECIMA</a> as an enterprise architecture modelling solution, at version 25.0. It has three modules: Business Process, Database and Object.`,
        `<a href="https://www.win-design.com/windesign-database/">The Database module</a> covers Merise/2 conceptual models, logical models and physical models for most DBMS on the market, with reverse engineering from a database to its schema. <a href="https://www.win-design.com/conditions-pedagogiques">The Education offer</a> gives teachers a free licence and students a loan code, for schools attached to or under contract with the French Ministry of Education.`,
      ],
      meriz: [
        'Free for everyone, student, teacher or professional, with no school paperwork.',
        'Opens in the browser with nothing to install; desktop app for Windows, macOS and Linux.',
        'Built for learning: continuous model checks, solved exercises, and for teachers classes, assignments and an exam mode.',
      ],
      theirs: [
        'SQL for many DBMS. Meriz stops at MySQL and PostgreSQL.',
        'Reverse engineering of a live database. Meriz starts from an SQL script, not a database connection.',
        'Process modelling and information system mapping, which Meriz does not do.',
      ],
      move: "Generate your model's SQL script in Win'Design, preferably for MySQL or PostgreSQL, then import it into Meriz with “Import from another tool”. Relationship names and minimum cardinalities need reviewing.",
      keep: "Keep Win'Design for an enterprise information system: several DBMS, processes, reverse engineering of an existing database, a team sharing its repositories.",
    },
  },
  {
    slug: { fr: 'outils-de-dessin', en: 'diagram-tools' },
    name: { fr: 'draw.io, dbdiagram.io, Lucidchart', en: 'draw.io, dbdiagram.io, Lucidchart' },
    fr: {
      title: 'Meriz ou un outil de dessin (draw.io, dbdiagram.io, Lucidchart) ?',
      description: 'Dessiner un schéma de base dans draw.io, dbdiagram.io ou Lucidchart, ou le modéliser en Merise dans Meriz : ce que chacun vérifie, produit et importe.',
      lead: "Un outil de dessin trace des boîtes et des liens. Un outil Merise sait ce qu'est une cardinalité et en tire les tables. Les deux ont leur place, pas pour le même travail.",
      table: { licence: 'draw.io libre (Apache 2.0) ; dbdiagram.io gratuit jusqu’à 10 diagrammes ; Lucidchart commercial', platforms: 'Navigateur ; draw.io aussi en logiciel', levels: 'Schémas de tables, en notation « pied de corbeau »', sql: 'dbdiagram.io : import et export SQL ; Lucidchart : export MySQL, PostgreSQL, SQL Server, Oracle', imports: 'Le SQL exporté par ces outils passe par l’import SQL' },
      about: [
        `<a href="https://www.drawio.com/">draw.io est libre, sous licence Apache 2.0</a>, gratuit, en ligne et en logiciel. Sa bibliothèque « Entity Relation » dessine des tables, et <a href="https://www.drawio.com/docs/manual/insert/insert-sql/">un script SQL collé devient des tables à l'écran</a>. Le dessin ne produit pas de SQL en retour.`,
        `<a href="https://dbdiagram.io/pricing">dbdiagram.io</a> décrit les tables dans un langage texte, DBML. Son offre gratuite compte jusqu'à 10 diagrammes, avec import et export SQL. <a href="https://lucid.co/diagram/erd">Lucidchart</a> dessine des schémas entité-association en notation pied de corbeau et exporte vers MySQL, PostgreSQL, SQL Server ou Oracle.`,
        'Aucune des pages consultées ne parle de Merise : ces outils dessinent directement des tables, sans MCD.',
      ],
      meriz: [
        "On modélise d'abord le sens, le MCD, et Meriz en déduit les tables avec les règles de passage de Merise. Une cardinalité changée change le MLD et le SQL.",
        "Le modèle est vérifié : une entité sans identifiant, une propriété placée deux fois, une CIF incomplète sont signalées.",
        "L'héritage, l'identification relative et les CIF ont leur traduction au MLD.",
        'Le même modèle se lit aussi en diagramme de classes UML, déduit du MCD.',
      ],
      theirs: [
        'Un outil de dessin fait aussi les organigrammes, les maquettes et tout le reste. Meriz ne fait que des modèles de données.',
        "Lucidchart exporte vers SQL Server et Oracle ; Meriz s'arrête à MySQL et PostgreSQL.",
        'dbdiagram.io et Lucidchart travaillent en notation pied de corbeau, courante hors de France. Meriz parle Merise, avec une vue UML déduite du MCD.',
      ],
      move: "Si vous avez déjà un schéma dans un de ces outils, exportez son script SQL et importez-le dans Meriz : chaque table redevient une entité ou une association, à relire. Un dessin draw.io sans SQL se refait à la main.",
      keep: "Gardez un outil de dessin pour documenter une base existante en notation pied de corbeau, ou pour un schéma qui mêle tables et autre chose.",
    },
    en: {
      title: 'Meriz or a diagram tool (draw.io, dbdiagram.io, Lucidchart)?',
      description: 'Drawing a database diagram in draw.io, dbdiagram.io or Lucidchart, or modelling it with Merise in Meriz: what each one checks, produces and imports.',
      lead: 'A diagram tool draws boxes and lines. A Merise tool knows what a cardinality is and derives the tables from it. Both have their place, for different jobs.',
      table: { licence: 'draw.io open source (Apache 2.0); dbdiagram.io free up to 10 diagrams; Lucidchart commercial', platforms: 'Browser; draw.io also as a desktop app', levels: 'Table diagrams, in crow’s foot notation', sql: 'dbdiagram.io: SQL import and export; Lucidchart: export to MySQL, PostgreSQL, SQL Server, Oracle', imports: 'SQL exported by these tools goes through the SQL import' },
      about: [
        `<a href="https://www.drawio.com/">draw.io is open source under the Apache 2.0 licence</a>, free, online and as a desktop app. Its “Entity Relation” library draws tables, and <a href="https://www.drawio.com/docs/manual/insert/insert-sql/">a pasted SQL script becomes tables on the canvas</a>. The drawing does not produce SQL in return.`,
        `<a href="https://dbdiagram.io/pricing">dbdiagram.io</a> describes tables in a text language, DBML. Its free plan allows up to 10 diagrams, with SQL import and export. <a href="https://lucid.co/diagram/erd">Lucidchart</a> draws entity-relationship diagrams in crow’s foot notation and exports to MySQL, PostgreSQL, SQL Server or Oracle.`,
        'None of the pages read mentions Merise: these tools draw tables directly, without a conceptual model.',
      ],
      meriz: [
        'You model the meaning first, the conceptual model, and Meriz derives the tables with the Merise mapping rules. Change a cardinality and the logical model and SQL change.',
        'The model is checked: an entity without an identifier, a property placed twice, an incomplete CIF are reported.',
        'Inheritance, relative identification and CIFs have their translation in the logical model.',
        'The same model also reads as a UML class diagram, derived from the conceptual model.',
      ],
      theirs: [
        'A diagram tool also does org charts, mock-ups and everything else. Meriz only does data models.',
        'Lucidchart exports to SQL Server and Oracle; Meriz stops at MySQL and PostgreSQL.',
        'dbdiagram.io and Lucidchart use crow’s foot notation, common outside France. Meriz speaks Merise, with a UML view derived from the conceptual model.',
      ],
      move: 'If you already have a diagram in one of these tools, export its SQL script and import it into Meriz: each table becomes an entity or a relationship again, to review. A draw.io drawing without SQL has to be redone by hand.',
      keep: 'Keep a diagram tool to document an existing database in crow’s foot notation, or for a diagram that mixes tables with other things.',
    },
  },
]

const nameOf = (tool, lang) => (typeof tool.name === 'string' ? tool.name : tool.name[lang])
export const toolPath = (tool, lang) => `${ROOT[lang]}${tool.slug[lang]}.html`
export const ALTERNATIVES_ROOT = ROOT

const T = {
  fr: { index: 'Comparer les outils', eyebrow: 'Comparer', table: 'En bref', aspect: 'Point comparé', about: 'Ce qu’est {0}', meriz: 'Ce que Meriz fait autrement', theirs: 'Ce que {0} fait, et pas Meriz', move: 'Passer de {0} à Meriz', keep: 'Quand garder {0}', verified: 'Faits sur {0} lus sur ses pages officielles le {1}. Une erreur ou un changement ? Écrivez-nous depuis la page', contact: 'Contact', open: 'Essayer Meriz en ligne', others: 'Les autres comparaisons' },
  en: { index: 'Compare tools', eyebrow: 'Compare', table: 'At a glance', aspect: 'Compared', about: 'What {0} is', meriz: 'What Meriz does differently', theirs: 'What {0} does that Meriz does not', move: 'Moving from {0} to Meriz', keep: 'When to keep {0}', verified: 'Facts about {0} read on its official pages on {1}. Spotted an error or a change? Tell us on the', contact: 'Contact page', open: 'Try Meriz online', others: 'Other comparisons' },
}
const fill = (text, values) => values.reduce((out, value, i) => out.replace(`{${i}}`, value), text)

function webPageLd(page, lang) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: page.title,
    description: page.description,
    inLanguage: lang,
    dateModified: UPDATED,
    url: `${ORIGIN}${page.path}`,
    publisher: { '@type': 'Organization', name: 'Meriz', url: `${ORIGIN}/` },
  }
}

const crumbsFor = (lang, extra = []) => [{ name: L[lang].home, path: lang === 'fr' ? '/' : '/en/' }, { name: T[lang].index, path: ROOT[lang] }, ...extra]

export function alternativePage(lang, index) {
  const tool = TOOLS[index]
  const text = tool[lang]
  const t = T[lang]
  const name = nameOf(tool, lang)
  const path = toolPath(tool, lang)
  const page = {
    path, fr: toolPath(tool, 'fr'), en: toolPath(tool, 'en'),
    title: text.title, description: text.description,
    crumbs: crumbsFor(lang, [{ name, path }]),
  }
  page.jsonLd = [breadcrumbLd(page), webPageLd(page, lang)]
  const list = (items) => `<ul class="mz-ex-pitfalls">
      ${items.map((item) => `<li>${esc(item)}</li>`).join('\n      ')}
    </ul>`
  const rows = Object.keys(ROWS[lang]).map((key) => `<tr><th scope="row">${ROWS[lang][key]}</th><td>${esc(text.table[key])}</td><td>${esc(MERIZ[lang][key])}</td></tr>`).join('\n        ')
  const others = TOOLS.filter((_, i) => i !== index).map((other) => `<a href="${toolPath(other, lang)}">${esc(nameOf(other, lang))}</a>`).join(' · ')
  const contact = lang === 'fr' ? '/contact.html' : '/en/contact.html'
  const app = `https://app.meriz.fr/?lang=${lang}`
  const main = `
  <div class="mz-eb" style="margin-top:24px"><span class="mz-eb-d"></span><span class="mz-eb-l"></span><span class="mz-eb-t">${t.eyebrow}</span></div>
  <h1 class="mz-h1" style="margin-top:18px">${esc(text.title)}</h1>
  <p class="mz-lead" style="margin-top:20px">${esc(text.lead)}</p>

  <section style="margin-top:44px" aria-labelledby="bref"><h2 class="mz-h2" id="bref">${t.table}</h2>
    <div class="mz-ex-scroll" tabindex="0"><table class="mz-ex-table mz-ex-compare">
      <thead><tr><th scope="col">${t.aspect}</th><th scope="col">${esc(name)}</th><th scope="col">Meriz</th></tr></thead>
      <tbody>
        ${rows}
      </tbody>
    </table></div>
  </section>

  <section style="margin-top:48px" aria-labelledby="outil"><h2 class="mz-h2" id="outil">${esc(fill(t.about, [name]))}</h2>
    ${text.about.map((paragraph) => `<p class="mz-ex-text">${paragraph}</p>`).join('\n    ')}
  </section>

  <section style="margin-top:48px" aria-labelledby="meriz"><h2 class="mz-h2" id="meriz">${t.meriz}</h2>
    ${list(text.meriz)}
  </section>

  <section style="margin-top:48px" aria-labelledby="limites"><h2 class="mz-h2" id="limites">${esc(fill(t.theirs, [name]))}</h2>
    ${list(text.theirs)}
  </section>

  <section style="margin-top:48px" aria-labelledby="passer"><h2 class="mz-h2" id="passer">${esc(fill(t.move, [name]))}</h2>
    <p class="mz-ex-text">${esc(text.move)}</p>
    <h3 class="mz-h3" style="margin-top:28px">${esc(fill(t.keep, [name]))}</h3>
    <p class="mz-ex-text">${esc(text.keep)}</p>
    <div style="margin-top:24px"><a class="mz-btn mz-btn-p" href="${app}">${t.open}</a></div>
  </section>

  <aside class="mz-note" style="margin-top:48px">
    <span class="mz-note-i" aria-hidden="true">i</span>
    <p>${esc(fill(t.verified, [name, VERIFIED[lang]]))} <a href="${contact}">${t.contact}</a>.</p>
  </aside>
  <p style="margin-top:24px">${t.others} : ${others}.</p>`
  return document(lang, page, main)
}

export function alternativesIndex(lang) {
  const fr = lang === 'fr'
  const path = ROOT[lang]
  const page = {
    path, fr: ROOT.fr, en: ROOT.en,
    title: fr ? 'Meriz face à AnalyseSI, Looping, JMerise, Mocodo et Win’Design' : 'Meriz compared with AnalyseSI, Looping, JMerise, Mocodo and Win’Design',
    description: fr
      ? 'Six comparaisons honnêtes entre Meriz et les outils Merise ou de dessin : ce que fait chacun, ce que Meriz ne fait pas, comment passer de l’un à l’autre.'
      : 'Six honest comparisons between Meriz and other Merise or diagram tools: what each one does, what Meriz does not, and how to move from one to the other.',
    crumbs: crumbsFor(lang),
  }
  page.jsonLd = [breadcrumbLd(page), {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: page.title,
    itemListElement: TOOLS.map((tool, i) => ({ '@type': 'ListItem', position: i + 1, url: `${ORIGIN}${toolPath(tool, lang)}`, name: tool[lang].title })),
  }]
  const cards = TOOLS.map((tool, i) => `<article class="mz-feat"><span class="mz-feat-n">0${i + 1}</span><div style="display:flex;flex-direction:column;gap:6px"><h2 class="mz-h3"><a href="${toolPath(tool, lang)}">${esc(nameOf(tool, lang))}</a></h2><p class="mz-muted" style="font-size:15px">${esc(tool[lang].lead)}</p></div></article>`).join('\n      ')
  const main = `
  <div class="mz-eb" style="margin-top:24px"><span class="mz-eb-d"></span><span class="mz-eb-l"></span><span class="mz-eb-t">${T[lang].eyebrow}</span></div>
  <h1 class="mz-h1" style="margin-top:18px">${fr ? 'Meriz et les autres outils' : 'Meriz and other tools'}</h1>
  <p class="mz-lead" style="margin-top:20px">${fr
    ? "Choisir un outil de modélisation, c'est souvent choisir celui du professeur. Ces pages disent ce que fait chaque outil, ce que Meriz fait autrement, et aussi ce que Meriz ne fait pas. Les faits sur les autres outils viennent de leurs pages officielles, lues le " + VERIFIED.fr + '.'
    : 'Choosing a modelling tool often means choosing the one your teacher uses. These pages say what each tool does, what Meriz does differently, and also what Meriz does not do. Facts about other tools come from their official pages, read on ' + VERIFIED.en + '.'}</p>
  <section style="margin-top:44px" aria-label="${fr ? 'Les comparaisons' : 'Comparisons'}">
    <div class="mz-ex-grid">
      ${cards}
    </div>
  </section>`
  return document(lang, page, main)
}
