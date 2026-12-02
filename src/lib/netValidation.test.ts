import { describe, expect, it } from 'vitest'

import { clampPeerDamage, isFiniteNumber } from './netValidation'

describe('isFiniteNumber', () => {
  it('accepts ordinary numbers, including 0 and negatives', () => {
    expect(isFiniteNumber(0)).toBe(true)
    expect(isFiniteNumber(-12.5)).toBe(true)
  })

  it('rejects NaN and infinities', () => {
    expect(isFiniteNumber(Number.NaN)).toBe(false)
    expect(isFiniteNumber(Number.POSITIVE_INFINITY)).toBe(false)
    expect(isFiniteNumber(Number.NEGATIVE_INFINITY)).toBe(false)
  })

  it('rejects non-numbers, including numeric strings', () => {
    expect(isFiniteNumber('5')).toBe(false)
    expect(isFiniteNumber(null)).toBe(false)
    expect(isFiniteNumber(undefined)).toBe(false)
    expect(isFiniteNumber({ valueOf: () => 5 })).toBe(false)
  })
})

describe('clampPeerDamage', () => {
  it('passes legitimate damage through unchanged', () => {
    expect(clampPeerDamage(15, 25)).toBe(15)
    expect(clampPeerDamage(25, 25)).toBe(25)
  })

  it('caps damage at the max for the attack kind', () => {
    expect(clampPeerDamage(1e9, 15)).toBe(15)
  })

  it('treats negative damage (a remote heal) as zero', () => {
    expect(clampPeerDamage(-100, 15)).toBe(0)
  })

  it('treats NaN, infinities and non-numbers as zero', () => {
    // NaN health would never reach 0, so the player could never respawn
    expect(clampPeerDamage(Number.NaN, 15)).toBe(0)
    expect(clampPeerDamage(Number.POSITIVE_INFINITY, 15)).toBe(0)
    expect(clampPeerDamage('15', 15)).toBe(0)
    expect(clampPeerDamage(undefined, 15)).toBe(0)
  })
})
