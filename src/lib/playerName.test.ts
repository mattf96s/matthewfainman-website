import { describe, expect, it } from 'vitest'

import { NAME_MAX_LENGTH, sanitizePeerName, sanitizePlayerName } from './playerName'

describe('sanitizePlayerName', () => {
  it('collapses internal whitespace runs to single spaces', () => {
    expect(sanitizePlayerName('jan   de\t\nvries')).toBe('jan de vries')
  })

  it('trims leading and trailing whitespace', () => {
    expect(sanitizePlayerName('  matt  ')).toBe('matt')
  })

  it('clamps to the max length', () => {
    const long = 'a'.repeat(NAME_MAX_LENGTH + 10)
    expect(sanitizePlayerName(long)).toHaveLength(NAME_MAX_LENGTH)
  })

  it('returns empty string for whitespace-only input', () => {
    expect(sanitizePlayerName(' \t\n ')).toBe('')
  })

  it('collapses whitespace before clamping, so spaces do not eat the budget', () => {
    // 4 leading spaces + 16 letters: trim drops the spaces, all 16 survive
    expect(sanitizePlayerName('    ' + 'a'.repeat(16))).toHaveLength(16)
  })

  it('returns a string for any input, emoji included', () => {
    expect(typeof sanitizePlayerName('🎮'.repeat(20))).toBe('string')
  })
})

describe('sanitizePlayerName — invisible characters', () => {
  it('strips control characters', () => {
    expect(sanitizePlayerName('ma\u0000tt\u007f')).toBe('matt')
  })

  it('strips bidi overrides so names cannot flip surrounding text', () => {
    expect(sanitizePlayerName('\u202Ematt\u202C')).toBe('matt')
    expect(sanitizePlayerName('\u2067matt\u2069')).toBe('matt')
  })
})

describe('sanitizePeerName', () => {
  it('returns the sanitized name for a valid string', () => {
    expect(sanitizePeerName('  jan  de vries ')).toBe('jan de vries')
  })

  it('returns null for non-strings', () => {
    expect(sanitizePeerName(42)).toBeNull()
    expect(sanitizePeerName(null)).toBeNull()
    expect(sanitizePeerName({ toString: () => 'x' })).toBeNull()
  })

  it('returns null when nothing visible is left', () => {
    expect(sanitizePeerName('')).toBeNull()
    expect(sanitizePeerName(' \u202E\u0000 ')).toBeNull()
  })

  it('clamps megabyte-sized names to the nametag length', () => {
    expect(sanitizePeerName('a'.repeat(1_000_000))).toHaveLength(NAME_MAX_LENGTH)
  })
})
