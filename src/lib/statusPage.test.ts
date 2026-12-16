import { describe, expect, it } from 'vitest'
import { statusPageUrl } from './statusPage'

describe('adresse de la page de statut', () => {
  it('garde une adresse http(s) valide, sans barre finale', () => {
    expect(statusPageUrl('https://status.meriz.fr/')).toBe('https://status.meriz.fr')
  })

  it('ne donne rien sans adresse ou avec une adresse invalide', () => {
    expect(statusPageUrl(undefined)).toBeNull()
    expect(statusPageUrl('')).toBeNull()
    expect(statusPageUrl('javascript:alert(1)')).toBeNull()
  })
})
