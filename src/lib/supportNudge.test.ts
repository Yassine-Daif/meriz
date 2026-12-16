import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from './documentStore'
import {
  SUPPORT_NUDGE_INTERVAL_MS,
  SUPPORT_NUDGE_KEY,
  dismissSupportNudge,
  recordSupportNudgeShown,
  shouldShowSupportNudge,
  supportUrl,
} from './supportNudge'

const NOW = Date.UTC(2026, 11, 12)

describe('invitation à soutenir Meriz', () => {
  it('s’affiche la première fois', () => {
    expect(shouldShowSupportNudge(createMemoryStorage(), NOW)).toBe(true)
  })

  it('ne revient pas avant 30 jours', () => {
    const storage = createMemoryStorage()
    recordSupportNudgeShown(storage, NOW)
    expect(shouldShowSupportNudge(storage, NOW + 1000)).toBe(false)
    expect(shouldShowSupportNudge(storage, NOW + SUPPORT_NUDGE_INTERVAL_MS - 1)).toBe(false)
    expect(shouldShowSupportNudge(storage, NOW + SUPPORT_NUDGE_INTERVAL_MS)).toBe(true)
  })

  it('ne revient plus une fois masquée', () => {
    const storage = createMemoryStorage()
    recordSupportNudgeShown(storage, NOW)
    dismissSupportNudge(storage)
    expect(shouldShowSupportNudge(storage, NOW + 10 * SUPPORT_NUDGE_INTERVAL_MS)).toBe(false)
  })

  it('repart de zéro si la valeur gardée est illisible', () => {
    const storage = createMemoryStorage()
    storage.setItem(SUPPORT_NUDGE_KEY, '{pas du json')
    expect(shouldShowSupportNudge(storage, NOW)).toBe(true)
  })

  it('mène à la page Soutenir dans la langue de l’interface', () => {
    expect(supportUrl('fr')).toBe('https://meriz.fr/soutenir.html')
    expect(supportUrl('en')).toBe('https://meriz.fr/en/support.html')
  })
})
