import { describe, expect, it } from 'vitest'

import { rayAabbEnterT, rayCapsuleT, raySphereT } from './raycast'

const ORIGIN = { x: 0, y: 1, z: 0 }
const FORWARD = { x: 0, y: 0, z: -1 } // straight down -Z

describe('raySphereT', () => {
  it('hits a sphere dead ahead at the near surface', () => {
    const t = raySphereT(ORIGIN, FORWARD, { x: 0, y: 1, z: -10 }, 0.5)
    expect(t).toBeCloseTo(9.5, 5)
  })

  it('misses a sphere offset beyond its radius', () => {
    const t = raySphereT(ORIGIN, FORWARD, { x: 1, y: 1, z: -10 }, 0.5)
    expect(t).toBeNull()
  })

  it('ignores spheres behind the ray origin', () => {
    const t = raySphereT(ORIGIN, FORWARD, { x: 0, y: 1, z: 10 }, 0.5)
    expect(t).toBeNull()
  })

  it('returns the exit t when the origin is inside the sphere', () => {
    const t = raySphereT(ORIGIN, FORWARD, { x: 0, y: 1, z: -0.2 }, 1)
    expect(t).not.toBeNull()
    expect(t!).toBeGreaterThan(0)
  })
})

describe('rayCapsuleT', () => {
  // capsule matching the player avatar: centre y=1, halfSeg=0.5, r=0.55
  const HALF = 0.5
  const R = 0.55

  it('hits the cylinder wall of a capsule dead ahead', () => {
    const t = rayCapsuleT(ORIGIN, FORWARD, 0, 1, -10, HALF, R)
    expect(t).toBeCloseTo(10 - R, 5)
  })

  it('misses when offset beyond the radius', () => {
    const t = rayCapsuleT(ORIGIN, FORWARD, 2, 1, -10, HALF, R)
    expect(t).toBeNull()
  })

  it('hits within the radius even when not dead-centre', () => {
    const t = rayCapsuleT(ORIGIN, FORWARD, 0.4, 1, -10, HALF, R)
    expect(t).not.toBeNull()
  })

  it('rejects cylinder-wall entries above the segment, then catches the cap', () => {
    // slope chosen so the ray crosses the cylinder wall above the
    // segment (y≈1.9 > 1.5) but still clips the top cap sphere
    const dir = norm({ x: 0, y: 0.095, z: -1 })
    const t = rayCapsuleT(ORIGIN, dir, 0, 1, -10, HALF, R)
    expect(t).not.toBeNull()
  })

  it('misses entirely above the head', () => {
    const dir = norm({ x: 0, y: 0.5, z: -1 })
    const t = rayCapsuleT(ORIGIN, dir, 0, 1, -10, HALF, R)
    expect(t).toBeNull()
  })

  it('handles near-vertical rays via the cap spheres', () => {
    const down = { x: 0, y: -1, z: 0 }
    const t = rayCapsuleT({ x: 0, y: 10, z: 0 }, down, 0, 1, 0, HALF, R)
    expect(t).not.toBeNull()
    // first contact is the top cap: y = 1 + 0.5 + 0.55 = 2.05 → t = 7.95
    expect(t!).toBeCloseTo(10 - (1 + HALF + R), 5)
  })

  it('ignores capsules behind the ray', () => {
    const t = rayCapsuleT(ORIGIN, FORWARD, 0, 1, 10, HALF, R)
    expect(t).toBeNull()
  })
})

function norm(v: { x: number; y: number; z: number }) {
  const l = Math.hypot(v.x, v.y, v.z)
  return { x: v.x / l, y: v.y / l, z: v.z / l }
}

describe('rayAabbEnterT', () => {
  // a tram-sized box 10m ahead, spanning x -1.2..1.2, y 0..3, z -17..-3
  const TRAM = { minX: -1.2, minY: 0, minZ: -17, maxX: 1.2, maxY: 3, maxZ: -3 }

  it('enters a box dead ahead at its near face', () => {
    expect(rayAabbEnterT(ORIGIN, FORWARD, TRAM)).toBeCloseTo(3, 5)
  })

  it('misses a box off to the side', () => {
    const box = { ...TRAM, minX: 2, maxX: 4 }
    expect(rayAabbEnterT(ORIGIN, FORWARD, box)).toBeNull()
  })

  it('passes over a box lower than the ray', () => {
    const box = { ...TRAM, maxY: 0.9 }
    expect(rayAabbEnterT(ORIGIN, FORWARD, box)).toBeNull()
  })

  it('ignores a box entirely behind the origin', () => {
    const box = { ...TRAM, minZ: 3, maxZ: 17 }
    expect(rayAabbEnterT(ORIGIN, FORWARD, box)).toBeNull()
  })

  it('reports a negative entry when the origin starts inside', () => {
    const t = rayAabbEnterT({ x: 0, y: 1, z: -5 }, FORWARD, TRAM)
    expect(t).not.toBeNull()
    expect(t!).toBeLessThan(0)
  })

  it('handles an oblique ray through a corner', () => {
    const d = Math.SQRT1_2
    const t = rayAabbEnterT({ x: -5, y: 1, z: 0 }, { x: d, y: 0, z: -d }, TRAM)
    // enters the x = -1.2 face at z = -3.8 (inside -17..-3)
    expect(t).toBeCloseTo(3.8 / d, 5)
  })
})
