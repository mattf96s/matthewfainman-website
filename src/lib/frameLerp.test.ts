import { describe, expect, it } from 'vitest'

import { frameLerp } from './frameLerp'

describe('frameLerp', () => {
  it('equals the tuned constant at exactly 60 fps', () => {
    expect(frameLerp(0.12, 1 / 60)).toBeCloseTo(0.12, 10)
  })

  it('covers the same distance per second regardless of frame rate', () => {
    // remaining gap after one second of smoothing toward a fixed target
    const gapAfter = (fps: number) => {
      let gap = 1
      for (let i = 0; i < fps; i++) gap *= 1 - frameLerp(0.25, 1 / fps)
      return gap
    }
    expect(gapAfter(120)).toBeCloseTo(gapAfter(60), 10)
    expect(gapAfter(30)).toBeCloseTo(gapAfter(60), 10)
    expect(gapAfter(144)).toBeCloseTo(gapAfter(60), 10)
  })

  it('is smaller per frame at higher refresh rates', () => {
    expect(frameLerp(0.12, 1 / 120)).toBeLessThan(0.12)
    expect(frameLerp(0.12, 1 / 30)).toBeGreaterThan(0.12)
  })

  it('stays within [0, 1] for long frames', () => {
    expect(frameLerp(0.25, 0.5)).toBeLessThanOrEqual(1)
    expect(frameLerp(0.25, 0)).toBe(0)
  })
})
