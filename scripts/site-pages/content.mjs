/**
 * Le texte écrit à la main des pages générées par build-site-pages.mjs.
 *
 * Tout le reste (énoncés, règles, corrigés, MLD, SQL) vient du code de
 * l'application. Ici, seulement ce que l'application ne sait pas dire :
 * où l'on se trompe sur chaque exercice, et vers quelle partie de la
 * page Merise renvoyer.
 */

/** Section de merise.html (mêmes ancres en anglais) à revoir pour chaque exercice. */
export const SEE_ALSO = {
  '01-club-de-sport': 'etape-5',
  '02-bibliotheque': 'etape-6',
  '03-bulletin-de-notes': 'etape-4',
  '04-boutique-en-ligne': 'etape-4',
  '05-college': 'etape-5',
  '06-location-de-voitures': 'etape-3',
  '07-entreprise': 'etape-4',
  '08-agence-de-voyages': 'etape-6',
  '09-hotel': 'entite-faible',
  '10-emploi-du-temps': 'cif',
  '11-hopital': 'heritage',
  '12-universite': 'etape-6',
}

/** Les pièges de chaque exercice, du plus fréquent au plus subtil. */
export const PITFALLS = {
  fr: {
    '01-club-de-sport': [
      "La cardinalité se lit depuis l'entité. « Un adhérent pratique au moins un sport » donne (1,n) sur la patte d'Adherent, pas sur celle de Sport.",
      "« Un sport peut n'avoir encore aucun pratiquant » fixe le minimum à 0 côté Sport. Sans cette phrase, on écrit (1,n) des deux côtés.",
      "La date d'inscription décrit l'adhérent. Elle ne dépend pas du sport pratiqué : sa place est dans Adherent, pas dans pratiquer.",
    ],
    '02-bibliotheque': [
      "Un livre a un seul éditeur : la patte de Livre vers publier est (1,1). Au MLD, publier ne devient pas une table, Livre reçoit la clé étrangère #numeroEditeur.",
      "Ecrire est (1,n) des deux côtés : chaque livre a au moins un auteur, et chaque auteur enregistré a écrit au moins un livre. Deux maximums à n donnent une table ecrire.",
      "L'ISBN identifie déjà un livre. Un numéro de livre en plus ferait deux identifiants pour la même chose.",
    ],
    '03-bulletin-de-notes': [
      "La note dépend à la fois de l'élève et de la matière. Elle se place sur l'association obtenir, ni dans Eleve ni dans Matiere.",
      "« Au plus une note sur 20 par matière » n'est pas une cardinalité (0,1). C'est la clé de la table obtenir, le couple (numeroEleve, codeMatiere), qui interdit une deuxième note.",
      "Le coefficient ne change pas d'un élève à l'autre : il décrit la matière.",
    ],
    '04-boutique-en-ligne': [
      "La quantité dépend de la commande et du produit : c'est un attribut de contenir.",
      "Ici, le prix est celui du produit. Si l'énoncé demandait le prix payé au moment de la commande, il faudrait le garder aussi sur contenir, car le prix du produit change.",
      "« Il peut avoir créé son compte sans rien commander » donne (0,n) côté Client. Une commande, elle, a toujours un client : (1,1).",
    ],
    '05-college': [
      "Enseignant et Classe sont reliés deux fois, et ce sont deux faits différents : qui enseigne dans la classe, et qui en est professeur principal. Une seule association perdrait le second.",
      "Une classe a un seul professeur principal : (1,1) côté Classe. Au MLD, Classe reçoit #numeroEnseignant, alors qu'enseigner devient une table de jonction.",
      "« Elle compte au moins un élève » met le minimum à 1 côté Classe sur appartenir.",
    ],
    '06-location-de-voitures': [
      "La location est une entité, pas une association entre Client et Voiture. Un client peut louer plusieurs fois la même voiture, et une association n'admet qu'une occurrence par couple client et voiture.",
      "Les dates et le kilométrage décrivent une location précise : elle a son propre identifiant, numeroLocation.",
      "Une voiture est rattachée à une seule agence, et une agence possède au moins une voiture : (1,1) côté Voiture, (1,n) côté Agence.",
    ],
    '07-entreprise': [
      "Le chef est lui-même un employé : encadrer relie Employe à Employe. C'est une association réflexive.",
      "Sans rôles nommés, on ne sait pas quelle patte porte quelle cardinalité. Ici, chef (0,n) et subordonne (0,1).",
      "Un employé a au plus un chef : au MLD, Employe reçoit #chef_matricule, qui peut rester vide pour la personne qui dirige l'entreprise.",
    ],
    '08-agence-de-voyages': [
      "Le départ est une entité : il a un numéro, une date, ses places offertes et son guide. Une simple date sur le voyage ne suffirait pas.",
      "Le nombre de places réservées dépend du client et du départ : c'est un attribut de reserver.",
      "Un départ concerne un seul voyage et un seul guide : deux pattes (1,1), donc deux clés étrangères dans la table Depart.",
    ],
    '09-hotel': [
      "La chambre 12 existe dans plusieurs hôtels : numeroChambre seul n'identifie pas une chambre. La patte (1,1) de Chambre vers Hotel est marquée (R), c'est une identification relative.",
      "Au MLD, la clé de Chambre réunit #numeroHotel et numeroChambre. Sejour reçoit donc une clé étrangère sur ces deux colonnes, pas une seule.",
      "Un identifiant artificiel de chambre, unique dans toute la chaîne, ferait disparaître la règle « numérotées dans chaque hôtel » du modèle.",
    ],
    '10-emploi-du-temps': [
      "Le nombre d'heures dépend des trois à la fois : la classe, la matière et l'enseignant. C'est une association ternaire qui porte un attribut.",
      "« Dans une classe, une matière est enseignée par un seul enseignant » est une contrainte d'intégrité fonctionnelle : le couple classe et matière détermine l'enseignant.",
      "Au MLD, la CIF retire l'enseignant de la clé : la table enseigner a pour clé (#codeClasse, #codeMatiere), et #numeroEnseignant n'y est qu'une clé étrangère.",
    ],
    '11-hopital': [
      "Médecin et infirmier sont des spécialisations de Personnel. Ils héritent du matricule, du nom et du service, sans les redéclarer.",
      "« Personne n'est les deux » rend la spécialisation exclusive. « Le personnel administratif n'est ni l'un ni l'autre » la rend partielle. Ce n'est donc pas une partition.",
      "Un patient est suivi par un médecin, pas par n'importe quel membre du personnel : l'association suivre part de Medecin, pas de Personnel.",
    ],
    '12-universite': [
      "Le tutorat relie Etudiant à Etudiant, avec deux rôles. Un étudiant a au plus un tuteur : (0,1) côté tutore, d'où #tuteur_numeroEtudiant dans Etudiant.",
      "La note finale dépend de l'étudiant et du cours : c'est un attribut d'inscrire.",
      "La séance est une entité, reliée à un cours et à une salle par deux pattes (1,1). Mettre la salle dans Cours dirait qu'un cours a toujours lieu dans la même salle.",
    ],
  },
  en: {
    '01-club-de-sport': [
      "A cardinality is read from the entity. “A member plays at least one sport” gives (1,n) on the Adherent leg, not on the Sport leg.",
      "“A sport may have no players yet” sets the minimum to 0 on the Sport side. Without that sentence, people write (1,n) on both sides.",
      "The join date describes the member. It does not depend on the sport played, so it belongs in Adherent, not in pratiquer.",
    ],
    '02-bibliotheque': [
      "A book has a single publisher, so the Livre leg of publier is (1,1). In the logical model publier does not become a table: Livre gets the foreign key #numeroEditeur.",
      "Ecrire is (1,n) on both sides: every book has at least one author, and every recorded author wrote at least one book. Two maximums of n give an ecrire table.",
      "The ISBN already identifies a book. Adding a book number would give two identifiers for the same thing.",
    ],
    '03-bulletin-de-notes': [
      "The grade depends on both the pupil and the subject. It goes on the obtenir relationship, not in Eleve or Matiere.",
      "“At most one grade out of 20 per subject” is not a (0,1) cardinality. The key of the obtenir table, the pair (numeroEleve, codeMatiere), is what prevents a second grade.",
      "The weight does not change from one pupil to another: it describes the subject.",
    ],
    '04-boutique-en-ligne': [
      "The quantity depends on the order and the product: it is an attribute of contenir.",
      "Here the price is the product's price. If the brief asked for the price paid at the time of the order, it would also have to be kept on contenir, because product prices change.",
      "“They may have created an account without ordering anything” gives (0,n) on the Client side. An order always has a customer: (1,1).",
    ],
    '05-college': [
      "Enseignant and Classe are linked twice, and these are two different facts: who teaches the class, and who is its form tutor. A single relationship would lose the second one.",
      "A class has a single form tutor: (1,1) on the Classe side. In the logical model Classe gets #numeroEnseignant, while enseigner becomes a junction table.",
      "“It has at least one pupil” sets the minimum to 1 on the Classe side of appartenir.",
    ],
    '06-location-de-voitures': [
      "A rental is an entity, not a relationship between Client and Voiture. A customer can rent the same car several times, and a relationship allows only one occurrence per customer and car pair.",
      "The dates and the mileage describe one specific rental, so it has its own identifier, numeroLocation.",
      "A car belongs to a single branch, and a branch owns at least one car: (1,1) on the Voiture side, (1,n) on the Agence side.",
    ],
    '07-entreprise': [
      "The manager is also an employee: encadrer links Employe to Employe. It is a reflexive relationship.",
      "Without named roles, there is no telling which leg carries which cardinality. Here, chef (0,n) and subordonne (0,1).",
      "An employee has at most one manager: in the logical model Employe gets #chef_matricule, which stays empty for the person at the top.",
    ],
    '08-agence-de-voyages': [
      "A departure is an entity: it has a number, a date, its seats on offer and its guide. A plain date on the tour would not be enough.",
      "The number of seats booked depends on the customer and the departure: it is an attribute of reserver.",
      "A departure concerns a single tour and a single guide: two (1,1) legs, so two foreign keys in the Depart table.",
    ],
    '09-hotel': [
      "Room 12 exists in several hotels, so numeroChambre alone does not identify a room. The (1,1) leg from Chambre to Hotel is marked (R): this is relative identification.",
      "In the logical model the key of Chambre combines #numeroHotel and numeroChambre. Sejour therefore gets a foreign key on both columns, not just one.",
      "An artificial room identifier, unique across the whole chain, would remove the rule “numbered within each hotel” from the model.",
    ],
    '10-emploi-du-temps': [
      "The number of hours depends on all three at once: the class, the subject and the teacher. It is a ternary relationship with an attribute.",
      "“Within a class, a subject is taught by exactly one teacher” is a functional integrity constraint (CIF): the class and subject pair determines the teacher.",
      "In the logical model the constraint removes the teacher from the key: the enseigner table has the key (#codeClasse, #codeMatiere), and #numeroEnseignant is only a foreign key there.",
    ],
    '11-hopital': [
      "Doctors and nurses are specialisations of Personnel. They inherit the staff number, the name and the ward without declaring them again.",
      "“Nobody is both” makes the specialisation exclusive. “Administrative staff are neither” makes it partial. So it is not a partition.",
      "A patient is followed by a doctor, not by any member of staff: the suivre relationship starts from Medecin, not from Personnel.",
    ],
    '12-universite': [
      "Tutoring links Etudiant to Etudiant, with two roles. A student has at most one tutor: (0,1) on the tutore side, hence #tuteur_numeroEtudiant in Etudiant.",
      "The final grade depends on the student and the course: it is an attribute of inscrire.",
      "A session is an entity, linked to a course and to a room by two (1,1) legs. Putting the room in Cours would say a course always takes place in the same room.",
    ],
  },
}

/** Le script d'exemple de la page SQL, et ce qu'on en dit. */
export const SQL_EXAMPLE = {
  fr: `CREATE TABLE classe (
  code_classe VARCHAR(10) PRIMARY KEY,
  niveau VARCHAR(10) NOT NULL
);

CREATE TABLE eleve (
  numero_eleve INT AUTO_INCREMENT PRIMARY KEY,
  nom VARCHAR(50) NOT NULL,
  prenom VARCHAR(50) NOT NULL,
  code_classe VARCHAR(10) NOT NULL,
  FOREIGN KEY (code_classe) REFERENCES classe (code_classe)
);

CREATE TABLE matiere (
  code_matiere VARCHAR(10) PRIMARY KEY,
  libelle VARCHAR(50) NOT NULL
);

CREATE TABLE note (
  numero_eleve INT NOT NULL,
  code_matiere VARCHAR(10) NOT NULL,
  valeur DECIMAL(4,2) NOT NULL,
  PRIMARY KEY (numero_eleve, code_matiere),
  FOREIGN KEY (numero_eleve) REFERENCES eleve (numero_eleve),
  FOREIGN KEY (code_matiere) REFERENCES matiere (code_matiere)
);`,
  en: `CREATE TABLE class (
  class_code VARCHAR(10) PRIMARY KEY,
  year_group VARCHAR(10) NOT NULL
);

CREATE TABLE pupil (
  pupil_number INT AUTO_INCREMENT PRIMARY KEY,
  last_name VARCHAR(50) NOT NULL,
  first_name VARCHAR(50) NOT NULL,
  class_code VARCHAR(10) NOT NULL,
  FOREIGN KEY (class_code) REFERENCES class (class_code)
);

CREATE TABLE subject (
  subject_code VARCHAR(10) PRIMARY KEY,
  label VARCHAR(50) NOT NULL
);

CREATE TABLE mark (
  pupil_number INT NOT NULL,
  subject_code VARCHAR(10) NOT NULL,
  mark_value DECIMAL(4,2) NOT NULL,
  PRIMARY KEY (pupil_number, subject_code),
  FOREIGN KEY (pupil_number) REFERENCES pupil (pupil_number),
  FOREIGN KEY (subject_code) REFERENCES subject (subject_code)
);`,
}
