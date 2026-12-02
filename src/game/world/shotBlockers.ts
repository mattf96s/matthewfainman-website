import type { Aabb } from '../../lib/raycast'
import {
  CANAL_DEPTH,
  CANAL_LENGTH,
  CANAL_WIDTH,
  CLOCK_TOWER_BASE_HEIGHT,
  CLOCK_TOWER_BASE_WIDTH,
  CLOCK_TOWER_POSITION,
  FAR_SIDEWALK_WIDTH,
  HOUSE_ROW_START_Z,
  HOUSE_WIDTH,
  SHOP_DEPTH,
  SHOP_HEIGHT,
  X_CANAL,
  X_FAR_SIDEWALK,
  X_HOUSE_FRONT,
} from './constants'

/** Far enough past every edge of the map that nothing slips round it. */
const MAP_HALF = 80
/** Thickness of the "solid ground" slabs; any depth works. */
const GROUND_DEPTH = 5

const canalWest = X_CANAL - CANAL_WIDTH / 2
const canalEast = X_CANAL + CANAL_WIDTH / 2
/** Each house row runs from the outer edge of its first house to the
 * outer edge of its last. */
const rowHalfZ = -HOUSE_ROW_START_Z + HOUSE_WIDTH / 2
const westFacadeX = X_FAR_SIDEWALK - FAR_SIDEWALK_WIDTH / 2
const [towerX, , towerZ] = CLOCK_TOWER_POSITION
const towerHalf = CLOCK_TOWER_BASE_WIDTH / 2

/**
 * Static scenery that stops bullets: the ground and canal water, both
 * house rows and the clock tower. Coarse boxes are fine here. They only
 * decide where a shot ends; walking still uses the real colliders.
 *
 * Each house row is boxed at shop height (the lowest building in it),
 * so a shot never stops on air above a low shopfront.
 */
export const STATIC_SHOT_BLOCKERS: readonly Aabb[] = [
  // ground either side of the canal
  { minX: -MAP_HALF, maxX: canalWest, minY: -GROUND_DEPTH, maxY: 0, minZ: -MAP_HALF, maxZ: MAP_HALF },
  { minX: canalEast, maxX: MAP_HALF, minY: -GROUND_DEPTH, maxY: 0, minZ: -MAP_HALF, maxZ: MAP_HALF },
  // canal water surface
  {
    minX: canalWest,
    maxX: canalEast,
    minY: -GROUND_DEPTH,
    maxY: -CANAL_DEPTH,
    minZ: -CANAL_LENGTH / 2,
    maxZ: CANAL_LENGTH / 2,
  },
  // east and west house rows
  { minX: X_HOUSE_FRONT, maxX: X_HOUSE_FRONT + SHOP_DEPTH, minY: 0, maxY: SHOP_HEIGHT, minZ: -rowHalfZ, maxZ: rowHalfZ },
  { minX: westFacadeX - SHOP_DEPTH, maxX: westFacadeX, minY: 0, maxY: SHOP_HEIGHT, minZ: -rowHalfZ, maxZ: rowHalfZ },
  // clock tower base
  {
    minX: towerX - towerHalf,
    maxX: towerX + towerHalf,
    minY: 0,
    maxY: CLOCK_TOWER_BASE_HEIGHT,
    minZ: towerZ - towerHalf,
    maxZ: towerZ + towerHalf,
  },
]
