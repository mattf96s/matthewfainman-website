import { useRef } from 'react'

import { vehicleBoxes } from '../hazards/vehicleBoxes'

/** A downed pedestrian lies face-down on the road. */
export const KNOCKDOWN_ROTATION_X = -Math.PI / 2
export const KNOCKDOWN_Y = 0.25
/** How long a flattened pedestrian lies there before dusting themselves off. */
const DOWN_MS = 4000

/**
 * Pedestrian-vs-traffic knockdown for ambient NPCs: a manual footprint
 * check against every moving vehicle, the same way hazards check the
 * player. Rapier sensors aren't an option because vehicles carry no
 * colliders, so they would never fire.
 *
 * Call the returned function once per frame with the NPC's position. It
 * returns true while the NPC should be lying flat. They get up after
 * DOWN_MS and can be flattened again by the next car.
 */
export function useKnockdown(halfSize: number) {
  const downUntil = useRef(0)
  return (x: number, z: number, now: number): boolean => {
    if (now < downUntil.current) return true
    for (const v of vehicleBoxes) {
      if (!v.active || !v.moving) continue
      if (
        Math.abs(x - v.x) < v.halfX + halfSize &&
        Math.abs(z - v.z) < v.halfZ + halfSize
      ) {
        downUntil.current = now + DOWN_MS
        return true
      }
    }
    return false
  }
}
