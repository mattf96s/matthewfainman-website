import { useMemo } from 'react'
import * as THREE from 'three'
import { CuboidCollider, RigidBody } from '@react-three/rapier'

import {
  CANAL_DEPTH,
  CANAL_WIDTH,
  FAR_SIDEWALK_WIDTH,
  NEAR_SIDEWALK_WIDTH,
  SURFACE_THICKNESS,
  X_CANAL,
} from './constants'
import { mergeParts, type Part } from './mergeParts'

interface BridgeProps {
  z: number
  width?: number
}

const COLOR_STONE = '#a99584'
const COLOR_DECK = '#9a8674'
const COLOR_CAP = '#bba593'
const COLOR_RAIL = '#2c3a32'
const COLOR_POST = '#1f2724'

const SLAB_LIFT = 0.01

/** Stone substructure profile dimensions. The arch is a shallow
 * segmental form — flat enough to read as Amsterdam and to keep the
 * peak just under the deck slab. */
const ARCH_HALF_X = CANAL_WIDTH / 2 - 0.45
const ABUTMENT_TOP_Y = -0.85
const ARCH_PEAK_Y = -SURFACE_THICKNESS - 0.05
const WALL_TOP_Y = -SURFACE_THICKNESS - 0.02
const WALL_BOTTOM_Y = -CANAL_DEPTH - 0.05
const SLAB_EXTENT =
  CANAL_WIDTH + FAR_SIDEWALK_WIDTH / 2 + NEAR_SIDEWALK_WIDTH / 2
const SLAB_HALF_X = SLAB_EXTENT / 2

/** Side-profile of the under-deck stone wall, with an arched opening
 * for the canal. Built once and shared across all bridges. */
function buildWallShape(): THREE.Shape {
  const s = new THREE.Shape()
  s.moveTo(-SLAB_HALF_X, WALL_TOP_Y)
  s.lineTo(SLAB_HALF_X, WALL_TOP_Y)
  s.lineTo(SLAB_HALF_X, WALL_BOTTOM_Y)
  s.lineTo(ARCH_HALF_X, WALL_BOTTOM_Y)
  s.lineTo(ARCH_HALF_X, ABUTMENT_TOP_Y)
  // Quadratic curve over the canal — control point above the deck so
  // the curve peaks at ARCH_PEAK_Y (mid-point of a quadratic Bezier
  // sits at (P0 + 2*P1 + P2) / 4, so control y = 2*peak - spring).
  const controlY = 2 * ARCH_PEAK_Y - ABUTMENT_TOP_Y
  s.quadraticCurveTo(0, controlY, -ARCH_HALF_X, ABUTMENT_TOP_Y)
  s.lineTo(-ARCH_HALF_X, WALL_BOTTOM_Y)
  s.lineTo(-SLAB_HALF_X, WALL_BOTTOM_Y)
  s.lineTo(-SLAB_HALF_X, WALL_TOP_Y)
  return s
}

const cachedWallShape = buildWallShape()

/** Railing height above the deck, and the extra metres it overhangs the
 * canal at each end. */
const RAIL_HEIGHT = 1.0
const RAIL_LENGTH = CANAL_WIDTH + 0.4
const BALUSTER_SPACING = 0.3

interface BridgeIron {
  /** Handrails, end posts and finials: the parts big enough to cast a
   * readable shadow. */
  heavy: THREE.BufferGeometry
  /** Balusters and bottom rails: too thin for the 512² shadow map, so
   * they stay out of the shadow pass. */
  fine: THREE.BufferGeometry
  /** The dressed-stone cap along each parapet. */
  caps: THREE.BufferGeometry
}

/**
 * Both railings (and the cap stones) of one bridge, baked into three
 * merged meshes in bridge-local space. As separate meshes they cost ~70
 * draw calls per bridge (one per baluster); merged they cost 3.
 */
function buildIron(width: number): BridgeIron {
  const heavy: Part[] = []
  const fine: Part[] = []
  const caps: Part[] = []
  const baseY = SLAB_LIFT
  const topRailY = baseY + RAIL_HEIGHT
  const bottomRailY = baseY + 0.14
  const count = Math.max(2, Math.floor(RAIL_LENGTH / BALUSTER_SPACING))
  const sideways: [number, number, number] = [0, 0, Math.PI / 2]

  for (const z of [-width / 2, width / 2]) {
    heavy.push({
      geometry: new THREE.CylinderGeometry(0.045, 0.045, RAIL_LENGTH, 10),
      position: [0, topRailY, z],
      rotation: sideways,
      color: COLOR_RAIL,
    })
    fine.push({
      geometry: new THREE.CylinderGeometry(0.025, 0.025, RAIL_LENGTH, 8),
      position: [0, bottomRailY, z],
      rotation: sideways,
      color: COLOR_RAIL,
    })
    for (let i = 0; i < count; i++) {
      fine.push({
        geometry: new THREE.CylinderGeometry(0.018, 0.018, RAIL_HEIGHT - 0.14, 6),
        position: [
          -RAIL_LENGTH / 2 + (i + 0.5) * (RAIL_LENGTH / count),
          baseY + (RAIL_HEIGHT + 0.14) / 2,
          z,
        ],
        color: COLOR_RAIL,
      })
    }
    for (const x of [-RAIL_LENGTH / 2, RAIL_LENGTH / 2]) {
      heavy.push({
        geometry: new THREE.CylinderGeometry(0.07, 0.07, RAIL_HEIGHT + 0.18, 8),
        position: [x, baseY + (RAIL_HEIGHT + 0.18) / 2, z],
        color: COLOR_POST,
      })
      heavy.push({
        geometry: new THREE.SphereGeometry(0.085, 10, 8),
        position: [x, baseY + RAIL_HEIGHT + 0.26, z],
        color: COLOR_POST,
      })
    }
    caps.push({
      geometry: new THREE.BoxGeometry(CANAL_WIDTH + 0.6, 0.09, 0.22),
      position: [0, SLAB_LIFT + 0.045, z],
      color: COLOR_CAP,
    })
  }
  return { heavy: mergeParts(heavy), fine: mergeParts(fine), caps: mergeParts(caps) }
}

/**
 * A stone-arched canal bridge with iron railings: extruded segmental
 * arch underneath, flat stone deck, and an ornate balustrade with
 * finial-capped corner posts.
 */
export function Bridge({ z, width = 4 }: BridgeProps) {
  const wallGeometry = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(cachedWallShape, {
      depth: width,
      bevelEnabled: false,
      curveSegments: 18,
    })
    g.translate(0, 0, -width / 2)
    return g
  }, [width])
  const iron = useMemo(() => buildIron(width), [width])

  return (
    <group>
      {/* Stone arched substructure (visual only) */}
      <mesh
        geometry={wallGeometry}
        position={[X_CANAL, 0, z]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={COLOR_STONE} roughness={0.95} />
      </mesh>

      {/* railings + cap stones, three merged meshes */}
      <group position={[X_CANAL, 0, z]}>
        <mesh geometry={iron.heavy} castShadow>
          <meshStandardMaterial vertexColors roughness={0.5} metalness={0.5} />
        </mesh>
        <mesh geometry={iron.fine}>
          <meshStandardMaterial vertexColors roughness={0.6} metalness={0.4} />
        </mesh>
        <mesh geometry={iron.caps} receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.85} />
        </mesh>
      </group>

      <RigidBody type="fixed" colliders={false}>
        {/* Walkable deck slab */}
        <mesh
          receiveShadow
          castShadow
          position={[X_CANAL, -SURFACE_THICKNESS / 2 + SLAB_LIFT, z]}
        >
          <boxGeometry args={[SLAB_EXTENT, SURFACE_THICKNESS, width]} />
          <meshStandardMaterial color={COLOR_DECK} roughness={0.85} />
        </mesh>

        {/* Walkable surface collider */}
        <CuboidCollider
          args={[SLAB_EXTENT / 2, SURFACE_THICKNESS / 2, width / 2]}
          position={[X_CANAL, -SURFACE_THICKNESS / 2 + SLAB_LIFT, z]}
        />

        {/* Invisible side walls — keep the player on the deck even
          * though the visual railing is mostly gaps */}
        {[-width / 2, width / 2].map((zo, i) => (
          <CuboidCollider
            key={`b-${i}`}
            args={[RAIL_LENGTH / 2, RAIL_HEIGHT / 2, 0.06]}
            position={[X_CANAL, RAIL_HEIGHT / 2 + SLAB_LIFT, z + zo]}
          />
        ))}
      </RigidBody>
    </group>
  )
}
