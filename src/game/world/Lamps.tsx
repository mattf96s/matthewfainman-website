import { useMemo } from 'react'
import { Instance, Instances } from '@react-three/drei'
import * as THREE from 'three'

import {
  BLOCK_LENGTH,
  X_HOUSE_SIDEWALK,
  X_NEAR_SIDEWALK,
} from './constants'
import { mergeParts } from './mergeParts'

const LAMP_SPACING = 12
/** Damrak's street furniture is painted this blue-green. */
const POST_TEAL = '#2f6e65'
const LANTERN_Y = 4.3

interface LampInstance {
  x: number
  z: number
}

/** A cast-iron post: flared foot, ringed shaft and a lantern roof with a
 * finial, baked into one vertex-coloured geometry for instancing. */
function buildPost(): THREE.BufferGeometry {
  const cyl = (rTop: number, rBottom: number, h: number, seg = 10) =>
    new THREE.CylinderGeometry(rTop, rBottom, h, seg)
  return mergeParts([
    { geometry: cyl(0.16, 0.2, 0.45), position: [0, 0.225, 0], color: POST_TEAL },
    { geometry: cyl(0.13, 0.13, 0.12), position: [0, 0.5, 0], color: POST_TEAL },
    { geometry: cyl(0.065, 0.08, 3.4, 8), position: [0, 2.15, 0], color: POST_TEAL },
    { geometry: cyl(0.11, 0.11, 0.1), position: [0, 1.2, 0], color: POST_TEAL },
    { geometry: cyl(0.11, 0.11, 0.1), position: [0, 3.85, 0], color: POST_TEAL },
    { geometry: cyl(0.16, 0.09, 0.15, 6), position: [0, 3.98, 0], color: POST_TEAL },
    { geometry: new THREE.ConeGeometry(0.32, 0.3, 6), position: [0, LANTERN_Y + 0.4, 0], color: POST_TEAL },
    { geometry: new THREE.SphereGeometry(0.06, 8, 6), position: [0, LANTERN_Y + 0.6, 0], color: POST_TEAL },
  ])
}

/**
 * Two rows of Damrak-style lamp posts — one on the canal-side sidewalk
 * and one on the house-side sidewalk: teal cast-iron posts with
 * hexagonal lanterns. Instanced, so two draw calls (post, lit glass)
 * however many there are.
 */
export function Lamps() {
  const positions = useMemo<LampInstance[]>(() => {
    const out: LampInstance[] = []
    const count = Math.floor(BLOCK_LENGTH / LAMP_SPACING)
    const startZ = -((count - 1) * LAMP_SPACING) / 2
    for (let i = 0; i < count; i++) {
      const z = startZ + i * LAMP_SPACING
      out.push({ x: X_NEAR_SIDEWALK, z })
      out.push({ x: X_HOUSE_SIDEWALK, z })
    }
    return out
  }, [])
  const post = useMemo(buildPost, [])

  // frames={1}: these instances never move. drei's default (Infinity)
  // re-decomposes every instance and re-uploads the whole matrix +
  // colour buffers to the GPU every frame — pure waste for static props.
  return (
    <>
      <Instances frames={1} limit={positions.length} geometry={post} castShadow>
        <meshStandardMaterial vertexColors roughness={0.55} metalness={0.3} />
        {positions.map((p, i) => (
          <Instance key={i} position={[p.x, 0, p.z]} />
        ))}
      </Instances>

      {/* lantern glass: a six-sided lantern, wider at the top */}
      <Instances frames={1} limit={positions.length}>
        <cylinderGeometry args={[0.26, 0.16, 0.5, 6]} />
        <meshStandardMaterial
          color="#fff1c2"
          emissive="#ffd17a"
          emissiveIntensity={1.2}
        />
        {positions.map((p, i) => (
          <Instance key={i} position={[p.x, LANTERN_Y, p.z]} />
        ))}
      </Instances>
    </>
  )
}
