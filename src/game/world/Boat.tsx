import { useMemo, type Ref } from 'react'
import * as THREE from 'three'

import { CANAL_DEPTH } from './constants'
import { mergeParts, type Part } from './mergeParts'

export type BoatVariant = 'open' | 'covered' | 'cabin' | 'houseboat'

export interface BoatSpec {
  length?: number
  width?: number
  hullColor?: string
  trimColor?: string
  /** Cabin / superstructure colour (houseboat + cabin variants). */
  cabinColor?: string
  /** Roof colour for the houseboat variant. */
  roofColor?: string
  /** "open" = bare hull, "covered" = rolled tarp over the middle,
   * "cabin" = small wheelhouse, "houseboat" = full-length living
   * quarters (woonboot). Defaults to "open". */
  variant?: BoatVariant
}

interface BoatProps extends BoatSpec {
  /** The bobbing group; CanalLife animates every boat from one callback. */
  ref?: Ref<THREE.Group>
  /** Resting position [x, z] on the water. */
  position: [number, number]
  rotationY?: number
}

/** Hull centre height: the boat sits low, roughly at the waterline. */
export const BOAT_WATER_Y = -CANAL_DEPTH + 0.16

const HULL_HEIGHT = 0.42
const CABIN_HEIGHT = 1.0
const COVER_HEIGHT = 0.28
const HOUSEBOAT_CABIN_HEIGHT = 1.5

/** Lit window panes along a cabin's sides: one material per strip. */
interface WindowLook {
  color: string
  emissive: string
  emissiveIntensity: number
  roughness: number
  metalness?: number
}
const CABIN_WINDOWS: WindowLook = {
  color: '#1a2a35',
  emissive: '#2a4a5e',
  emissiveIntensity: 0.18,
  roughness: 0.2,
}
const HOUSEBOAT_WINDOWS: WindowLook = {
  color: '#1a2530',
  emissive: '#c4a04a',
  emissiveIntensity: 0.18,
  roughness: 0.25,
  metalness: 0.35,
}

/** Pointed bow at +Z, slightly tapered stern at -Z, in the XY plane.
 * The deck outline is the same shape pulled in from the rim. */
function hullOutline(length: number, width: number, deck: boolean): THREE.Shape {
  const halfW = width / 2 - (deck ? 0.08 : 0)
  const bowTipW = width * 0.18 - (deck ? 0.06 : 0)
  const sternTipW = width * 0.42 - (deck ? 0.1 : 0)
  const stern = -length / 2 + (deck ? 0.06 : 0)
  const shoulderAft = -length / 2 + (deck ? 0.94 : 0.9)
  const shoulderFwd = length / 2 - (deck ? 1.55 : 1.5)
  const bow = length / 2 - (deck ? 0.36 : 0.3)
  const shape = new THREE.Shape()
  // start at the stern (port corner), trace clockwise
  shape.moveTo(-sternTipW / 2, stern)
  shape.lineTo(sternTipW / 2, stern)
  shape.lineTo(halfW, shoulderAft)
  shape.lineTo(halfW, shoulderFwd)
  shape.lineTo(bowTipW / 2, bow)
  shape.lineTo(-bowTipW / 2, bow)
  shape.lineTo(-halfW, shoulderFwd)
  shape.lineTo(-halfW, shoulderAft)
  shape.closePath()
  return shape
}

/** Window panes down both long faces of a cabin. */
function windowParts(
  sideOffset: number,
  y: number,
  z: number,
  bays: readonly number[],
  spacing: number,
  paneW: number,
  paneH: number,
): Part[] {
  const out: Part[] = []
  for (const side of [-1, 1]) {
    const yaw = side > 0 ? Math.PI / 2 : -Math.PI / 2
    for (const wi of bays) {
      // the pane's local +X runs along the hull after the yaw
      const along = wi * spacing
      out.push({
        geometry: new THREE.PlaneGeometry(paneW, paneH),
        position: [side * sideOffset, y, z - side * along],
        rotation: [0, yaw, 0],
      })
    }
  }
  return out
}

interface BoatGeometry {
  solid: THREE.BufferGeometry
  windows: { geometry: THREE.BufferGeometry; look: WindowLook } | null
}

/**
 * Every part of a boat baked into one vertex-coloured mesh, plus one for
 * its lit windows (which need an emissive material). A boat used to be
 * 6–19 meshes; now it's one or two draw calls.
 */
function buildBoat({
  length = 5.5,
  width = 1.7,
  hullColor = '#1d1a16',
  trimColor = '#d8d3c2',
  cabinColor,
  roofColor,
  variant = 'open',
}: BoatSpec): BoatGeometry {
  // local-space y of the rim (top of the hull): the extrusion along +Z
  // becomes a downward range after the -90° X rotation
  const rimY = 0
  const flat: [number, number, number] = [-Math.PI / 2, 0, 0]
  const solid: Part[] = [
    // hull: extruded outline rotated so its depth runs downward
    {
      geometry: new THREE.ExtrudeGeometry(hullOutline(length, width, false), {
        depth: HULL_HEIGHT,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 2,
      }),
      rotation: flat,
      color: hullColor,
    },
    // deck: a thin flat plate inset from the rim
    {
      geometry: new THREE.ShapeGeometry(hullOutline(length, width, true)),
      rotation: flat,
      position: [0, rimY - 0.02, 0],
      color: '#8a6e4a',
    },
    // gunwale trim: thin painted strip along each side of the rim
    ...[-1, 1].map(
      (side): Part => ({
        geometry: new THREE.BoxGeometry(0.07, 0.08, length * 0.92),
        position: [side * (width / 2 - 0.04), rimY + 0.04, 0],
        color: trimColor,
      }),
    ),
  ]
  let windows: BoatGeometry['windows'] = null

  if (variant === 'open') {
    // plank seat near the stern + an outboard motor cowling
    solid.push(
      { geometry: new THREE.BoxGeometry(width * 0.78, 0.08, 0.28), position: [0, rimY - 0.06, -length * 0.28], color: '#7a5e3c' },
      { geometry: new THREE.BoxGeometry(0.28, 0.42, 0.2), position: [0, rimY + 0.15, -length / 2 + 0.18], color: '#1c1c1c' },
    )
  } else if (variant === 'covered') {
    // rolled tarp stretched over the middle, with a spine ridge
    solid.push(
      { geometry: new THREE.BoxGeometry(width * 0.78, COVER_HEIGHT, length * 0.7), position: [0, rimY + COVER_HEIGHT / 2, 0], color: '#15140f' },
      { geometry: new THREE.BoxGeometry(0.08, 0.05, length * 0.72), position: [0, rimY + COVER_HEIGHT + 0.025, 0], color: '#3a3a32' },
    )
  } else if (variant === 'cabin') {
    // small wheelhouse near the stern with a flat roof and side windows
    const z = -length * 0.18
    solid.push(
      { geometry: new THREE.BoxGeometry(width * 0.78, CABIN_HEIGHT, length * 0.45), position: [0, rimY + CABIN_HEIGHT / 2, z], color: cabinColor ?? '#2e1f15' },
      { geometry: new THREE.BoxGeometry(width * 0.88, 0.08, length * 0.5), position: [0, rimY + CABIN_HEIGHT + 0.04, z], color: roofColor ?? '#15110d' },
    )
    windows = {
      geometry: mergeParts(
        windowParts(width * 0.39 + 0.005, rimY + CABIN_HEIGHT * 0.6, z, [-1, 0, 1], length * 0.12, length * 0.09, CABIN_HEIGHT * 0.4),
      ),
      look: CABIN_WINDOWS,
    }
  } else {
    // houseboat (woonboot): cabin, roof, window run, door, chimney and
    // a bow-end planter
    const cabinLen = length * 0.82
    const cabinW = width * 0.88
    const cabinZ = -length * 0.04
    const H = HOUSEBOAT_CABIN_HEIGHT
    solid.push(
      { geometry: new THREE.BoxGeometry(cabinW, H, cabinLen), position: [0, rimY + H / 2, cabinZ], color: cabinColor ?? '#d8c8a8' },
      { geometry: new THREE.BoxGeometry(cabinW + 0.18, 0.08, cabinLen + 0.18), position: [0, rimY + H + 0.04, cabinZ], color: roofColor ?? '#2a221c' },
      { geometry: new THREE.PlaneGeometry(cabinW * 0.22, H * 0.58), position: [0, rimY + H * 0.32, cabinZ + cabinLen / 2 + 0.005], color: '#3a2818' },
      { geometry: new THREE.BoxGeometry(0.18, 0.6, 0.18), position: [cabinW * 0.28, rimY + H + 0.4, cabinZ - cabinLen * 0.22], color: '#2a201a' },
      { geometry: new THREE.BoxGeometry(width * 0.55, 0.18, 0.22), position: [0, rimY + 0.12, length * 0.42], color: '#3b4a2a' },
    )
    windows = {
      geometry: mergeParts(
        windowParts(cabinW / 2 + 0.005, rimY + H * 0.58, cabinZ, [-2, -1, 0, 1, 2], cabinLen * 0.155, cabinLen * 0.11, H * 0.34),
      ),
      look: HOUSEBOAT_WINDOWS,
    }
  }

  return { solid: mergeParts(solid), windows }
}

/**
 * Stylised low-poly canal sloop. The hull is an extruded shape tapered at
 * both ends, sitting low in the water with a thin trim along the rim; the
 * superstructure varies by `variant`. Static geometry only: CanalLife
 * bobs and drifts every boat from a single frame callback via `ref`.
 */
export function Boat({
  ref,
  position: [x, z],
  rotationY = 0,
  ...spec
}: BoatProps) {
  const { length, width, hullColor, trimColor, cabinColor, roofColor, variant } = spec
  const geo = useMemo(
    () => buildBoat({ length, width, hullColor, trimColor, cabinColor, roofColor, variant }),
    [length, width, hullColor, trimColor, cabinColor, roofColor, variant],
  )

  return (
    <group ref={ref} position={[x, BOAT_WATER_Y, z]} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo.solid} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.85} />
      </mesh>
      {geo.windows && (
        <mesh geometry={geo.windows.geometry}>
          <meshStandardMaterial {...geo.windows.look} />
        </mesh>
      )}
    </group>
  )
}
