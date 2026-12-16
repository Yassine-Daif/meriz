# CLAUDE.md

Ce fichier est lu par Claude Code au début de chaque session. Il fixe le contexte et les règles du projet. Respecte-le pour tout ce que tu produis.

## Le projet

Nom du projet : Meriz. Paquet npm et dépôt : `meriz`.

On construit une alternative web moderne à AnalyseSI, le vieux logiciel Java de modélisation de bases de données par la méthode Merise. Le nom Meriz vient de Merise.

Objectif : un outil de modélisation clair, beau, ouvert, qui marche partout, dans le navigateur comme en application native via Tauri.

Public visé : étudiants, professeurs, professionnels et autodidactes. On vise large, donc l'outil doit rester simple pour un débutant tout en restant utile pour un expert.

## Principes directeurs

1. Clarté avant tout. L'interface doit être lisible et calme. Pas de surcharge, pas de jargon non expliqué.
2. Accessible à tous. C'est une exigence forte, pas un détail. Voir la section Accessibilité.
3. Pédagogique. L'outil aide à apprendre la modélisation et le SQL, pas seulement à dessiner.
4. Open source et propre. Code lisible, bien découpé, facile à reprendre par un autre développeur.

## Stack technique

- React avec TypeScript en mode strict
- Vite pour le build et le serveur de dev
- Tailwind CSS pour le style
- React Flow, paquet `@xyflow/react` (version 12), pour la zone de dessin du schéma
- Tauri pour l'application native, en place. Prochaine phase, un backend Laravel pour les comptes et l'espace prof et élève

## Architecture

Règle centrale : on sépare le modèle logique de l'affichage.

- Le modèle MCD est la source de vérité unique. C'est une structure de données pure, en TypeScript, sans aucune dépendance à React Flow et sans coordonnées de dessin.
- Les positions des nœuds (x, y) vivent dans une structure de layout séparée, indexée par identifiant.
- React Flow ne fait que rendre ce modèle. On ne stocke jamais la logique métier dans les nœuds React Flow.

Découpage des dossiers :

- `src/model` : types du modèle MCD, validation, transformations. La source de vérité.
- `src/canvas` : zone React Flow, nœuds et liens personnalisés.
- `src/components` : composants d'interface réutilisables.
- `src/lib` : utilitaires génériques.

## Vocabulaire Merise à employer

Utilise toujours ces termes, en français, dans le code et les commentaires.

- Entité : objet du domaine, porte des attributs.
- Attribut : propriété d'une entité ou d'une association.
- Identifiant : un ou plusieurs attributs qui identifient une entité. Peut être composé.
- Association : lien entre entités, peut porter des attributs.
- Patte : connexion entre une association et une entité, porte une cardinalité.
- Cardinalité : couple (min, max). Valeurs valides : (0,1), (1,1), (0,n), (1,n).
- MCD, MLD, MPD : les trois niveaux du modèle. Les trois sont traités, ainsi que la génération du SQL.

## Types de données, règle conceptuel et physique

Au niveau MCD, les attributs portent uniquement des types conceptuels abstraits, les sept suivants : texte, entier, decimal, booleen, date, datetime, heure. Le MCD ne connaît jamais les types SQL.

Les types SQL concrets, comme VARCHAR, INT ou TEXT, et leurs tailles, apparaissent seulement au niveau MPD, via un mappage vers la base cible, MySQL, PostgreSQL ou SQLite. Le passage du conceptuel au physique se fait à cette étape, et le mappage reste éditable par attribut. Ne remonte jamais un type SQL dans le modèle conceptuel.

## Dictionnaire central des propriétés

Le dictionnaire est la liste maîtresse des propriétés. Une propriété, un nom et un type conceptuel, est définie une seule fois. Les entités et les associations la référencent au lieu de la redéfinir. Une propriété est placée dans au plus une entité ou une association, c'est la règle d'unicité de Merise. Une propriété peut exister dans le dictionnaire sans être placée. Ne redéfinis jamais une propriété en double.

Exception réglée par document : les conventions du modèle (`src/model/conventions.ts`, `mcd.conventions`, racine Yjs `conventions`). Le style Souple autorise des homonymes dans le dictionnaire (`id` dans chaque entité, chacun sa propriété), un nom de table au choix, les tables au pluriel et les clés en `place_id`. Les règles de nommage (révision 2 : format des clés, singulier, écriture et préfixe des tables, jonctions, colonnes) vivent dans la racine Yjs `namingConventions`, et le serveur empêche un client plus ancien que `clients.naming_version` de les effacer. Chaque changement est noté dans l'historique des conventions (`src/model/conventionsLog.ts`, `conventionsLog` dans le fichier et en racine Yjs), signalé aux autres par une pastille (`ConventionsNotice.tsx`) et réversible réglage par réglage (`ConventionsHistoryDialog.tsx`). En co-édition, seul le propriétaire du fichier change les conventions (`conventionsAccess.ts` : l'élève de son travail, le prof qui corrige, le créateur d'un groupe). Tout est éteint par défaut. Une demande de prof qui casse une règle Merise devient une règle de ce type, jamais un refus.

## Accessibilité (exigence forte)

Vise le niveau WCAG 2.1 AA.

- Tout doit être utilisable au clavier, pas seulement à la souris.
- États de focus visibles partout.
- Contrastes suffisants. La couleur n'est jamais la seule façon de transmettre une information.
- HTML sémantique et libellés ARIA sur les contrôles.
- Tailles de texte lisibles, interface qui s'adapte au tactile et aux tablettes.

## Conventions de code

- TypeScript strict. Pas de `any`.
- Composants fonctionnels, exports nommés.
- Composants courts, une responsabilité par composant.
- Noms explicites en anglais pour le code, commentaires en français quand ils aident à comprendre une règle Merise.

## Méthode de travail

- Utilise le Plan mode pour toute tâche qui touche plusieurs fichiers.
- Ne devine pas en silence. Si une règle est ambiguë, écris ton hypothèse en une ligne avant de coder.
- Reste dans le périmètre de la tâche demandée. N'ajoute pas de fonctionnalité non demandée.

## Style de la documentation

Pour le README, les commentaires longs et toute doc destinée aux utilisateurs : français clair et direct. Pas de longs tirets, pas de points-virgules décoratifs, pas de formules creuses. Phrases courtes. Voix active.

Déjà livré, à ne plus traiter comme à venir : la génération MLD, MPD et SQL, l'application native Tauri, l'héritage (spécialisation d'entités, voir `src/model/inheritance.ts` et les règles 18 à 24 d'`invariants.md`), l'identification relative (patte marquée (R), règles 25 à 29, clé composée au MLD), les CIF sur une association n-aire (`src/model/cif.ts`, règles 30 à 34, clé de jonction réduite), et l'import depuis un autre outil en proposition de MCD : script SQL (`src/model/sqlImport.ts` et `sqlToMcd.ts`), fichier Looping `.loo` des formats 42 à 51 (`looFile.ts` et `looping.ts`) et texte Mocodo (`mocodo.ts`), avec un socle commun dans `proposal.ts`. La vue UML (`src/model/uml.ts`, `src/canvas/umlToFlow.ts`) rend le MCD en diagramme de classes. Son contenu ne se modifie pas là. Les classes s'y déplacent, et leurs positions vont dans `umlLayout`, à part du layout du MCD (facultatif dans le fichier, même version, racine Yjs `umlLayout`). La banque d'exercices (`src/lib/exerciseBank.ts`, corrigés dans `examples/exercices`) ouvre un cas par le chemin d'un fichier ouvert. Le mode examen (`src/lib/examApi.ts`, `ExamShell`, `assignments/ExamPanel.tsx`) réduit l'élève à son épreuve d'après `/me/exam`. Le verrou réel est côté serveur, l'application ne fait que lire l'état. L'épuration du dictionnaire (`src/model/dictionaryReview.ts`, champ optionnel `status` d'une propriété) suggère synonymes, polysèmes et redondances, sans rien bloquer. Les mises à jour sans perte (`src/lib/serviceStatus.ts`, `ServiceNotices.tsx`, `version.json` publié au build) annoncent une nouvelle version, une maintenance ou une version refusée, et gardent la file d'envoi. L'entête `X-Meriz-Version` part à chaque appel : le serveur s'en sert pour protéger les données 2.0 des anciens clients. Chargement à la demande : le catalogue anglais (`loadEnglish`, `setLanguage` attend le catalogue avant de changer d'écran), les pages de compte (`authPages.ts`, `connectedPages.ts`), l'éditeur et ses vues secondaires (`editorViews.ts`). L'éditeur, l'espace connecté et les vues sont préchargés au repos (`src/lib/whenIdle.ts`) pour rester disponibles hors ligne. Un nouvel écran lourd suit le même chemin. Co-édition économe : la présence ne part que si elle change (`collabProvider.publish`, coordonnées arrondies), à une cadence qui baisse avec le nombre de présents (`src/model/presenceRate.ts`), l'éditeur relit les autres une fois par image, et les curseurs distants glissent entre deux positions (`src/canvas/presenceSmoothing.ts`, `RemotePresenceLayer.tsx`). La sélection et le cadre de sélection des autres suivent la même horloge que leur curseur lissé (`src/canvas/presenceClock.ts`) : le cadre s'allume quand le curseur arrive, et le retard tombe à zéro pendant qu'ils déplacent des objets. Un arrivant reçoit une seule réponse : le premier qui répond fait taire les autres (champs `from` et `to`, ignorés par les anciens clients). Le format des messages ne change pas, pour qu'un ancien client et un nouveau travaillent ensemble. Qui est là se lit dans la pile des présents de l'en-tête (`PresenceRoster.tsx`, logique dans `presenceList.ts`) : prof en tête avec son nom écrit, liste complète au clic, « Aller à » et « Suivre » (`src/canvas/PresenceCamera.tsx`, zone morte dans `deadZone.ts`). La bande de co-édition ne garde que les messages d'état et de transparence. Les commentaires se lisent et s'écrivent sur le schéma (`src/canvas/CommentLayer.tsx` : aperçu au survol, bulle au clic, saisie sur place en mode bulle). Une bulle posée sur un objet s'y accroche (`anchor`, placement dans `commentPlacement.ts`) et le suit. L'onglet qui déplace l'objet renvoie aussi la position absolue (`PATCH /comments/{id}/position`) pour les anciens clients. Une classe peut avoir des co-profs : le responsable les invite par email et coche leurs droits (`TeachingTeamSection.tsx`). Le serveur envoie `my_rights`, l'application masque les boutons hors droits via `TeachingRightsContext` (`src/components/teachingRights.ts`). Sans `my_rights` (ancien serveur), un prof a tous les droits. Le vrai contrôle reste côté serveur. Les annonces : un seul emplacement sponsorisé, sans cookie ni script tiers, sur l'accueil de l'appli (`SponsorSlot.tsx`) et sur le site (`adSlot` dans `scripts/site-pages/layout.mjs`, `site/annonce.js`), jamais dans l'éditeur, une classe ou un examen. Les demandes arrivent par la page « Annoncer sur Meriz ». « Masquer les publicités » s'active 30 jours après un don Ko-fi d'au moins 3 € relié au compte (`src/lib/adFree.ts`, cookie `meriz_sans_pub` lu par le site). La 2.1 ajoute SQLite (script avec PRAGMA foreign_keys et clés dans le CREATE TABLE, base `.sqlite` construite dans le navigateur par sql.js, chargé à la demande : `src/lib/sqliteFile.ts`), les actions ON DELETE et ON UPDATE par clé et les options du script (`MpdSettings.foreignKeyActions` et `sqlStyle`, racine Yjs `sqlOptions`), la notation PK/FK du MLD (`mldNotation`), « mon réglage » des conventions (`src/lib/conventionsPreset.ts`, `users.conventions_preset`) et les conventions d'un devoir (`assignments.conventions_settings`, appliquées au travail de l'élève à l'ouverture, imposées au choix, rendu différent signalé à la correction). Le serveur protège chaque fonction récente par sa version minimale (`clients.feature_versions`). Banc de charge : `npm run bench:collab`, contre un Reverb local seulement (voir `docs/collab-charge.md`). Limite connue : la génération Laravel et Symfony produit les tables et les clés de l'héritage, pas de méthode de relation pour le lien « est un ».