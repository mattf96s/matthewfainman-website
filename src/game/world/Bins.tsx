import { useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'

import { X_HOUSE_SIDEWALK, X_NEAR_SIDEWALK } from './constants'
import { mergeParts, type Part } from './mergeParts'

/** [x, z] of each bin. Also the statiegeld collector's route. */
export const BIN_POSITIONS: ReadonlyArray<readonly [number, number]> = [
  [X_NEAR_SIDEWALK, -18],
  [X_HOUSE_SIDEWALK, -8],
  [X_NEAR_SIDEWALK, 12],
  [X_HOUSE_SIDEWALK, 22],
] as const

const BIN_W = 0.55
const BIN_H = 1.05
const BIN_D = 0.55
const POST_H = 0.2

/**
 * Green-grey street rubbish bins on short posts. All bins are baked into
 * one merged mesh (one draw call); each keeps its own box collider.
 */
export function Bins() {
  const geometry = useMemo(() => {
    const parts: Part[] = []
    for (const [x, z] of BIN_POSITIONS) {
      parts.push(
        // post
        {
          geometry: new THREE.CylinderGeometry(0.04, 0.04, 0.4, 8),
          position: [x, POST_H, z],
          color: '#1c1c1c',
        },
        // bin body
        {
          geometry: new THREE.BoxGeometry(BIN_W, BIN_H, BIN_D),
          position: [x, POST_H + BIN_H / 2, z],
          color: '#2e3f33',
        },
        // opening: dark slot near the top
        {
          geometry: new THREE.PlaneGeometry(BIN_W * 0.7, 0.18),
          position: [x, POST_H + BIN_H - 0.15, z + BIN_D / 2 + 0.001],
          color: '#0a0a0a',
        },
        // hint of a bag inside
        {
          geometry: new THREE.PlaneGeometry(BIN_W * 0.55, 0.12),
          position: [x, POST_H + BIN_H - 0.4, z + BIN_D / 2 + 0.002],
          color: '#1a1a1a',
        },
      )
    }
    return mergeParts(parts)
  }, [])

  return (
    <>
      <mesh geometry={geometry}>
        <meshStandardMaterial vertexColors roughness={0.85} />
      </mesh>
      <RigidBody type="fixed" colliders={false}>
        {BIN_POSITIONS.map(([x, z]) => (
          <CuboidCollider
            key={`${x},${z}`}
            args={[BIN_W / 2, BIN_H / 2, BIN_D / 2]}
            position={[x, BIN_H / 2 + POST_H, z]}
          />
        ))}
      </RigidBody>
    </>
  )
}
