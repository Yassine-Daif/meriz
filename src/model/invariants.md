# Invariants de validité du MCD

Règles qu'un MCD doit respecter pour être valide. Cette liste sert de spécification à la fonction de validation (`validate.ts`). Les types de `mcd.ts` garantissent la forme des données, ces invariants garantissent leur cohérence.

## Identifiants techniques

1. Tous les `id` du modèle (propriétés, entités, associations, pattes, spécialisations) sont uniques dans le modèle entier.

## Dictionnaire des propriétés

2. Chaque propriété a un nom non vide.
3. Deux propriétés distinctes ne portent pas le même nom : une propriété est définie une seule fois dans le dictionnaire.
4. Une propriété peut exister sans être placée. Ce n'est pas un problème de validité.

## Placements (références)

5. Chaque référence d'attribut pointe vers une propriété existante du dictionnaire.
6. Une propriété est placée dans au plus un porteur (entité ou association), et au plus une fois dans ce porteur. C'est la règle d'unicité de Merise.

## Entités

7. Chaque entité a un nom non vide.
8. Deux entités distinctes n'ont pas le même nom.
9. Chaque entité a au moins un attribut (une référence). Une entité fille en est dispensée : elle hérite des attributs de sa mère.
10. Chaque entité a au moins une référence marquée `isIdentifier` (identifiant simple ou composé). Une entité fille en est dispensée : voir la règle 23.

## Associations

11. Chaque association a un nom non vide.
12. Deux associations distinctes n'ont pas le même nom. Une association peut en revanche porter le même nom qu'une entité, les deux familles sont des espaces de noms séparés.
13. Chaque association a au moins deux pattes. Deux pattes pour une binaire, trois ou plus pour une ternaire et au-delà.
14. Aucune référence d'association n'est marquée `isIdentifier` : être identifiant est un rôle réservé aux placements dans une entité.

## Pattes

15. Chaque patte référence l'`id` d'une entité existante du modèle.
16. Si plusieurs pattes d'une même association visent la même entité (association réflexive), chaque patte concernée porte un rôle, et ces rôles sont distincts entre eux.

## Cardinalités

17. Les cardinalités valides sont exactement (0,1), (1,1), (0,n), (1,n). Le type `Cardinality` le garantit à la compilation, et `persistence.ts` le revérifie à l'ouverture d'un fichier.

## Spécialisations

Une spécialisation relie une entité mère à ses entités filles. Elle porte deux contraintes : la couverture (totale ou partielle) et la disjonction (exclusive ou avec recouvrement). Notations : XT pour exclusive et totale, X pour exclusive et partielle, T pour recouvrement et totale, aucune pour recouvrement et partielle.

18. La mère et chaque fille référencent l'`id` d'une entité existante.
19. Une spécialisation a au moins une fille.
20. Une fille n'est pas sa propre mère et figure une seule fois dans sa spécialisation.
21. Une entité est fille d'au plus une spécialisation : pas d'héritage multiple. Une fille peut en revanche être mère d'une autre spécialisation.
22. La hiérarchie ne forme aucun cycle : une entité ne descend pas d'elle-même.
23. Une fille ne déclare aucun identifiant : elle hérite de celui de sa mère.
24. Une spécialisation à une seule fille ne porte ni exclusion ni totalité : ces contraintes demandent au moins deux filles.

Avertissement, sans blocage : une association ordinaire qui relie une fille à sa mère double le lien « est un » déjà porté par la spécialisation.

## Identification relative

Une patte peut porter l'identification relative : l'entité au bout de cette patte, dite faible, est identifiée en partie par l'entité en face, dite forte. Exemple : une ligne de commande est identifiée par sa commande plus son numéro de ligne.

25. Une patte relative porte la cardinalité (1,1).
26. Une patte relative appartient à une association binaire.
27. Une entité faible garde au moins un identifiant propre, qui complète la clé de l'entité forte.
28. L'identification relative ne forme aucun cycle : une entité faible ne dépend pas, de proche en proche, d'elle-même.
29. Une fille de spécialisation n'est pas identifiée relativement : elle hérite déjà la clé de sa mère.

## Contraintes d'intégrité fonctionnelle (CIF)

Une CIF porte sur une association d'au moins trois pattes : une occurrence de chaque entité source détermine au plus une occurrence de l'entité cible. Exemple : dans livrer(Fournisseur, Produit, Magasin), {Produit, Magasin} → Fournisseur. Au MLD, la cible quitte la clé primaire de la table de jonction et reste une clé étrangère NOT NULL.

30. Une CIF porte sur une association d'au moins trois pattes. En binaire, la cardinalité maximale 1 dit déjà la dépendance.
31. La cible et les sources d'une CIF sont des pattes de son association. Il y a au moins une source, la cible n'en fait pas partie, et aucune source n'est répétée.
32. Une association ne porte pas deux fois la même CIF.

Avertissements, sans blocage : une source à cardinalité maximale 1 rend la CIF inutile, l'association gagnerait à être découpée (33). Une CIF dont la cible ou une source a déjà quitté la clé à cause d'une CIF précédente reste sans effet sur la clé (34).

## Épuration du dictionnaire

Chaque propriété peut porter un statut de relecture : à vérifier, synonyme, polysème, redondance ou propre. Ce n'est pas une règle. Le statut ne change pas la validité du modèle, ne bloque aucune génération et n'apparaît ni au MLD ni au SQL. Les suggestions de `src/model/dictionaryReview.ts` repèrent des cas probables, l'élève tranche. Un fichier sans statut reste valide, un statut inconnu est ignoré à la lecture.

## Conventions du modèle

Meriz part de Merise, mais toutes les écoles n'enseignent pas pareil. Un document peut assouplir certaines règles, chacune à part, toutes éteintes par défaut (`mcd.conventions`, `src/model/conventions.ts`). Sans conventions, rien ne change.

35. Noms d'attributs partagés : deux propriétés du dictionnaire peuvent porter le même nom (`id`, `createdAt`). Chacune reste placée au plus une fois. Deux attributs du même nom dans un même porteur restent interdits. Au MLD, une clé étrangère ou une colonne de jonction homonyme prend le nom de son entité en préfixe (`Customer_id`).
36. Nom de table au choix, et tables d'entité au pluriel (règle française ou anglaise). Le nom choisi l'emporte sur le pluriel, une association garde son nom. Deux tables ne finissent jamais avec le même nom.
37. Règles de nommage (révision 2) : elles ne touchent qu'au MLD et au SQL, jamais au MCD. Format des clés étrangères (`place_id`, `id_place`, `placeId`, `PlaceId`) : la clé prend toujours le nom de l'entité visée, ou le rôle de la patte s'il y en a un. Une fille garde la clé de sa mère. Entité au singulier dans les clés, avec un nom corrigeable par entité. Écriture des tables (minuscules, majuscules, PascalCase) et préfixe, jamais appliqués à un nom choisi. Tables de jonction nommées d'après leurs tables ou leurs entités. Écriture des colonnes (snake_case, camelCase). Un document Souple d'avant la révision 2 reçoit ces règles à la lecture.
38. Notation du MLD (`mldNotation`) : PK et FK en toutes lettres, ou souligné et # par défaut. Les conventions d'un devoir remplacent celles du travail de l'élève à l'ouverture, en gardant ses noms de tables et de clés choisis.
39. SQLite : les clés étrangères s'écrivent dans le CREATE TABLE, le script commence par `PRAGMA foreign_keys = ON;`, un identifiant entier auto-incrémenté devient `INTEGER PRIMARY KEY AUTOINCREMENT`. Une action SET NULL est refusée sur une clé obligatoire.
