import { describe, expect, it } from 'vitest'
import { exampleLayout } from '../model/example'
import { clientCommande, commandeLignes, inscription, personneEtudiantEnseignant, tutorat } from '../model/testFixtures'
import { mcdToUml } from '../model/uml'
import { UML_MARKERS, UML_SPREAD, umlToFlow } from './umlToFlow'

describe('diagramme UML en nœuds React Flow', () => {
  it('place chaque classe à la position de son entité au MCD, écartée', () => {
    const { nodes, edges } = umlToFlow(mcdToUml(clientCommande), exampleLayout)
    const client = exampleLayout['ent-client']!
    expect(nodes.find((node) => node.id === 'ent-client')!.position).toEqual({ x: client.x * UML_SPREAD, y: client.y * UML_SPREAD })
    expect(edges).toHaveLength(1)
    expect(edges[0]).toMatchObject({ source: 'ent-client', target: 'ent-commande', data: { sourceLabel: '1', targetLabel: '0..*', centerLabel: 'passer' } })
    expect(edges[0]!.ariaLabel).toContain('un objet Client est lié à 0..* Commande')
  })

  it('relie une classe-association en pointillé au point de son association', () => {
    const { nodes, edges } = umlToFlow(mcdToUml(inscription), {})
    expect(nodes.map((node) => node.type).sort()).toEqual(['umlClass', 'umlClass', 'umlClass', 'umlHub'])
    expect(edges.find((edge) => edge.data?.dashed)).toMatchObject({ target: 'asso-inscrire' })
  })

  it('fait passer par un point la seconde association entre les mêmes classes', () => {
    const passer = clientCommande.associations[0]!
    const mcd = { ...clientCommande, associations: [passer, { ...passer, id: 'asso-livrer', name: 'livrer', legs: passer.legs.map((leg) => ({ ...leg, id: `${leg.id}-bis` })) }] }
    const { nodes, edges } = umlToFlow(mcdToUml(mcd), {})
    expect(nodes.filter((node) => node.type === 'umlHub').map((node) => node.id)).toEqual(['asso-livrer'])
    expect(edges).toHaveLength(3)
  })

  it('écarte les deux bouts d’un lien réflexif', () => {
    const { edges } = umlToFlow(mcdToUml(tutorat), {})
    expect(edges.map((edge) => edge.targetHandle?.slice(-2))).toEqual(['-a', '-b'])
  })

  it('dessine composition et généralisation avec leurs marqueurs', () => {
    const composition = umlToFlow(mcdToUml(commandeLignes), {}).edges.find((edge) => edge.id === 'uml-asso-contenir')!
    expect(composition.markerStart).toBe(UML_MARKERS.diamond)
    const generalizations = umlToFlow(mcdToUml(personneEtudiantEnseignant), {}).edges.filter((edge) => edge.markerEnd === UML_MARKERS.triangle)
    expect(generalizations.map((edge) => edge.target)).toEqual(['ent-personne', 'ent-personne'])
    expect(generalizations[0]!.data?.centerLabel).toBe('{complete, disjoint}')
  })
})

describe('diagramme UML, positions choisies dans la vue', () => {
  it('une position enregistrée prime, les autres restent calculées', () => {
    const { nodes } = umlToFlow(mcdToUml(clientCommande), exampleLayout, { 'ent-client': { x: 5, y: 6 } })
    expect(nodes.find((node) => node.id === 'ent-client')!.position).toEqual({ x: 5, y: 6 })
    const commande = exampleLayout['ent-commande']!
    expect(nodes.find((node) => node.id === 'ent-commande')!.position).toEqual({ x: commande.x * UML_SPREAD, y: commande.y * UML_SPREAD })
  })

  it('une classe-association suit son point déplacé, sauf si elle a sa propre place', () => {
    const diagram = mcdToUml(inscription)
    const hub = { x: 100, y: 100 }
    const followed = umlToFlow(diagram, {}, { 'asso-inscrire': hub }).nodes
    expect(followed.find((node) => node.id === 'asso-inscrire')!.position).toEqual(hub)
    const free = followed.find((node) => node.id === 'asso-inscrire-classe')!.position
    expect(free.y).toBeGreaterThan(hub.y)
    const own = umlToFlow(diagram, {}, { 'asso-inscrire': hub, 'asso-inscrire-classe': { x: 0, y: 0 } }).nodes
    expect(own.find((node) => node.id === 'asso-inscrire-classe')!.position).toEqual({ x: 0, y: 0 })
  })
})
