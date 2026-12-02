import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Vec3Tuple = [number, number, number]

/** One piece of a merged static mesh. */
export interface Part {
  /** Consumed: baked in place, then disposed after merging. */
  geometry: THREE.BufferGeometry
  position?: Vec3Tuple
  rotation?: Vec3Tuple
  scale?: Vec3Tuple
  /** Applied after the part's own transform, as if the part sat inside
   * a group with this world matrix (e.g. a whole parked bike). */
  parent?: THREE.Matrix4
  /** Baked into a vertex-colour attribute; render the result with
   * `vertexColors` on a white material. Defaults to white. */
  color?: THREE.ColorRepresentation
}

const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const E = new THREE.Euler()
const P = new THREE.Vector3()
const S = new THREE.Vector3()
const C = new THREE.Color()

/**
 * Bakes static pieces that share one material into a single geometry, so
 * they cost one draw call instead of one each. Per-piece colours become
 * vertex colours, so pieces that differ only in colour can share a mesh.
 *
 * Use it for scenery that never moves on its own (railings, bins, parked
 * bikes). Moving or individually culled things still want their own mesh.
 */
export function mergeParts(parts: readonly Part[]): THREE.BufferGeometry {
  // mergeGeometries needs all-indexed or all-non-indexed input;
  // extrusions are non-indexed, primitives are indexed
  const anyNonIndexed = parts.some((p) => p.geometry.index === null)
  const baked = parts.map((part) => {
    let g = part.geometry
    if (anyNonIndexed && g.index !== null) {
      const flat = g.toNonIndexed()
      g.dispose()
      g = flat
    }
    E.set(...(part.rotation ?? [0, 0, 0]))
    Q.setFromEuler(E)
    P.set(...(part.position ?? [0, 0, 0]))
    S.set(...(part.scale ?? [1, 1, 1]))
    g.applyMatrix4(M.compose(P, Q, S))
    if (part.parent) g.applyMatrix4(part.parent)

    C.set(part.color ?? '#ffffff')
    const n = g.getAttribute('position').count
    const colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      colors[i * 3] = C.r
      colors[i * 3 + 1] = C.g
      colors[i * 3 + 2] = C.b
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return g
  })

  const merged = mergeGeometries(baked, false)
  for (const g of baked) g.dispose()
  if (!merged) throw new Error('mergeParts: pieces have mismatched attributes')
  merged.computeBoundingSphere()
  return merged
}
