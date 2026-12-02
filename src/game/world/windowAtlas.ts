import * as THREE from 'three'

/** Cells in the window atlas, left to right. */
export const WINDOW_CELL = {
  /** Sash window: white frame, glazing bars, dark glass with sky glint. */
  sash: 0,
  /** Same, with white net curtains across the lower half. */
  curtained: 1,
  /** Round-headed window; the corners outside the arch are cut out. */
  arched: 2,
  /** Wide ground-floor window: big panes under a transom. */
  ground: 3,
} as const
export type WindowCell = (typeof WINDOW_CELL)[keyof typeof WINDOW_CELL]

const CELLS = 4
const CELL_W = 128
const CELL_H = 256
/** Each cell is painted inset by this many px so mipmaps don't bleed
 * one window's frame into its neighbour's. */
const GUTTER = 4

const FRAME = '#f3f0e8'
const GLASS_TOP = '#8fa6b4'
const GLASS_BOTTOM = '#25313a'
const CURTAIN = '#e9e4d8'

function paintGlass(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const g = ctx.createLinearGradient(x, y, x, y + h)
  g.addColorStop(0, GLASS_TOP)
  g.addColorStop(0.45, '#4d6170')
  g.addColorStop(1, GLASS_BOTTOM)
  ctx.fillStyle = g
  ctx.fillRect(x, y, w, h)
  // a diagonal sky glint sells "glass" from across the street
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.fillStyle = 'rgba(255,255,255,0.16)'
  ctx.beginPath()
  ctx.moveTo(x + w * 0.15, y + h)
  ctx.lineTo(x + w * 0.55, y)
  ctx.lineTo(x + w * 0.8, y)
  ctx.lineTo(x + w * 0.4, y + h)
  ctx.fill()
  ctx.restore()
}

/** Frame, glass and glazing bars for one cell; `top` is where the
 * glass starts (below an arch, or the frame's top rail). */
function paintSash(ctx: CanvasRenderingContext2D, ox: number, curtained: boolean) {
  const x = ox + GUTTER
  const w = CELL_W - GUTTER * 2
  const y = GUTTER
  const h = CELL_H - GUTTER * 2
  const rail = 12
  ctx.fillStyle = FRAME
  ctx.fillRect(x, y, w, h)
  paintGlass(ctx, x + rail, y + rail, w - rail * 2, h - rail * 2)
  if (curtained) {
    ctx.fillStyle = CURTAIN
    ctx.fillRect(x + rail, y + h * 0.55, w - rail * 2, h * 0.45 - rail)
  }
  // glazing bars: a centre stile and two rails (six panes), with a
  // heavier meeting rail where the sashes overlap
  ctx.fillStyle = FRAME
  ctx.fillRect(x + w / 2 - 4, y, 8, h)
  ctx.fillRect(x, y + h * 0.27, w, 5)
  ctx.fillRect(x, y + h * 0.52 - 5, w, 10)
  ctx.fillRect(x, y + h * 0.76, w, 5)
}

function paintArched(ctx: CanvasRenderingContext2D, ox: number) {
  const x = ox + GUTTER
  const w = CELL_W - GUTTER * 2
  const y = GUTTER
  const h = CELL_H - GUTTER * 2
  const r = w / 2
  const rail = 12
  const archPath = (inset: number) => {
    ctx.beginPath()
    ctx.moveTo(x + inset, y + h - inset)
    ctx.lineTo(x + inset, y + r)
    ctx.arc(x + r, y + r, r - inset, Math.PI, 0)
    ctx.lineTo(x + w - inset, y + h - inset)
    ctx.closePath()
  }
  ctx.fillStyle = FRAME
  archPath(0)
  ctx.fill()
  ctx.save()
  archPath(rail)
  ctx.clip()
  paintGlass(ctx, x, y, w, h)
  ctx.restore()
  ctx.fillStyle = FRAME
  ctx.fillRect(x + w / 2 - 4, y, 8, h)
  ctx.fillRect(x, y + r, w, 6)
  ctx.fillRect(x, y + h * 0.62 - 5, w, 10)
}

function paintGround(ctx: CanvasRenderingContext2D, ox: number) {
  const x = ox + GUTTER
  const w = CELL_W - GUTTER * 2
  const y = GUTTER
  const h = CELL_H - GUTTER * 2
  const rail = 10
  ctx.fillStyle = FRAME
  ctx.fillRect(x, y, w, h)
  paintGlass(ctx, x + rail, y + rail, w - rail * 2, h - rail * 2)
  // transom light over two tall panes
  ctx.fillStyle = FRAME
  ctx.fillRect(x, y + h * 0.24, w, 8)
  ctx.fillRect(x + w / 2 - 4, y, 8, h)
}

let atlas: THREE.CanvasTexture | null = null

/**
 * Every canal-house window shares this one small painted texture, so a
 * whole row of windows is a single draw call of plain quads: frames and
 * glazing bars cost texels, not triangles. Painted once, on first use
 * (client-only: needs a canvas).
 */
export function getWindowAtlas(): THREE.CanvasTexture {
  if (atlas) return atlas
  const canvas = document.createElement('canvas')
  canvas.width = CELL_W * CELLS
  canvas.height = CELL_H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('windowAtlas: 2D canvas unavailable')
  paintSash(ctx, CELL_W * WINDOW_CELL.sash, false)
  paintSash(ctx, CELL_W * WINDOW_CELL.curtained, true)
  paintArched(ctx, CELL_W * WINDOW_CELL.arched)
  paintGround(ctx, CELL_W * WINDOW_CELL.ground)
  atlas = new THREE.CanvasTexture(canvas)
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.anisotropy = 4
  return atlas
}

/**
 * Points a quad's 0..1 UVs at one atlas cell. Mutates and returns the
 * geometry, so it chains straight into a merge part.
 */
export function inCell<G extends THREE.BufferGeometry>(geometry: G, cell: WindowCell): G {
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, (cell + uv.getX(i)) / CELLS)
  }
  uv.needsUpdate = true
  return geometry
}
