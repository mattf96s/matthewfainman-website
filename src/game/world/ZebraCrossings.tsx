import { useMemo } from 'react'
import * as THREE from 'three'

import { ROAD_WIDTH, X_ROAD } from './constants'
import { mergeParts, type Part } from './mergeParts'

interface ZebraCrossingsProps {
  /** Z of each crossing's centre. */
  zs: readonly number[]
}

const STRIPE_COUNT = 5
const STRIPE_WIDTH = 0.45 // along Z
const GAP_WIDTH = 0.45
const Y_LIFT = 0.012 // float a hair above the road to avoid z-fighting
const COLOR_PAINT = '#f1ece0'

/**
 * Zebra crossings: five white stripes across the road (X) per crossing,
 * spaced along the road (Z). Every stripe of every crossing is one merged
 * mesh, so a street full of crossings is a single draw call.
 */
export function ZebraCrossings({ zs }: ZebraCrossingsProps) {
  const geometry = useMemo(() => {
    const span = STRIPE_COUNT * STRIPE_WIDTH + (STRIPE_COUNT - 1) * GAP_WIDTH
    const parts: Part[] = []
    for (const z of zs) {
      const startZ = z - span / 2 + STRIPE_WIDTH / 2
      for (let i = 0; i < STRIPE_COUNT; i++) {
        parts.push({
          geometry: new THREE.PlaneGeometry(ROAD_WIDTH, STRIPE_WIDTH),
          position: [X_ROAD, Y_LIFT, startZ + i * (STRIPE_WIDTH + GAP_WIDTH)],
          rotation: [-Math.PI / 2, 0, 0],
          color: COLOR_PAINT,
        })
      }
    }
    return mergeParts(parts)
  }, [zs])

  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.9} />
    </mesh>
  )
}
