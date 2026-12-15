import { describe, expect, it } from 'vitest'
import { adFreeCookie, parseSponsor, parseSupport } from './adFree'
import { isEligible } from '../components/useHideAds'

const now = new Date('2026-12-15T12:00:00Z')

describe('soutien et masquage des publicités', () => {
  it('lit le soutien de /me, et ignore un ancien serveur', () => {
    expect(parseSupport(undefined)).toBeNull()
    expect(parseSupport({ code: 'MZ-ABC123', ads_free_until: '2027-01-10T00:00:00Z', hide_ads: true }))
      .toEqual({ code: 'MZ-ABC123', adsFreeUntil: '2027-01-10T00:00:00Z', hideAds: true })
    // Sans date de fin, le masquage ne peut pas être actif.
    expect(parseSupport({ code: null, ads_free_until: null, hide_ads: true })?.hideAds).toBe(false)
  })

  it('le droit dure jusqu’à la date de fin, pas au-delà', () => {
    expect(isEligible({ code: null, adsFreeUntil: '2026-12-20T00:00:00Z', hideAds: false }, now)).toBe(true)
    expect(isEligible({ code: null, adsFreeUntil: '2026-12-10T00:00:00Z', hideAds: true }, now)).toBe(false)
    expect(isEligible(null, now)).toBe(false)
  })

  it('pose le cookie de meriz.fr jusqu’à la fin du droit, et l’efface sinon', () => {
    const set = adFreeCookie('app.meriz.fr', '2026-12-20T00:00:00Z', now)
    expect(set).toContain('meriz_sans_pub=')
    expect(set).toContain('Domain=.meriz.fr')
    expect(set).toContain('Expires=Sun, 20 Dec 2026')
    expect(adFreeCookie('app.meriz.fr', '2026-12-10T00:00:00Z', now)).toContain('Max-Age=0')
    expect(adFreeCookie('app.meriz.fr', null, now)).toContain('Max-Age=0')
    // En local ou dans le logiciel de bureau : aucun cookie.
    expect(adFreeCookie('localhost', '2026-12-20T00:00:00Z', now)).toBeNull()
    expect(adFreeCookie('evil-meriz.fr', '2026-12-20T00:00:00Z', now)).toBeNull()
  })

  it('refuse une annonce mal formée ou au lien douteux', () => {
    const sponsor = { id: 1, title: 'Hébergeur', text: 'Votre base en ligne', image_url: null, click_url: 'https://api.meriz.fr/api/sponsor/1/go' }
    expect(parseSponsor(sponsor)).toEqual({ id: 1, title: 'Hébergeur', text: 'Votre base en ligne', imageUrl: null, clickUrl: 'https://api.meriz.fr/api/sponsor/1/go' })
    expect(parseSponsor({ ...sponsor, click_url: 'javascript:alert(1)' })).toBeNull()
    expect(parseSponsor({ ...sponsor, image_url: 'data:image/png;base64,AAAA' })?.imageUrl).toBeNull()
    expect(parseSponsor({ ...sponsor, id: '1' })).toBeNull()
  })
})
