import { useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'

import { X_HOUSE_SIDEWALK, X_NEAR_SIDEWALK } from './constants'
import { mergeParts, type Part } from './mergeParts'

interface ParkedBikeSpec {
  position: [number, number]
  rotationY: number
  /** Tipped over on its side, abandoned. */
  fallen?: boolean
  frameColor?: string
}

const BIKES: readonly ParkedBikeSpec[] = [
  { position: [X_HOUSE_SIDEWALK + 0.8, -25], rotationY: 0.2 },
  { position: [X_HOUSE_SIDEWALK + 0.5, -24], rotationY: -0.1 },
  { position: [X_HOUSE_SIDEWALK - 0.3, -23.2], rotationY: 0.5, fallen: true },

  { position: [X_NEAR_SIDEWALK - 0.6, -10], rotationY: Math.PI / 2 + 0.2 },
  { position: [X_NEAR_SIDEWALK + 0.7, -9], rotationY: -Math.PI / 2 - 0.05, fallen: true, frameColor: '#3b3a32' },

  { position: [X_HOUSE_SIDEWALK - 0.6, 4], rotationY: Math.PI / 2 + 0.3, frameColor: '#33252b' },
  { position: [X_HOUSE_SIDEWALK + 0.5, 5], rotationY: Math.PI / 2 - 0.1 },
  { position: [X_HOUSE_SIDEWALK + 0.2, 6.1], rotationY: 0.6, fallen: true },

  { position: [X_NEAR_SIDEWALK + 0.4, 18], rotationY: 0.4, frameColor: '#1c2a3c' },
  { position: [X_NEAR_SIDEWALK - 0.5, 19], rotationY: -0.3 },

  { position: [X_HOUSE_SIDEWALK + 0.3, 24], rotationY: Math.PI / 2 + 0.1 },
  { position: [X_HOUSE_SIDEWALK - 0.4, 25.2], rotationY: Math.PI / 2 - 0.3, fallen: true },
]

const LENGTH = 1.6
const WHEEL_R = 0.3
const FRAME_W = 0.1
const DEFAULT_FRAME = '#1a1a1a'
const DARK = '#222222'

/** Where a bike's body sits: tipped onto its side when fallen. */
function bikePose(b: ParkedBikeSpec) {
  const [x, z] = b.position
  return {
    position: [x, b.fallen ? WHEEL_R : 0, z] as [number, number, number],
    rotation: [0, b.rotationY, b.fallen ? Math.PI / 2 : 0] as [number, number, number],
  }
}

/** One bike's frame, wheels, handlebars and saddle, posed in the world. */
function bikeParts(b: ParkedBikeSpec): Part[] {
  const pose = bikePose(b)
  const parent = new THREE.Matrix4().compose(
    new THREE.Vector3(...pose.position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...pose.rotation)),
    new THREE.Vector3(1, 1, 1),
  )
  const frame = b.frameColor ?? DEFAULT_FRAME
  return [
    {
      geometry: new THREE.BoxGeometry(FRAME_W, 0.5, LENGTH * 0.7),
      position: [0, 0.55, 0],
      color: frame,
      parent,
    },
    ...[-LENGTH / 2 + 0.25, LENGTH / 2 - 0.25].map(
      (zOffset): Part => ({
        geometry: new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.05, 16),
        position: [0, WHEEL_R, zOffset],
        rotation: [0, 0, Math.PI / 2],
        color: DARK,
        parent,
      }),
    ),
    {
      geometry: new THREE.BoxGeometry(0.6, 0.05, 0.05),
      position: [0, 0.95, LENGTH / 2 - 0.25],
      color: DARK,
      parent,
    },
    {
      geometry: new THREE.BoxGeometry(0.18, 0.06, 0.3),
      position: [0, 0.95, -LENGTH / 2 + 0.35],
      color: frame,
      parent,
    },
  ]
}

/**
 * Parked and abandoned bikes along the sidewalks. Every bike is baked
 * into one merged mesh (one draw call instead of five per bike); each
 * keeps its own collider so the player walks around them.
 */
export function ParkedBikes() {
  const geometry = useMemo(() => mergeParts(BIKES.flatMap(bikeParts)), [])

  return (
    <>
      <mesh geometry={geometry}>
        <meshStandardMaterial vertexColors roughness={0.8} />
      </mesh>
      {BIKES.map((b, i) => {
        const pose = bikePose(b)
        return (
          <RigidBody
            key={i}
            type="fixed"
            colliders={false}
            position={pose.position}
            rotation={pose.rotation}
          >
            <CuboidCollider args={[0.4, 0.55, LENGTH / 2]} position={[0, 0.55, 0]} />
          </RigidBody>
        )
      })}
    </>
  )
}
