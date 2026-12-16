import { t } from '../i18n/runtime'
import type { McdEditorState } from '../model/mcdReducer'

/**
 * Banque d'exercices : des cas de modélisation, du plus simple au plus
 * riche. Chaque cas a un énoncé (un contexte et des règles de gestion)
 * et un corrigé, un fichier `.meriz.json` du dossier `examples`. Les
 * fichiers ne sont chargés qu'à la demande.
 */

export type ExerciseLevel = 'debuter' | 'entrainer' | 'approfondir'

export interface Exercise {
  id: string
  level: ExerciseLevel
  title: string
  /** Le domaine, en une phrase. */
  context: string
  /** Les règles de gestion, ce que le MCD doit traduire. */
  rules: string[]
  /** Les notions travaillées, en mots courts. */
  notions: string[]
  /** Chemin du corrigé, depuis la racine du projet. */
  file: string
}

const SOLUTIONS = import.meta.glob<string>(
  ['/examples/exercices/*.meriz.json', '/examples/universite.meriz.json'],
  { query: '?raw', import: 'default' },
)

/** Chemins de tous les corrigés présents dans `examples`. */
export const SOLUTION_FILES: readonly string[] = Object.keys(SOLUTIONS)

export const EXERCISE_LEVELS: readonly ExerciseLevel[] = ['debuter', 'entrainer', 'approfondir']

export function levelLabel(level: ExerciseLevel): string {
  switch (level) {
    case 'debuter': return t("Débuter")
    case 'entrainer': return t("S'entraîner")
    case 'approfondir': return t("Approfondir")
  }
}

const exercise = (number: string, slug: string, level: ExerciseLevel, title: string, context: string, rules: string[], notions: string[]): Exercise => ({
  id: `${number}-${slug}`, level, title, context, rules, notions, file: `/examples/exercices/${number}-${slug}.meriz.json`,
})

/** Les cas, dans l'ordre de difficulté. Recalculés à chaque appel, pour suivre la langue. */
export function exercises(): Exercise[] {
  return [
    exercise('01', 'club-de-sport', 'debuter', t("Club de sport"),
      t("Un club multisport veut savoir quels sports pratique chacun de ses adhérents."), [
        t("Un adhérent a un numéro, un nom, un prénom et une date d'inscription."),
        t("Un sport a un code et un libellé."),
        t("Un adhérent pratique au moins un sport, souvent plusieurs."),
        t("Un sport peut n'avoir encore aucun pratiquant."),
      ], [t("Association binaire"), t("Cardinalités (0,n) et (1,n)")]),
    exercise('02', 'bibliotheque', 'debuter', t("Bibliothèque"),
      t("Une bibliothèque municipale décrit les livres de son fonds."), [
        t("Un livre a un ISBN, un titre et une année de parution."),
        t("Un auteur a un numéro, un nom et un prénom. Chaque livre a au moins un auteur, et chaque auteur enregistré a écrit au moins un livre du fonds."),
        t("Un éditeur a un numéro, un nom et une ville. Un livre a un seul éditeur."),
        t("Un éditeur peut être enregistré avant qu'un de ses livres arrive au fonds."),
      ], [t("Cardinalité (1,1)"), t("Clé étrangère au MLD")]),
    exercise('03', 'bulletin-de-notes', 'debuter', t("Bulletin de notes"),
      t("Un collège prépare les bulletins de fin de trimestre."), [
        t("Un élève a un numéro, un nom et un prénom."),
        t("Une matière a un code, un libellé et un coefficient."),
        t("Un élève reçoit au plus une note sur 20 par matière pour le trimestre."),
        t("Un élève peut ne pas encore avoir de note, et une matière peut n'avoir été notée pour personne."),
      ], [t("Association porteuse d'attribut")]),
    exercise('04', 'boutique-en-ligne', 'debuter', t("Boutique en ligne"),
      t("Une boutique en ligne enregistre les commandes de ses clients."), [
        t("Un client a un numéro, un nom et une adresse e-mail. Il peut avoir créé son compte sans rien commander."),
        t("Une commande a un numéro et une date. Elle est passée par un seul client."),
        t("Un produit a une référence, un libellé et un prix unitaire."),
        t("Une commande contient au moins un produit, chacun avec une quantité. Un produit peut n'avoir jamais été commandé."),
      ], [t("Deux associations"), t("Association porteuse d'attribut")]),
    exercise('05', 'college', 'entrainer', t("Collège"),
      t("Un collège organise ses classes et ses équipes pédagogiques."), [
        t("Un élève a un numéro, un nom, un prénom et une date de naissance. Il appartient à une seule classe."),
        t("Une classe a un code, par exemple 4B, et un niveau. Elle compte au moins un élève."),
        t("Un enseignant a un numéro, un nom et une discipline. Il enseigne dans zéro, une ou plusieurs classes, et chaque classe a au moins un enseignant."),
        t("Chaque classe a un seul professeur principal, choisi parmi les enseignants. Un enseignant peut être professeur principal de plusieurs classes, ou d'aucune."),
      ], [t("Deux associations entre les mêmes entités")]),
    exercise('06', 'location-de-voitures', 'entrainer', t("Location de voitures"),
      t("Une société loue des voitures depuis plusieurs agences."), [
        t("Un client a un numéro, un nom et un téléphone."),
        t("Une voiture a une immatriculation, une marque et un modèle. Elle est rattachée à une seule agence."),
        t("Une agence a un code et une ville. Elle possède au moins une voiture."),
        t("Une location a un numéro, une date de début, une date de fin et le kilométrage au départ. Elle concerne un seul client et une seule voiture."),
        t("Un client peut louer plusieurs fois la même voiture."),
      ], [t("Entité ou association"), t("Historique")]),
    exercise('07', 'entreprise', 'entrainer', t("Entreprise"),
      t("Une entreprise décrit son organigramme."), [
        t("Un employé a un matricule, un nom, un prénom et un salaire. Il travaille dans un seul service."),
        t("Un service a un code et un libellé. Il compte au moins un employé."),
        t("Un employé a au plus un chef direct, qui est lui-même un employé. Un chef peut encadrer plusieurs employés."),
      ], [t("Association réflexive"), t("Rôles")]),
    exercise('08', 'agence-de-voyages', 'entrainer', t("Agence de voyages"),
      t("Une agence vend des voyages organisés."), [
        t("Un voyage a un code, un intitulé et un prix. Il visite au moins un pays."),
        t("Un pays a un code de trois lettres et un nom."),
        t("Un voyage est proposé à une ou plusieurs dates. Chaque départ a un numéro, une date et un nombre de places offertes. Il concerne un seul voyage."),
        t("Chaque départ est accompagné par un seul guide. Un guide a un numéro, un nom et une langue."),
        t("Un client a un numéro, un nom et une adresse e-mail. Il réserve un nombre de places sur un ou plusieurs départs."),
      ], [t("Modèle complet"), t("Tables de liaison")]),
    exercise('09', 'hotel', 'approfondir', t("Hôtel"),
      t("Une chaîne hôtelière suit les séjours dans ses hôtels."), [
        t("Un hôtel a un numéro, un nom, une ville et un nombre d'étoiles."),
        t("Les chambres sont numérotées dans chaque hôtel : la chambre 12 existe dans plusieurs hôtels. Une chambre a aussi un étage et un prix par nuit."),
        t("Un client a un numéro, un nom et un téléphone."),
        t("Un séjour a un numéro, une date d'arrivée et une date de départ. Il est fait par un seul client, dans une seule chambre."),
      ], [t("Identification relative")]),
    exercise('10', 'emploi-du-temps', 'approfondir', t("Emploi du temps"),
      t("Un lycée prépare l'emploi du temps de l'année."), [
        t("Une classe a un code et un effectif. Une matière a un code et un libellé. Un enseignant a un numéro et un nom."),
        t("On enregistre qui enseigne quelle matière à quelle classe, avec le nombre d'heures par semaine."),
        t("Dans une classe, une matière est enseignée par un seul enseignant."),
        t("Un enseignant peut enseigner plusieurs matières, à plusieurs classes."),
      ], [t("Association ternaire"), t("CIF")]),
    exercise('11', 'hopital', 'approfondir', t("Hôpital"),
      t("Un hôpital tient le registre de son personnel."), [
        t("Un membre du personnel a un matricule, un nom, un prénom et une date d'embauche. Il est affecté à un seul service."),
        t("Un service a un code et un nom."),
        t("Certains membres du personnel sont médecins, avec une spécialité. D'autres sont infirmiers, avec un grade. Personne n'est les deux, et le personnel administratif n'est ni l'un ni l'autre."),
        t("Un patient a un numéro, un nom et une date de naissance. Il est suivi par un seul médecin référent."),
      ], [t("Spécialisation"), t("Héritage")]),
    {
      id: '12-universite',
      level: 'approfondir',
      title: t("Université"),
      context: t("Une université organise ses cours, ses séances et le tutorat entre étudiants."),
      rules: [
        t("Un étudiant a un numéro, un nom, un prénom, une date de naissance, et l'on sait s'il est boursier. Il prépare un seul diplôme, qui a un code et un libellé."),
        t("Un cours a un code, un intitulé et un coefficient. Un étudiant s'inscrit à des cours et obtient une note finale dans chacun."),
        t("Un enseignant a un numéro, un nom et une adresse e-mail. Chaque cours a au moins un enseignant, et chaque enseignant assure au moins un cours."),
        t("Une séance a un numéro, un début et une durée. Elle concerne un seul cours et a lieu dans une seule salle, qui a un numéro et une capacité."),
        t("Un étudiant peut être le tuteur de plusieurs autres. Un étudiant a au plus un tuteur."),
      ],
      notions: [t("Synthèse"), t("Association réflexive"), t("Association porteuse d'attribut")],
      file: '/examples/universite.meriz.json',
    },
  ]
}

/** Le texte du corrigé, chargé à la demande. */
export async function loadSolution(exercise: Exercise): Promise<string> {
  const load = SOLUTIONS[exercise.file]
  if (!load) throw new Error(t("Le corrigé de « {0} » est introuvable.", [exercise.title]))
  return load()
}

/**
 * Point de départ d'un exercice : le dictionnaire du corrigé, sans
 * aucune propriété placée. Il reste à construire les entités et les
 * associations, comme on le fait en Merise après le dictionnaire.
 */
export function starterState(solution: McdEditorState): McdEditorState {
  return {
    mcd: { properties: solution.mcd.properties, entities: [], associations: [] },
    layout: {},
  }
}
