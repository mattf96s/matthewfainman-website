import * as THREE from 'three'

export type CarShape = 'tesla' | 'microcar'

/** Footprint per shape — drives the manual hit AABB in Car and the
 * parked-car colliders. */
export const CAR_DIMS: Record<
  CarShape,
  { length: number; width: number; height: number }
> = {
  tesla: { length: 4.6, width: 1.86, height: 1.44 },
  microcar: { length: 2.6, width: 1.6, height: 1.65 },
}

interface CarBodyProps {
  color: string
  /** Register a tail-light material so Car can flare it under braking. */
  registerTailMat: (index: number, m: THREE.MeshStandardMaterial | null) => void
}

/**
 * Build an extruded side-profile body. `points` are [length, height] in a
 * length-centred frame (rear negative, front positive, ground at y=0); the
 * result is reoriented so the silhouette runs along Z with the nose at +Z
 * and the width along X.
 */
function profileGeometry(
  points: readonly [number, number][],
  width: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(points[0]![0], points[0]![1])
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i]![0], points[i]![1])
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false })
  geo.translate(0, 0, -width / 2) // centre across the width
  geo.rotateY(-Math.PI / 2) // length → +Z (nose), width → X
  return geo
}

// ---- Tesla (sleek fastback sedan) ----

// Lower body up to the beltline (full width). A short tail and long cabin
// give the Model 3's liftback stance; extra vertices round the nose/tail.
const TESLA_LOWER: readonly [number, number][] = [
  [-2.3, 0.34],
  [-2.33, 0.52],
  [-2.26, 0.7],
  [-2.05, 0.82], // short trunk shoulder
  [-1.95, 0.84],
  [1.08, 0.84], // beltline → cowl (moderate hood, not cab-forward)
  [1.62, 0.77],
  [2.02, 0.66],
  [2.26, 0.52],
  [2.36, 0.42],
  [2.3, 0.32],
  [2.16, 0.28],
]
// Greenhouse: one continuous arched roofline (Model 3 signature) — a
// moderately raked windshield flows to a broad peak just behind centre,
// then a long smooth fastback down to a short tail. No flat roof section,
// so it reads sleek rather than as a square notchback. Narrower than the
// body for tumblehome.
const TESLA_GLASS: readonly [number, number][] = [
  [1.08, 0.84],
  [0.55, 1.16],
  [0.05, 1.34],
  [-0.5, 1.4],
  [-1.05, 1.36],
  [-1.5, 1.18],
  [-1.8, 0.98],
  [-1.95, 0.84],
]

// The hull + glass are identical for every car of a shape, so build each
// once and share the buffers across all instances (parked, driving, and the
// showroom) rather than memoising a fresh copy per component. Materials stay
// per-instance — colour and tail-light emissive vary. Mirrors the lazy-cache
// pattern in Shop/Bridge.
let teslaGeo: { bodyGeo: THREE.ExtrudeGeometry; glassGeo: THREE.ExtrudeGeometry } | null = null
function getTeslaGeo() {
  if (!teslaGeo) {
    teslaGeo = {
      bodyGeo: profileGeometry(TESLA_LOWER, CAR_DIMS.tesla.width),
      glassGeo: profileGeometry(TESLA_GLASS, 1.62),
    }
  }
  return teslaGeo
}

// ---- Microcar (tall, stubby bubble car) ----

const MICRO_LOWER: readonly [number, number][] = [
  [-1.3, 0.3],
  [-1.3, 0.86],
  [1.02, 0.86],
  [1.24, 0.62],
  [1.3, 0.46],
  [1.28, 0.3],
]
const MICRO_GLASS: readonly [number, number][] = [
  [1.02, 0.86],
  [0.8, 1.46],
  [0.55, 1.6],
  [-0.95, 1.6],
  [-1.22, 1.42],
  [-1.3, 1.0],
  [-1.3, 0.86],
]

let microGeo: { bodyGeo: THREE.ExtrudeGeometry; glassGeo: THREE.ExtrudeGeometry } | null = null
function getMicroGeo() {
  if (!microGeo) {
    microGeo = {
      bodyGeo: profileGeometry(MICRO_LOWER, CAR_DIMS.microcar.width),
      glassGeo: profileGeometry(MICRO_GLASS, CAR_DIMS.microcar.width - 0.14),
    }
  }
  return microGeo
}

type Vec3 = [number, number, number]

/** Material settings for one car part. */
export interface CarPartMaterial {
  color?: string
  roughness?: number
  metalness?: number
  flatShading?: boolean
  emissive?: string
  emissiveIntensity?: number
}

/**
 * One kind of part on a car (tyre, headlight, …) and every place it
 * appears, in the car's own frame (ground at y = 0, nose toward +Z).
 * Live cars render one mesh per copy; parked cars instance each part
 * across the whole row.
 */
export interface CarPartSpec {
  key: string
  /** Shared across every car: built once, never disposed. */
  geometry: THREE.BufferGeometry
  material: CarPartMaterial
  /** Takes the car's body colour instead of `material.color`. */
  paint?: boolean
  /** The tail lights Car flares under braking, in `at` order. */
  tail?: boolean
  castShadow?: boolean
  receiveShadow?: boolean
  at: readonly { position: Vec3; rotation?: Vec3 }[]
}

/** Four wheel spots, axles along X (the cylinder lies on its side). */
function wheelSpots(axle: number, radius: number, halfWidth: number) {
  const sideways: Vec3 = [0, 0, Math.PI / 2]
  return [
    { position: [halfWidth, radius, axle] as Vec3, rotation: sideways },
    { position: [-halfWidth, radius, axle] as Vec3, rotation: sideways },
    { position: [halfWidth, radius, -axle] as Vec3, rotation: sideways },
    { position: [-halfWidth, radius, -axle] as Vec3, rotation: sideways },
  ]
}

const TAIL_MATERIAL: CarPartMaterial = {
  color: '#c22',
  emissive: '#e23838',
  emissiveIntensity: 0.55,
}

const partCache: Partial<Record<CarShape, readonly CarPartSpec[]>> = {}

/** Every part of a car of this shape. Built once per shape. */
export function carParts(shape: CarShape): readonly CarPartSpec[] {
  const cached = partCache[shape]
  if (cached) return cached
  const parts: CarPartSpec[] =
    shape === 'tesla' ? buildTeslaParts() : buildMicrocarParts()
  partCache[shape] = parts
  return parts
}

function buildTeslaParts(): CarPartSpec[] {
  const { bodyGeo, glassGeo } = getTeslaGeo()
  const wheels = wheelSpots(1.46, 0.34, 0.9)
  return [
    {
      key: 'body',
      geometry: bodyGeo,
      material: { roughness: 0.3, metalness: 0.5, flatShading: true },
      paint: true,
      castShadow: true,
      receiveShadow: true,
      at: [{ position: [0, 0, 0] }],
    },
    {
      key: 'glass',
      geometry: glassGeo,
      material: { color: '#141a22', roughness: 0.1, metalness: 0.6, flatShading: true },
      at: [{ position: [0, 0, 0] }],
    },
    {
      key: 'tyre',
      geometry: new THREE.CylinderGeometry(0.34, 0.34, 0.2, 16),
      material: { color: '#16161a', roughness: 0.85 },
      castShadow: true,
      at: wheels,
    },
    {
      // alloy hub: slightly longer than the tyre so the grey face shows
      // in the centre of the black tyre ring on both sides
      key: 'hub',
      geometry: new THREE.CylinderGeometry(0.34 * 0.62, 0.34 * 0.62, 0.24, 16),
      material: { color: '#bdc1c7', roughness: 0.4, metalness: 0.5 },
      at: wheels,
    },
    {
      // sleek dark headlight units with a faint LED accent
      key: 'headlight',
      geometry: new THREE.BoxGeometry(0.5, 0.1, 0.06),
      material: { color: '#1a1d22', emissive: '#cfe0ff', emissiveIntensity: 0.25, roughness: 0.3 },
      at: [{ position: [-0.6, 0.62, 2.18] }, { position: [0.6, 0.62, 2.18] }],
    },
    {
      // full-width tail light bar (the Tesla cue)
      key: 'tail',
      geometry: new THREE.BoxGeometry(1.42, 0.1, 0.05),
      material: TAIL_MATERIAL,
      tail: true,
      at: [{ position: [0, 0.62, -2.32] }],
    },
  ]
}

function buildMicrocarParts(): CarPartSpec[] {
  const { bodyGeo, glassGeo } = getMicroGeo()
  return [
    {
      key: 'body',
      geometry: bodyGeo,
      material: { roughness: 0.5, metalness: 0.3, flatShading: true },
      paint: true,
      castShadow: true,
      receiveShadow: true,
      at: [{ position: [0, 0, 0] }],
    },
    {
      key: 'glass',
      geometry: glassGeo,
      material: { color: '#12171d', roughness: 0.12, metalness: 0.5, flatShading: true },
      at: [{ position: [0, 0, 0] }],
    },
    {
      // plain black wheels, no alloy hub
      key: 'tyre',
      geometry: new THREE.CylinderGeometry(0.38, 0.38, 0.2, 16),
      material: { color: '#16161a', roughness: 0.85 },
      castShadow: true,
      at: wheelSpots(0.92, 0.38, 0.72),
    },
    {
      // stubby round-ish headlights
      key: 'headlight',
      geometry: new THREE.BoxGeometry(0.3, 0.16, 0.05),
      material: { color: '#f2f4f6', emissive: '#ffedb0', emissiveIntensity: 0.5 },
      at: [{ position: [-0.5, 0.58, 1.24] }, { position: [0.5, 0.58, 1.24] }],
    },
    {
      // twin tail lights
      key: 'tail',
      geometry: new THREE.BoxGeometry(0.26, 0.16, 0.05),
      material: TAIL_MATERIAL,
      tail: true,
      at: [{ position: [-0.5, 0.7, -1.28] }, { position: [0.5, 0.7, -1.28] }],
    },
  ]
}

/** Procedural car body, selected by shape. Designed ground-relative
 * (wheels touch y=0) and facing +Z. One mesh per part copy, so Car can
 * flare individual tail-light materials. Parked cars instance the same
 * parts instead (see ParkedCars). */
export function CarBody({
  shape,
  color,
  registerTailMat,
}: CarBodyProps & { shape: CarShape }) {
  return (
    <group>
      {carParts(shape).map((part) =>
        part.at.map((t, i) => (
          <mesh
            key={`${part.key}-${i}`}
            geometry={part.geometry}
            position={t.position}
            rotation={t.rotation ?? [0, 0, 0]}
            castShadow={part.castShadow ?? false}
            receiveShadow={part.receiveShadow ?? false}
          >
            <meshStandardMaterial
              {...part.material}
              color={part.paint ? color : part.material.color}
              ref={part.tail ? (m) => registerTailMat(i, m) : undefined}
            />
          </mesh>
        )),
      )}
    </group>
  )
}
