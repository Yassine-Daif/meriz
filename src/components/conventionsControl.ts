import { createContext } from 'react'

/**
 * Ce que l'éditeur dit des conventions à l'inspecteur : peut-on les
 * changer, sont-elles partagées en direct, et comment ouvrir leur
 * historique. Sans éditeur autour (essais, aperçus), tout reste ouvert.
 */
export interface ConventionsControl {
  canEdit: boolean
  /** Le devoir impose ses conventions : l'élève ne les change pas. */
  imposed?: boolean
  /** Document en lecture seule (lien partagé, consultation) : rien ne se change, sans propriétaire en cause. */
  readOnly?: boolean
  /** Le prof a changé les conventions du devoir depuis l'ouverture. */
  changedLater?: boolean
  /** Co-édition : un changement vaut pour tous ceux qui sont sur le fichier. */
  shared: boolean
  historyCount: number
  onOpenHistory?: () => void
}

export const ConventionsControlContext = createContext<ConventionsControl>({ canEdit: true, shared: false, historyCount: 0 })
