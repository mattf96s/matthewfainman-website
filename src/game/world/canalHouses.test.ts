import { describe, expect, it } from 'vitest'

import { planRow } from './canalHouses'
import { HOUSE_COUNT, HOUSE_GAP, HOUSE_ROW_START_Z, HOUSE_WIDTH, SHOP_HEIGHT } from './constants'

const STRIDE = HOUSE_WIDTH + HOUSE_GAP
const slotOf = (z: number) => Math.round((z - HOUSE_ROW_START_Z) / STRIDE)

describe('planRow', () => {
  const shops = new Set([1, 4])
  const red = new Set([2])

  it('is deterministic for a seed', () => {
    expect(planRow(3, red, shops)).toEqual(planRow(3, red, shops))
    expect(planRow(3, red, shops)).not.toEqual(planRow(4, red, shops))
  })

  it('fills every slot edge to edge, with no gaps or overlaps', () => {
    const houses = [...planRow(0, red, shops)].sort((a, b) => a.z - b.z)
    const first = houses[0]!
    const last = houses[houses.length - 1]!
    expect(first.z - first.width / 2).toBeCloseTo(HOUSE_ROW_START_Z - STRIDE / 2, 1)
    expect(last.z + last.width / 2).toBeCloseTo(HOUSE_ROW_START_Z + (HOUSE_COUNT - 0.5) * STRIDE, 1)
    for (let i = 1; i < houses.length; i++) {
      const gap = houses[i]!.z - houses[i]!.width / 2 - (houses[i - 1]!.z + houses[i - 1]!.width / 2)
      expect(Math.abs(gap)).toBeLessThan(0.02)
    }
  })

  it('puts a whole house over each shop and keeps cabins plumb', () => {
    const houses = planRow(0, red, shops)
    for (const slot of shops) {
      const over = houses.filter((h) => slotOf(h.z) === slot)
      expect(over).toHaveLength(1)
      expect(over[0]!.shopBelow).toBe(true)
      expect(over[0]!.ground).toBe(SHOP_HEIGHT)
      expect(over[0]!.lean).toBe(0)
    }
    const cabins = houses.filter((h) => h.redLight)
    expect(cabins.map((h) => slotOf(h.z))).toEqual([2])
    expect(cabins[0]!.lean).toBe(0)
  })

  it('never gives neighbours the same gable', () => {
    for (const seed of [0, 1, 2, 3, 7]) {
      const houses = planRow(seed, undefined, undefined)
      for (let i = 1; i < houses.length; i++) {
        expect(houses[i]!.gable).not.toBe(houses[i - 1]!.gable)
      }
    }
  })
})
