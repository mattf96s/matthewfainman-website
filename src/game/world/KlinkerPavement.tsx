import { useMemo } from 'react'
import { Instance, Instances } from '@react-three/drei'

import {
  BLOCK_LENGTH,
  FAR_SIDEWALK_WIDTH,
  NEAR_SIDEWALK_WIDTH,
  X_FAR_SIDEWALK,
  X_NEAR_SIDEWALK,
} from './constants'

const BRICK_L = 0.42
const BRICK_W = 0.11
const BRICK_H = 0.04
/** Brick centre-to-brick centre step. Keeps bricks just clear of each
 * other at ±45°, leaving thin gaps for the warmer pavement underneath
 * to read as mortar. */
const STEP = 0.55
/** Lift bricks a hair above the pavement strip to avoid Z-fighting
 * with the underlying coloured surface (top of strip is at y = 0). */
const BRICK_LIFT = 0.005
/** Half the width of a brick's rotated bounding box (max corner offset
 * from centre at ±45°). Used to clip bricks whose corners would otherwise
 * overhang the strip onto the road / canal. */
const BRICK_HALF_EXTENT =
  ((BRICK_L + BRICK_W) / 2) * Math.SQRT1_2 + 0.02

const BRICK_COLORS = ['#8c4f30', '#9c5a36', '#a86436', '#7a4128'] as const

interface BrickInstance {
  x: number
  z: number
  rot: number
  colorIndex: number
}

/** Bricks covering one canal-side sidewalk strip, in a 45° checkerboard
 * of two orientations: the cadence of herringbone klinkers. */
function stripBricks(x: number, width: number, length = BLOCK_LENGTH): BrickInstance[] {
  const out: BrickInstance[] = []
  const cols = Math.ceil(width / STEP) + 2
  const rows = Math.ceil(length / STEP) + 2
  const baseX = x - ((cols - 1) * STEP) / 2
  const baseZ = -((rows - 1) * STEP) / 2
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const px = baseX + i * STEP
      const pz = baseZ + j * STEP
      if (Math.abs(px - x) > width / 2 - BRICK_HALF_EXTENT) continue
      if (Math.abs(pz) > length / 2 - BRICK_HALF_EXTENT) continue
      const rot = ((i + j) & 1) === 0 ? Math.PI / 4 : -Math.PI / 4
      const colorIndex = (i * 7 + j * 13 + ((i * j) & 3)) % BRICK_COLORS.length
      out.push({ x: px, z: pz, rot, colorIndex })
    }
  }
  return out
}

/**
 * Herringbone klinker overlay across both canal-side sidewalks. The
 * underlying coloured strip stays in place and reads as mortar
 * between the bricks. Every brick on both strips is one instanced draw,
 * with the brick tone carried per instance.
 */
export function KlinkerPavement() {
  const bricks = useMemo(
    () => [
      ...stripBricks(X_FAR_SIDEWALK, FAR_SIDEWALK_WIDTH),
      ...stripBricks(X_NEAR_SIDEWALK, NEAR_SIDEWALK_WIDTH),
    ],
    [],
  )

  // frames={1}: the bricks never move, so compute their matrices once
  // instead of re-uploading every instance each frame (drei's default)
  return (
    <Instances frames={1} limit={bricks.length} receiveShadow>
      <boxGeometry args={[BRICK_L, BRICK_H, BRICK_W]} />
      <meshStandardMaterial roughness={0.9} />
      {bricks.map((b, k) => (
        <Instance
          key={k}
          position={[b.x, BRICK_LIFT + BRICK_H / 2, b.z]}
          rotation={[0, b.rot, 0]}
          color={BRICK_COLORS[b.colorIndex]}
        />
      ))}
    </Instances>
  )
}
