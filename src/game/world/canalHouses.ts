import * as THREE from 'three'

import {
  HOUSE_COUNT,
  HOUSE_DEPTH,
  HOUSE_GAP,
  HOUSE_ROW_START_Z,
  HOUSE_WIDTH,
  SHOP_HEIGHT,
} from './constants'
import { mergeParts, type Part } from './mergeParts'
import { inCell, WINDOW_CELL, type WindowCell } from './windowAtlas'

/**
 * Amsterdam roofline silhouettes: the plain spout/point gable
 * (puntgevel), stepped (trapgevel), bell (klokgevel), neck (halsgevel)
 * and the flat-topped cornice facade (lijstgevel).
 */
export type GableShape = 'point' | 'step' | 'bell' | 'neck' | 'cornice'

/** One canal house in a row, fully decided up front so the row can be
 * baked into merged geometry (and colliders) from plain data. */
export interface HouseSpec {
  /** Centre of the house along the row (world Z). */
  z: number
  /** Facade width, metres. */
  width: number
  /** Floors above the ground floor. */
  storeys: number
  /** Ground-floor height: taller where a shop occupies it. */
  ground: number
  /** The ground floor is a shopfront (drawn by <Shop>): only the floors
   * above are built here. */
  shopBelow: boolean
  /** Forward lean, radians: old canal houses tip toward the street
   * (built "op vlucht" so goods hoisted up clear the facade). */
  lean: number
  wall: string
  /** Cornices, sills, gable edging: white or sandstone. */
  trim: string
  roof: string
  door: string
  gable: GableShape
  /** Which side of the ground floor the front door is on. */
  doorLeft: boolean
  curtains: boolean
  /** Round-headed windows on the top floor. */
  archedTop: boolean
  /** Brick houses get white lintels over their windows; stucco doesn't. */
  lintels: boolean
  /** Ground floor is red-light cabins (drawn by RedLightWindow). */
  redLight: boolean
  /** Painted shutters either side of the lower windows, or none. */
  shutters: string | null
  /** Window boxes of flowers under the first-floor windows. */
  flowers: boolean
  /** Striped canvas awning over the shopfront, as [stripe, stripe]. */
  awning: readonly [string, string] | null
}

export const GROUND_FLOOR_HEIGHT = 3.6
export const STOREY_HEIGHT = 2.8

/** Facade palette, from the Damrak row: red and oxblood brick, navy and
 * plum-grey paint, orange, cream and white stucco. */
const WALLS: readonly { color: string; brick: boolean }[] = [
  { color: '#8e3a2b', brick: true },
  { color: '#6d2f25', brick: true },
  { color: '#3f4658', brick: false },
  { color: '#c46a3c', brick: true },
  { color: '#ddd2b6', brick: false },
  { color: '#7a2e2e', brick: true },
  { color: '#5a4f66', brick: false },
  { color: '#a8553a', brick: true },
  { color: '#ebe6d8', brick: false },
  { color: '#4c5a4a', brick: false },
]
const TRIMS = ['#f2efe6', '#f2efe6', '#e6dcc4'] as const
const ROOFS = ['#2e2b2b', '#3b2a24', '#33363a'] as const
const DOORS = ['#1f3b2d', '#1b1b1b', '#5a1c1c', '#24324a', '#1f3b2d'] as const
/** Weighted: neck and bell gables dominate a grand street like Damrak. */
const GABLES: readonly GableShape[] = ['neck', 'bell', 'step', 'point', 'cornice', 'neck', 'bell', 'step']
const SHUTTERS = ['#1f3b2d', '#5a1c1c', '#1f3b2d'] as const
const FLOWERS = ['#d2344a', '#e86aa0', '#f0c419', '#d2344a'] as const
const WOOD = '#3a2a1e'
const AWNINGS: readonly (readonly [string, string])[] = [
  ['#2f6a45', '#efe9dc'],
  ['#9a2a2a', '#efe9dc'],
  ['#2f6a45', '#efe9dc'],
  ['#25406b', '#efe9dc'],
]
const STONE = '#8b877f'
const PLINTH = '#5d5a55'

/** Deterministic 0..1 hash: the same row always builds the same houses. */
function rand(i: number, seed: number, salt: number): number {
  let x = Math.imul((i * 97 + seed * 131 + salt * 7919) ^ 0x9e3779b9, 0x85ebca6b)
  x ^= x >>> 13
  x = Math.imul(x, 0xc2b2ae35)
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}

function pick<T>(list: readonly T[], r: number): T {
  return list[Math.floor(r * list.length) % list.length]!
}

/**
 * Lays out one row of slots, abutting like a real gracht (no gaps). Most
 * slots hold one house; some hold two narrow ones; shop slots get a house
 * whose ground floor is the shop. Pure: same seed, same street.
 */
export function planRow(
  seed: number,
  redLight: ReadonlySet<number> | undefined,
  shops: ReadonlySet<number> | undefined,
): HouseSpec[] {
  const stride = HOUSE_WIDTH + HOUSE_GAP
  const out: HouseSpec[] = []
  let prevGable: GableShape | null = null
  const house = (key: number, z: number, width: number, slot: number): HouseSpec => {
    const wall = pick(WALLS, rand(key, seed, 1))
    let gable = pick(GABLES, rand(key, seed, 9))
    // no two neighbours share a roofline
    if (gable === prevGable) gable = GABLES[(GABLES.indexOf(gable) + 1) % GABLES.length]!
    prevGable = gable
    const shopBelow = shops?.has(slot) ?? false
    const red = redLight?.has(slot) ?? false
    return {
      z,
      width,
      storeys: 2 + Math.floor(rand(key, seed, 2) * 2.6),
      ground: shopBelow ? SHOP_HEIGHT : GROUND_FLOOR_HEIGHT,
      shopBelow,
      // shops and red-light cabins are separate meshes: keep them plumb
      lean: shopBelow || red ? 0 : rand(key, seed, 10) * 0.03,
      wall: wall.color,
      trim: pick(TRIMS, rand(key, seed, 3)),
      roof: pick(ROOFS, rand(key, seed, 4)),
      door: pick(DOORS, rand(key, seed, 5)),
      gable,
      doorLeft: rand(key, seed, 6) < 0.5,
      curtains: rand(key, seed, 7) < 0.4,
      archedTop: rand(key, seed, 8) < 0.35,
      lintels: wall.brick,
      redLight: red,
      shutters: wall.brick && rand(key, seed, 11) < 0.45 ? pick(SHUTTERS, rand(key, seed, 12)) : null,
      flowers: rand(key, seed, 13) < 0.35,
      awning: shopBelow && rand(key, seed, 15) < 0.7 ? pick(AWNINGS, rand(key, seed, 16)) : null,
    }
  }
  for (let i = 0; i < HOUSE_COUNT; i++) {
    const z = HOUSE_ROW_START_Z + i * stride
    const plain = !shops?.has(i) && !redLight?.has(i)
    if (plain && rand(i, seed, 14) < 0.3) {
      // two narrow houses share the slot (a 2.7 m frontage is classic)
      const half = stride / 2
      out.push(house(i * 2, z - half / 2, half - 0.01, i))
      out.push(house(i * 2 + 1, z + half / 2, half - 0.01, i))
    } else {
      out.push(house(i * 2, z, stride - 0.01, i))
    }
  }
  return out
}

/** Height of a house's facade (top of the wall, below any gable). */
export function facadeHeight(h: HouseSpec): number {
  return h.ground + h.storeys * STOREY_HEIGHT
}

/** The gable outline in the facade plane, y up from the eaves, and its
 * height. Extruded into a thin front plate; the roof sits behind it. */
export function gableOutline(gable: GableShape, width: number): { shape: THREE.Shape; height: number } {
  const shape = new THREE.Shape()
  const hw = width / 2

  if (gable === 'step') {
    const steps = width > 4 ? 4 : 3
    const crown = width * 0.2
    const stepW = (hw - crown / 2) / steps
    const stepH = 0.7
    const left: [number, number][] = [[-hw, 0]]
    let x = -hw
    let y = 0
    for (let s = 0; s < steps; s++) {
      y += stepH
      left.push([x, y])
      x += stepW
      left.push([x, y])
    }
    y += stepH * 0.6 // the crown stands a little proud of the last step
    left.push([x, y])
    const right = left.map(([px, py]): [number, number] => [-px, py]).reverse()
    const pts = [...left, ...right]
    shape.moveTo(pts[0]![0], pts[0]![1])
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i]![0], pts[i]![1])
    shape.closePath()
    return { shape, height: y }
  }

  if (gable === 'bell') {
    const peak = Math.min(3.2, width * 0.58)
    const top = width * 0.1
    shape.moveTo(-hw, 0)
    shape.lineTo(-hw, peak * 0.2)
    shape.quadraticCurveTo(-hw, peak * 0.68, -top, peak)
    shape.quadraticCurveTo(0, peak + 0.25, top, peak)
    shape.quadraticCurveTo(hw, peak * 0.68, hw, peak * 0.2)
    shape.lineTo(hw, 0)
    shape.closePath()
    return { shape, height: peak + 0.2 }
  }

  if (gable === 'neck') {
    // shoulders with scrolled "claw pieces", a tall neck and a small
    // round pediment
    const neck = width * 0.24
    const shoulder = 1.0
    const top = shoulder + 2.0
    shape.moveTo(-hw, 0)
    shape.lineTo(-hw, shoulder * 0.45)
    shape.quadraticCurveTo(-neck - 0.05, shoulder * 0.45, -neck, shoulder + 0.3)
    shape.lineTo(-neck, top)
    shape.absarc(0, top, neck, Math.PI, 0, true)
    shape.lineTo(neck, shoulder + 0.3)
    shape.quadraticCurveTo(neck + 0.05, shoulder * 0.45, hw, shoulder * 0.45)
    shape.lineTo(hw, 0)
    shape.closePath()
    return { shape, height: top + neck }
  }

  // point (and the roof prism behind the others): a plain triangle
  const peak = Math.min(3.0, width * 0.58)
  shape.moveTo(-hw, 0)
  shape.lineTo(hw, 0)
  shape.lineTo(0, peak)
  shape.closePath()
  return { shape, height: peak }
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const quad = (w: number, h: number, cell: WindowCell) => inCell(new THREE.PlaneGeometry(w, h), cell)

/** Solid parts and window quads of one house, in house space: front at
 * +Z (z = depth/2), x across the facade, y up from the pavement. */
function houseParts(h: HouseSpec, parent: THREE.Matrix4): { solid: Part[]; windows: Part[] } {
  const w = h.width
  const d = HOUSE_DEPTH
  const H = facadeHeight(h)
  const front = d / 2
  const solid: Part[] = []
  const windows: Part[] = []
  const add = (geometry: THREE.BufferGeometry, color: string, position: [number, number, number], rotation?: [number, number, number], scale?: [number, number, number]) =>
    solid.push({ geometry, color, position, rotation, scale, parent })
  const win = (geometry: THREE.BufferGeometry, x: number, y: number) =>
    windows.push({ geometry, position: [x, y, front + 0.03], parent })
  // the hijsbalk: a beam out over the street with a hook, for hauling
  // furniture up past stairs too steep to carry it
  const hoistingBeam = (y: number) => {
    add(box(0.14, 0.14, 0.9), WOOD, [0, y, front + 0.45])
    add(box(0.04, 0.26, 0.04), '#1c1c1c', [0, y - 0.2, front + 0.84])
  }

  // body (above the shopfront, if there is one), plinth and the string
  // course over the ground floor
  const base = h.shopBelow ? h.ground : 0
  add(box(w, H - base, d), h.wall, [0, (H + base) / 2, 0])
  if (!h.shopBelow) {
    add(box(w, 0.45, 0.08), PLINTH, [0, 0.225, front + 0.04])
    add(box(w, 0.14, 0.12), h.trim, [0, h.ground, front + 0.06])
  }

  // roofline
  if (h.gable === 'cornice') {
    add(box(w + 0.12, 0.42, 0.42), h.trim, [0, H + 0.21, front + 0.1])
    hoistingBeam(H - 0.35)
    // hipped roof behind the cornice, ridge along the street
    const roof = new THREE.Shape()
    // shape x runs back-to-front (it's turned to extrude along the row)
    roof.moveTo(-d / 2 + 0.3, 0)
    roof.lineTo(d / 2, 0)
    roof.lineTo(0, 2.2)
    roof.closePath()
    add(new THREE.ExtrudeGeometry(roof, { depth: w - 0.1, bevelEnabled: false }), h.roof, [-(w - 0.1) / 2, H + 0.3, 0], [0, Math.PI / 2, 0])
  } else {
    const { shape, height } = gableOutline(h.gable, w)
    add(box(w + 0.06, 0.18, 0.16), h.trim, [0, H - 0.06, front + 0.06])
    // thin front plate in the wall colour, with a larger copy in the
    // trim colour just behind it: reads as a white-edged gable
    add(new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false }), h.wall, [0, H, front - 0.5])
    add(new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false }), h.trim, [0, H, front - 0.62], undefined, [(w + 0.26) / w, (height + 0.14) / height, 1])
    // pitched roof behind, low enough to hide behind the gable
    const roof = gableOutline('point', w - 0.08)
    const roofScale = Math.min(1, (height * 0.85) / roof.height)
    add(new THREE.ExtrudeGeometry(roof.shape, { depth: d - 0.6, bevelEnabled: false }), h.roof, [0, H, -d / 2], undefined, [1, roofScale, 1])
    // attic window, and the hoisting beam over it
    const aw = Math.min(0.6, w * 0.18)
    const ay = H + Math.min(height * 0.42, 1.5)
    win(quad(aw, aw * 1.5, WINDOW_CELL.sash), 0, ay)
    add(box(aw + 0.12, 0.06, 0.12), h.trim, [0, ay - aw * 0.75 - 0.03, front + 0.06])
    hoistingBeam(Math.min(H + height - 0.45, ay + aw * 0.75 + 0.35))
  }

  // upper floors: an even grid of sash windows with sills (and white
  // lintels on brick fronts)
  const cols = w > 4 ? 3 : 2
  const winW = w > 4 ? 0.95 : 0.8
  const gap = (w - cols * winW) / (cols + 1)
  const shutterW = Math.min(winW * 0.42, (gap - 0.06) / 2)
  for (let s = 0; s < h.storeys; s++) {
    const top = s === h.storeys - 1
    const winH = top ? 1.45 : 1.7
    const cy = h.ground + s * STOREY_HEIGHT + STOREY_HEIGHT * 0.5
    const cell = top && h.archedTop ? WINDOW_CELL.arched : h.curtains && s === 0 ? WINDOW_CELL.curtained : WINDOW_CELL.sash
    for (let c = 0; c < cols; c++) {
      const x = -w / 2 + gap + winW / 2 + c * (winW + gap)
      win(quad(winW, winH, cell), x, cy)
      add(box(winW + 0.14, 0.07, 0.14), h.trim, [x, cy - winH / 2 - 0.035, front + 0.07])
      if (h.lintels && cell !== WINDOW_CELL.arched) {
        add(box(winW + 0.14, 0.12, 0.06), h.trim, [x, cy + winH / 2 + 0.08, front + 0.03])
      }
      if (h.shutters && s < 2 && shutterW > 0.2) {
        for (const side of [-1, 1]) {
          add(box(shutterW, winH, 0.05), h.shutters, [x + side * (winW / 2 + shutterW / 2 + 0.03), cy, front + 0.03])
        }
      }
      if (h.flowers && s === 0) {
        add(box(winW + 0.04, 0.2, 0.22), '#3b3428', [x, cy - winH / 2 + 0.1, front + 0.16])
        add(box(winW - 0.04, 0.14, 0.16), pick(FLOWERS, rand(c, s, h.z)), [x, cy - winH / 2 + 0.27, front + 0.16])
      }
    }
  }

  // shopfront awning: canvas stripes sloping out under the shop sign,
  // with a scalloped-looking valance of the same stripes
  if (h.awning) {
    const stripes = Math.max(6, Math.round(w / 0.45))
    const sw = w / stripes
    const reach = 1.3
    const drop = 0.45
    const slope = Math.atan2(drop, reach)
    const len = Math.hypot(reach, drop)
    for (let i = 0; i < stripes; i++) {
      const x = -w / 2 + sw * (i + 0.5)
      const color = h.awning[i % 2]!
      add(box(sw, 0.04, len), color, [x, 3.2 - drop / 2, front + reach / 2], [slope, 0, 0])
      add(box(sw, 0.28, 0.03), color, [x, 3.2 - drop - 0.14, front + reach])
    }
  }

  // ground floor: front door up a stone stoop, and a big window
  if (!h.redLight && !h.shopBelow) {
    const side = h.doorLeft ? -1 : 1
    const doorW = w > 4 ? 1.0 : 0.9
    const doorX = side * (w / 2 - 0.35 - doorW / 2)
    const doorBottom = 0.44
    add(box(doorW + 0.2, 2.75, 0.06), h.trim, [doorX, doorBottom + 1.375, front + 0.03])
    add(box(doorW, 2.15, 0.1), h.door, [doorX, doorBottom + 1.075, front + 0.05])
    win(quad(doorW, 0.42, WINDOW_CELL.ground), doorX, doorBottom + 2.15 + 0.26)
    add(box(doorW + 0.4, 0.22, 0.7), STONE, [doorX, 0.11, front + 0.35])
    add(box(doorW + 0.2, 0.22, 0.4), STONE, [doorX, 0.33, front + 0.2])

    const spare = w - 0.7 - doorW - 0.4
    const gw = Math.min(2.4, spare)
    const gx = -side * (w / 2 - 0.35 - gw / 2)
    win(quad(gw, 2.1, gw > 1.2 ? WINDOW_CELL.ground : WINDOW_CELL.sash), gx, 1.85)
    add(box(gw + 0.16, 0.08, 0.16), h.trim, [gx, 0.76, front + 0.08])
  }

  return { solid, windows }
}

export interface RowGeometry {
  /** Walls, gables, roofs and trim: vertex-coloured, one draw call. */
  solid: THREE.BufferGeometry
  /** Every window in the row: atlas-textured quads, one draw call. */
  windows: THREE.BufferGeometry
}

/** World transform of a house: body centred behind the facade line. */
export function houseMatrix(h: HouseSpec, frontX: number, facingY: number): THREE.Matrix4 {
  const bodyX = frontX - (HOUSE_DEPTH / 2) * Math.sin(facingY)
  const m = new THREE.Matrix4().makeRotationY(facingY).setPosition(bodyX, 0, h.z)
  if (h.lean !== 0) {
    // tip forward about the foot of the facade
    const front = HOUSE_DEPTH / 2
    m.multiply(new THREE.Matrix4().makeTranslation(0, 0, front))
      .multiply(new THREE.Matrix4().makeRotationX(h.lean))
      .multiply(new THREE.Matrix4().makeTranslation(0, 0, -front))
  }
  return m
}

/**
 * Bakes a whole row of houses into two meshes' worth of geometry. A row
 * used to be ~9 meshes per house; now it's two draw calls however
 * ornate the houses get.
 */
export function buildRow(specs: readonly HouseSpec[], frontX: number, facingY: number): RowGeometry {
  const solid: Part[] = []
  const windows: Part[] = []
  for (const h of specs) {
    const parts = houseParts(h, houseMatrix(h, frontX, facingY))
    solid.push(...parts.solid)
    windows.push(...parts.windows)
  }
  return { solid: mergeParts(solid), windows: mergeParts(windows) }
}
