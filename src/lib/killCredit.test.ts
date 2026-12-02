import { describe, expect, it } from 'vitest'

import { creditsKill } from './killCredit'

describe('creditsKill', () => {
  const base = { senderId: 'victim', myId: 'me', msSinceLocalFire: 10_000 }

  it('credits the named killer', () => {
    expect(creditsKill({ ...base, killerId: 'me' })).toBe(true)
  })

  it('does not credit a bystander who also fired recently', () => {
    expect(creditsKill({ ...base, killerId: 'someone-else', msSinceLocalFire: 50 })).toBe(false)
  })

  it('never credits the victim, who also receives the Mode.ALL echo', () => {
    expect(
      creditsKill({ killerId: 'killer', senderId: 'me', myId: 'me', msSinceLocalFire: 50 }),
    ).toBe(false)
  })

  it('does not match an empty killer id before we have joined', () => {
    expect(creditsKill({ ...base, killerId: '', myId: '' })).toBe(false)
  })

  describe('legacy payloads without killerId', () => {
    it('credits us if we fired within the window', () => {
      expect(creditsKill({ ...base, killerId: undefined, msSinceLocalFire: 400 })).toBe(true)
    })

    it('does not credit us if we fired too long ago', () => {
      expect(creditsKill({ ...base, killerId: undefined, msSinceLocalFire: 1500 })).toBe(false)
    })

    it('never credits the victim even if they fired recently', () => {
      expect(
        creditsKill({ killerId: undefined, senderId: 'me', myId: 'me', msSinceLocalFire: 50 }),
      ).toBe(false)
    })
  })
})
