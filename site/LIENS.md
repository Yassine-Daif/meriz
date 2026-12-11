# Les liens du site vitrine

Ce fichier dit où vivent les adresses du site, et quoi reprendre si
elles changent. Il n'est pas déployé.

## 1. L'application web

Valeur en place : `https://app.meriz.fr`

Sur chaque page, trois liens : le bouton de la barre de navigation,
celui du menu des petits écrans et celui du pied de page. S'y ajoutent
les deux actions de l'accueil, celle de la fin de la page Fonctions,
celle de la page Merise, celle de la page Télécharger et celle de la
page des nouveautés. La version anglaise suit le même plan, avec
`?lang=en`.

L'application est servie **à la racine de ce sous-domaine**, sans
préfixe de chemin. Pour les retrouver :

```
grep -rn "app.meriz.fr" site/*.html
```

## 2. Les téléchargements

Deux formes coexistent, et c'est voulu.

**Dans la page servie**, les sept boutons pointent vers
`https://github.com/Yassine-Daif/meriz/releases/latest`. C'est le repli :
il reste valable à chaque publication, et il mène quelque part même si
rien ne s'exécute.

**Au chargement**, `telechargement.js` lit la dernière publication sur
l'API de GitHub et réécrit chaque bouton vers son fichier précis, avec
l'attribut `download` et le poids réel. Le visiteur reçoit donc le
fichier directement, sans passer par la page des versions.

Les binaires portent leur numéro de version dans leur nom, par exemple
`Meriz_1.0.1_x64-setup.exe` : c'est pourquoi l'adresse exacte ne peut
pas être écrite dans la page.

Si l'API ne répond pas, quota atteint ou réseau coupé, les boutons
gardent le repli et la ligne de version reste masquée plutôt que
d'afficher un numéro faux.

## 2 bis. Le formulaire de contact

Valeur en place : `https://api.meriz.fr/api/contact`

Elle est écrite dans l'attribut `action` du formulaire de `contact.html`
et de `en/contact.html`. `contact.js` la lit là, rien n'est en dur dans le
script. Le serveur doit compter `https://meriz.fr` dans
`CORS_ALLOWED_ORIGINS`, sinon le navigateur bloque l'envoi. Les messages
se lisent dans l'admin, Pilotage > Messages de contact.

## 2 ter. Les dons

Valeur en place : `https://ko-fi.com/meriz_app`

Elle vit dans la constante `KOFI` de `scripts/site-pages/support.mjs`,
qui produit `soutenir.html` et `en/support.html`. Le lien Soutenir de la
navigation, du menu mobile et du pied de page pointe vers ces pages, pas
vers Ko-fi : seules elles portent l'adresse du don. L'encart sous
« Commencer maintenant » de `index.html` et `en/index.html` mène aussi à
la page Soutenir. Côté dépôt, `.github/FUNDING.yml` et le README
reprennent la même adresse.

Changer de plateforme : modifier `KOFI`, relancer
`node scripts/build-site-pages.mjs`, puis `FUNDING.yml` et le README.
Le montant « environ 70 € par an » est écrit dans `support.mjs` et le
README, à garder identique.

## 3. Le numéro de version

Il paraît à trois endroits : le badge de la barre de navigation
(`[data-version-courte]`), la carte de téléchargement
(`[data-version-carte]`) et le pied de page (`[data-version]`). Il est
toujours lu sur la dernière publication, jamais écrit en dur.

Sur la page Télécharger, c'est `telechargement.js` qui les remplit. Sur
les trois autres, c'est la dernière partie de `site.js`. Un seul appel
par page.

## 4. Les pages générées

Ces pages ne s'écrivent pas à la main :

- les exercices corrigés (`exercices/`, `en/exercises/`) ;
- « script SQL en schéma » (`sql-vers-mcd.html`, `en/sql-to-diagram.html`) ;
- « du MCD au SQL » et « du MCD à l'UML » (`mcd-vers-sql.html`,
  `mcd-vers-uml.html`, `en/erd-to-sql.html`, `en/erd-to-uml.html`) ;
- les comparaisons (`alternatives/`, `en/alternatives/`) ;
- les guides cardinalités, normalisation et glossaire
  (`cardinalites-merise.html`, `normalisation-base-de-donnees.html`,
  `glossaire-merise.html`, `en/merise-cardinalities.html`,
  `en/database-normalization.html`, `en/merise-glossary.html`) ;
- les pages par public (`meriz-bts-sio.html`,
  `meriz-but-informatique.html`, `professeurs.html`, et en anglais
  `en/meriz-bts-sio.html`, `en/meriz-but-informatique.html`,
  `en/teachers.html`).

Elles sortent du code de l'application : énoncés, corrigés, MLD, SQL et
UML viennent des mêmes fonctions que dans Meriz. Le texte écrit à la
main est dans `scripts/site-pages/` : `content.mjs` (pièges, script
d'exemple), `conversions.mjs` (règles de passage), `alternatives.mjs`
(comparaisons), `guides.mjs` (guides et glossaire) et `audiences.mjs`
(pages par public), `sources.mjs` (sources et bibliographie). `layout.mjs` porte le gabarit commun.

Les comparaisons citent d'autres outils. Chaque fait vient de leur page
officielle, lue à la date `VERIFIED` d'`alternatives.mjs`. À relire au
moins une fois par an : version, licence, prix changent.

Les pages BTS SIO et BUT citent les textes officiels du diplôme : la
fiche RNCP40792 de France compétences et le programme national du BUT
Informatique (2022, mis à jour en 2023). Faits lus à la date `VERIFIED`
d'`audiences.mjs`. À relire chaque année, à la rentrée : un référentiel
rénové change les blocs, les ressources et leurs numéros.

La page « Sources et bibliographie » (`sources.html`, `en/sources.html`)
sort de `sources.mjs`. Ce fichier est le seul endroit où vivent les
adresses des sources : articles (par leur DOI), normes, documentations,
programmes, livres (ISBN et notice Sudoc, jamais de lien marchand). Les
autres modules les citent par leur clé (`sourceUrl`, et `sourcesNote`
pour la ligne « Sources » en bas de page). Pour changer une adresse, on
la change là, puis on régénère. `merise.html` et `en/merise.html`, écrits
à la main, citent Wikipédia et la notice Sudoc dans « D'où vient
Merise » : à reprendre à la main si ces adresses changent. Les liens
ont été ouverts à la date `CHECKED` de `sources.mjs`. Les relire une fois
par an, hors CI (les sites tiers ne doivent pas faire échouer le build).
Les pages de l’ACM (doi.org) et de dev.mysql.com refusent les robots : un 403 venant d'elles
n'est pas un lien mort.

Le guide des cardinalités montre les messages de la vérification tels
que l'appli les affiche (`src/model/validate.ts`). Un message reformulé
dans l'appli change la page : `--check` le signale.

```
node scripts/build-site-pages.mjs          # réécrit les pages
node scripts/build-site-pages.mjs --check  # échoue si une page est en retard
```

Le générateur réécrit aussi le bloc marqué du `sitemap.xml`. La date
`UPDATED` du script donne le `lastmod` et la ligne « Mis à jour le » :
à changer quand le contenu change. Le workflow Site layout lance
`--check` : un exercice modifié dans l'appli sans régénérer le site le
fait échouer.

Les boutons « Ouvrir dans Meriz » portent des liens de partage
(`https://app.meriz.fr/?lang=fr#partage=v1.…`). Le modèle est compressé
dans le fragment, après le `#` : il n'est jamais envoyé au serveur.
L'appli l'ouvre en lecture et propose d'en garder une copie.

Le badge de version de l'en-tête et les lignes « Dernière version » des
pieds de page sont remplis par `site.js` (et `telechargement.js`) depuis
la dernière publication GitHub. Le texte écrit dans le HTML n'est qu'un
repli, lu sans JavaScript ou si GitHub ne répond pas : le mettre à jour
à chaque version mineure ou majeure, dans les pages écrites à la main,
puis régénérer.

L'en-tête et le pied de page sont copiés de `merise.html` et
`en/merise.html` à chaque génération : après une retouche de ces deux
blocs, régénérer.

## Le domaine

Les balises `canonical`, `og:url` et le `sitemap.xml` portent
`https://meriz.fr/`. À reprendre si le domaine change.

## Où vivent les fichiers en production

| Dossier servi | Contenu | Adresse |
| --- | --- | --- |
| `/var/www/meriz-site` | ce dossier `site/` | `https://meriz.fr` |
| `/var/www/meriz-app` | le `dist/` de l'application | `https://app.meriz.fr` |
| `/var/www/meriz-api` | le serveur Laravel | `https://api.meriz.fr` |

## Déployer à la main

Depuis ce poste, qui n'a pas `rsync` :

```
cd site
tar -czf - --exclude=LIENS.md . | ssh ubuntu@5.135.150.216 \
  "rm -rf ~/meriz-site-neuf && mkdir -p ~/meriz-site-neuf && tar -xzf - -C ~/meriz-site-neuf"
ssh ubuntu@5.135.150.216 \
  "rsync -a --delete --delay-updates --chmod=D755,F644 ~/meriz-site-neuf/ /var/www/meriz-site/"
```

`--delay-updates` bascule les fichiers à la fin : personne ne tombe sur
un site à moitié remplacé.

**Après la bascule**, remettre le groupe, que `rsync` ramène sur
`ubuntu` :

```
ssh ubuntu@5.135.150.216 \
  "sudo chgrp -R www-data /var/www/meriz-site && sudo chmod g+s /var/www/meriz-site"
```

Le site reste servi sans cela, les fichiers étant lisibles par tous,
mais le dossier retrouve ainsi l'état posé à l'installation.
