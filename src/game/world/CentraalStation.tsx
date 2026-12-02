import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

import { gableOutline } from './canalHouses'
import { CANAL_LENGTH, X_ROAD } from './constants'
import { mergeParts, type Part } from './mergeParts'
import { getWindowAtlas, inCell, WINDOW_CELL } from './windowAtlas'

/** Z of the station's front, just past where the canal ends: the street
 * and the gracht both run straight at it, like Damrak does. */
const STATION_Z = CANAL_LENGTH / 2 + 16

const BRICK = '#8c3b2a'
const STONE = '#d9c9a3'
const SLATE = '#3b4048'
const GOLD = '#c9a33a'
const DARK = '#2a2220'
const DIAL = '#f4efe2'
const PLAZA = '#aaa69b'

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)

/** Front at z = 0, facing +z (turned to face the city when placed). */
function buildStation(): { solid: THREE.BufferGeometry; windows: THREE.BufferGeometry } {
  const solid: Part[] = []
  const windows: Part[] = []
  const add = (geometry: THREE.BufferGeometry, color: string, position: [number, number, number], rotation?: [number, number, number]) =>
    solid.push({ geometry, color, position, rotation })
  const arched = (w: number, h: number, x: number, y: number, z: number) =>
    windows.push({ geometry: inCell(new THREE.PlaneGeometry(w, h), WINDOW_CELL.arched), position: [x, y, z + 0.04] })
  // a slate roof prism with its ridge running along x
  const roof = (x0: number, x1: number, y: number, depth: number, height: number, zFront: number) => {
    const s = new THREE.Shape()
    s.moveTo(0, 0)
    s.lineTo(depth, 0)
    s.lineTo(depth / 2, height)
    s.closePath()
    // shape x runs front-to-back; turning it to extrude along the facade
    // maps it onto -z, behind the front
    add(new THREE.ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false }), SLATE, [x0, y, zFront], [0, Math.PI / 2, 0])
  }

  // forecourt plaza, under everything; stops short of the canal's end
  add(box(240, 0.1, 64), PLAZA, [0, -0.05, -18])

  // two long wings: two storeys of round-headed windows between
  // sandstone bands, under a slate roof
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -46 : 12
    const x1 = side < 0 ? -12 : 46
    const cx = (x0 + x1) / 2
    const w = x1 - x0
    add(box(w, 12, 16), BRICK, [cx, 6, -8])
    add(box(w, 0.4, 0.2), STONE, [cx, 0.9, 0.1])
    add(box(w, 0.35, 0.2), STONE, [cx, 6.3, 0.1])
    add(box(w + 0.4, 0.7, 0.6), STONE, [cx, 12.2, 0.2])
    roof(x0, x1, 12.5, 16, 6, 0)
    for (let x = x0 + 1.8; x < x1 - 1; x += 3.3) {
      arched(1.7, 3.3, x, 3.4, 0)
      arched(1.5, 2.9, x, 9, 0)
    }
  }

  // end pavilions with stepped gables
  for (const side of [-1, 1]) {
    const cx = side * 49
    add(box(6, 16, 18), BRICK, [cx, 8, -8.5])
    add(box(6.2, 0.5, 0.3), STONE, [cx, 16, 0.6])
    const g = gableOutline('step', 6)
    add(new THREE.ExtrudeGeometry(g.shape, { depth: 0.6, bevelEnabled: false }), BRICK, [cx, 16, -0.1])
    roof(cx - 3, cx + 3, 16, 18, 5, 0)
    for (const y of [3.6, 8.6, 13]) arched(1.6, 3, cx, y, 0.5)
  }

  // centre block: three entrance arches, a great window and a gable
  add(box(24, 17, 20), BRICK, [0, 8.5, -8])
  add(box(24, 0.4, 0.2), STONE, [0, 0.9, 2.1])
  add(box(24, 0.4, 0.2), STONE, [0, 7.4, 2.1])
  add(box(24.6, 0.8, 0.6), STONE, [0, 17.2, 2.2])
  for (const x of [-4.2, 0, 4.2]) {
    add(box(3, 5.2, 0.1), DARK, [x, 2.6, 2.05])
    add(box(3.5, 0.4, 0.2), STONE, [x, 5.4, 2.1])
  }
  arched(6, 8, 0, 12, 2)
  const gable = new THREE.Shape()
  gable.moveTo(-11, 0)
  gable.lineTo(11, 0)
  gable.lineTo(0, 8)
  gable.closePath()
  add(new THREE.ExtrudeGeometry(gable, { depth: 20, bevelEnabled: false }), BRICK, [0, 17.6, -18])
  add(box(1.2, 1.2, 0.3), GOLD, [0, 24.5, 2.1], [0, 0, Math.PI / 4])

  // twin towers with slate spires: a clock on the west one, the wind
  // dial on the east, gilded finials on both
  for (const side of [-1, 1]) {
    const cx = side * 9
    add(box(5, 30, 5), BRICK, [cx, 15, -0.5])
    for (const y of [7.4, 17.2, 24, 30]) add(box(5.3, 0.45, 5.3), STONE, [cx, y, -0.5])
    add(new THREE.ConeGeometry(3.7, 10, 4), SLATE, [cx, 35, -0.5], [0, Math.PI / 4, 0])
    add(new THREE.SphereGeometry(0.35, 8, 6), GOLD, [cx, 40.3, -0.5])
    add(new THREE.CircleGeometry(1.5, 24), DIAL, [cx, 27, 2.06])
    add(new THREE.RingGeometry(1.5, 1.75, 24), GOLD, [cx, 27, 2.07])
    add(box(0.12, 1.1, 0.05), DARK, [cx, 27.4, 2.1])
    add(box(0.8, 0.12, 0.05), DARK, [cx + 0.3, 27, 2.1])
    for (const y of [19.6, 22]) arched(1.2, 2, cx, y, 2)
  }

  return { solid: mergeParts(solid), windows: mergeParts(windows) }
}

/**
 * Amsterdam Centraal as the backdrop the street and canal run toward:
 * red brick, sandstone bands, two towers with slate spires. Scenery
 * only (no colliders): it sits beyond the playable block, half-lost in
 * the haze from the south end. Two draw calls.
 */
export function CentraalStation() {
  const geo = useMemo(buildStation, [])
  useEffect(
    () => () => {
      geo.solid.dispose()
      geo.windows.dispose()
    },
    [geo],
  )
  const atlas = getWindowAtlas()
  return (
    <group position={[X_ROAD, 0, STATION_Z]} rotation={[0, Math.PI, 0]}>
      <mesh geometry={geo.solid}>
        <meshStandardMaterial vertexColors roughness={0.9} />
      </mesh>
      <mesh geometry={geo.windows}>
        <meshStandardMaterial map={atlas} alphaTest={0.5} roughness={0.35} />
      </mesh>
    </group>
  )
}
