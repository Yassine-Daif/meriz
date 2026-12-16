import { createContext, useContext } from 'react'
import type { MyTeachingRights } from '../lib/classroomsApi'

/**
 * Mes droits de prof dans la classe ouverte. Hors d'une classe (boîte « à
 * corriger », ancien serveur), un prof a tout : le serveur, lui, refuse
 * toujours ce qui sort des droits d'un co-prof.
 */
export const TeachingRightsContext = createContext<MyTeachingRights>({
  owner: true,
  grade: true,
  assign: true,
  students: true,
  library: true,
})

export function useTeachingRights(): MyTeachingRights {
  return useContext(TeachingRightsContext)
}
