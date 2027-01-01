/* ------------------------------------------------------------------
   Digital Forge — transparent floating plexus bishop (HTML5 canvas)

   One lightweight <canvas> replaces the old hundreds-of-SVG-nodes DOM:

     - Single Canvas2D renderer: all drawing happens in <1 ms/frame of
       math through the canvas API — no per-element attribute writes,
       no per-frame string building.
     - devicePixelRatio scaling, capped at 2 (mobile GPU safety).
     - One rAF loop, gated by an IntersectionObserver — fully pauses
       whenever the bishop is off-screen.
     - ALL per-frame buffers are pre-allocated once (typed arrays,
       persistent Seg/Dot objects) — the rotation loop performs ZERO
       allocations, so no garbage-collection pauses cause stutter.
     - Rotation: constant angular velocity `dt * 0.45` rad/s with
       clamped deltaTime (never jumps or stutters, any frame rate).
     - Silky particle assembly: exponential damping toward target
       progress (frame-rate independent), per-particle staggered spiral
       trajectories with subtle organic drift.
     - True particle-conservation: every vertex of the bishop lives in
       a wide airy cloud at 0% scroll and settles into its 3D wireframe.

   Camera: CAM_YAW 33° turntable, pitch 14° (front ring curves dip
   slightly downward — the base rests flat on the floor ring).
   Transparent background, emerald/slate palette kept.
------------------------------------------------------------------ */
import { useEffect, useMemo, useRef } from 'react'
import { useReducedMotion, type MotionValue } from 'framer-motion'
import { getForgeMesh, rand, type Mesh } from './forge-mesh'

/* ---------- logical canvas space (matches the mesh's projection space) ---------- */

/**
 * Displayed logical space inside a viewport. The mesh projects into a stable
 * logical space (origin OX/OY at mesh centre x=210); the viewport only
 * decides how much of that space the canvas is framed around.
 * A larger/tighter viewport makes the bishop fill more of the box —
 * phones use the tight frame so the crown and base both sit close to the edges.
 */
export interface ForgeViewport {
  /** viewport logical width (box content span) */
  w: number
  /** viewport logical height */
  h: number
  /** viewport logical x origin (top-left corner of the frame) */
  x0: number
  /** viewport logical y origin (top-left corner of the frame) */
  y0: number
  /** projection origin (mesh centre x + vertical origin) */
  ox: number
  oy: number
  scale: number
}

/* full-frame view (desktop + SSR default) */
const DISPLAY_W = 420
const DISPLAY_H = 560
export const DEFAULT_VIEWPORT: ForgeViewport = {
  w: DISPLAY_W,
  h: DISPLAY_H,
  x0: 0,
  y0: 0,
  ox: 210,
  oy: 88,
  scale: 0.78,
}

/* tight frame — the bishop's actual bounds, so both crown and base
   fill the canvas with a small margin around the drawing */
export const TIGHT_VIEWPORT: ForgeViewport = {
  w: 348,
  h: 480,
  x0: 36,
  y0: 71,
  ox: 210,
  oy: 88,
  scale: 0.78,
}

/* ---------- camera ---------- */
const CAM_YAW = 33 * (Math.PI / 180)
const CAM_PITCH = 14 * (Math.PI / 180)
const COS_PITCH = Math.cos(CAM_PITCH)
const SIN_PITCH = Math.sin(CAM_PITCH)
const TWO_PI = Math.PI * 2

/* ---------- motion tuning (per-frame rule at 60 fps) ---------- */
const ROTATION_RAD_PER_SEC = 0.45
const PROGRESS_DAMP = 0.03

/* ---------- colors (high-contrast on white) ---------- */
/**
 * Route-scoped filter palettes. The renderer reads the *active* palette
 * through a ref each frame — switching palette updates these color inputs
 * in place; the prepared mesh, particle buffers and rAF loop are never
 * recreated and the geometry/motion tuning above is untouched.
 */
export type ForgeThemeKey = 'all' | 'business' | 'personal' | 'automation'

export interface ForgePalette {
  /** deep/front lines + settled front vertices */
  deep: string
  /** halo/floor glow + settled front outline */
  accent: string
  /** dark/back lines + settled back vertices */
  dark: string
  /** subtle sub-lines */
  sub: string
  /** "r,g,b" triplet for rgba() glows */
  glowRgb: string
  /** unsettled cloud-particle fills (weighted, mostly deep/accent) */
  cloud: string[]
}

export const FORGE_PALETTES: Record<ForgeThemeKey, ForgePalette> = {
  // signature emerald + dark forest-charcoal (existing look)
  all: {
    deep: '#059669',
    accent: '#10b981',
    dark: '#0f172a',
    sub: '#64748b',
    glowRgb: '16,185,129',
    cloud: ['#059669', '#059669', '#059669', '#10b981', '#10b981', '#0f172a'],
  },
  // deep emerald-teal + slate-green
  business: {
    deep: '#0f766e',
    accent: '#0d9488',
    dark: '#33544d',
    sub: '#647c75',
    glowRgb: '13,148,136',
    cloud: ['#0f766e', '#0f766e', '#0f766e', '#0d9488', '#0d9488', '#33544d'],
  },
  // soft mint + cyan-teal
  personal: {
    deep: '#0891b2',
    accent: '#34d399',
    dark: '#155e75',
    sub: '#6d9aa5',
    glowRgb: '45,212,191',
    cloud: ['#0891b2', '#0891b2', '#0891b2', '#34d399', '#34d399', '#155e75'],
  },
  // bright cyber-emerald + lime on dark tech
  automation: {
    deep: '#00a86b',
    accent: '#84cc16',
    dark: '#052e1b',
    sub: '#4d7c6f',
    glowRgb: '132,204,22',
    cloud: ['#00a86b', '#00a86b', '#00a86b', '#84cc16', '#84cc16', '#052e1b'],
  },
}

const DEFAULT_PALETTE = FORGE_PALETTES.all

/* ---------- easing ---------- */
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t)

function nodeGlobal(node: { stage: number; start: number; end: number }) {
  const base = (node.stage - 1) / 5
  return {
    start: base + (0.04 + node.start * 0.80) / 5,
    end: base + (0.04 + node.end * 0.80) / 5,
  }
}

/* ---------- geometry buffers (allocated ONCE — never in the loop) ---------- */

const MAX_SEG_SEGS_PER_RING = 64   // mitre: 22 arcs × 2 halves = 44 worst-case
const MAX_SEG_SEGS_PER_BAND = 48   // struts ≤ 24 × 2 halves = 48 worst-case
const MAX_SUB_SEGS_PER_BAND = 32   // ≤ 12 diagonals × 2 halves = 24 worst-case

interface Seg { x1: number; y1: number; x2: number; y2: number }

function makeSegPool(max: number): Seg[] {
  const arr: Seg[] = new Array(max)
  for (let i = 0; i < max; i++) arr[i] = { x1: 0, y1: 0, x2: 0, y2: 0 }
  return arr
}

export interface DotRender {
  cx: number
  cy: number
  r: number
  opacity: number
  front: boolean
  t: number
  fill: string
  stage: number
}

/* shared singleton — the hero particle layer reads the same projections/settle state */
let MESH_PREP: Prepared | null = null
export function getForgePrepared(): Prepared {
  if (!MESH_PREP) MESH_PREP = prepare(getForgeMesh())
  return MESH_PREP
}

export interface RingState {
  ids: number[]
  arcs: [number, number][]
  fSegs: Seg[]
  bSegs: Seg[]
  fCount: number
  bCount: number
  alpha: number
}

export interface BandState {
  bottomIds: number[]
  topIds: number[]
  subs: number[]
  fSegs: Seg[]
  bSegs: Seg[]
  sfSegs: Seg[]
  sbSegs: Seg[]
  fCount: number
  bCount: number
  sfCount: number
  sbCount: number
  alpha: number
}

interface PreparedNode {
  id: number
  vx: number
  vy: number
  vz: number
  stage: number
  group: number
  globalStart: number
  globalEnd: number
  cloudX: number
  cloudY: number
  cloudR: number
  phase: number
  driftPhase: number
  spin: number
  /** index into the active palette's cloud fills — resolved per frame, so a
      palette switch never needs the prepared buffers rebuilt */
  cloudIndex: number
}

export interface Prepared {
  nodes: PreparedNode[]
  rings: RingState[]
  bands: BandState[]
  dots: DotRender[]
  /* halo buffers */
  haloCount: number
  haloAlpha: number
  haloX: Float32Array
  haloY: Float32Array
  /* slit-edge crease buffers (mitre) */
  edgeFCount: number
  edgeBCount: number
  edgesF: Seg[]
  edgesB: Seg[]
  /* per-frame projection scratch (reused, never allocated) */
  sx: Float64Array
  sy: Float64Array
  sd: Float64Array
  ts: Float32Array
  floorAlpha: number
  edgesAlpha: number
}

const CLOUD_FILLS_COUNT = 6 // every palette cloud array has 6 weighted slots

const MAX_EDGE_SEGS = 16

export function prepare(mesh: Mesh): Prepared {
  const nodes: PreparedNode[] = mesh.nodes.map((node) => {
    const g = nodeGlobal(node)
    const cloudX = 22 + rand(node.id, 7) * 376
    const cloudY = 24 + rand(node.id, 13) * 310
    const phase = rand(node.id, 17) * TWO_PI
    const driftPhase = rand(node.id, 41) * TWO_PI
    const cloudR = 2.5 + rand(node.id, 9) * 1.3
    const spin = 1.0 + rand(node.id, 11) * 0.9        // spiral turns as the particle descends
    const cloudIndex = Math.floor(rand(node.id, 23) * CLOUD_FILLS_COUNT)
    return {
      id: node.id,
      vx: node.vx,
      vy: node.vy,
      vz: node.vz,
      stage: node.stage,
      group: node.group,
      globalStart: g.start,
      globalEnd: g.end,
      cloudX,
      cloudY,
      cloudR,
      phase,
      driftPhase,
      spin,
      cloudIndex,
    }
  })

  const n = nodes.length

  const rings: RingState[] = mesh.rings.map((r) => ({
    ids: r.ids,
    arcs: r.arcs,
    fSegs: makeSegPool(MAX_SEG_SEGS_PER_RING),
    bSegs: makeSegPool(MAX_SEG_SEGS_PER_RING),
    fCount: 0,
    bCount: 0,
    alpha: 0,
  }))

  const bands: BandState[] = mesh.bands.map((b) => ({
    bottomIds: b.bottomIds,
    topIds: b.topIds,
    subs: b.subs,
    fSegs: makeSegPool(MAX_SEG_SEGS_PER_BAND),
    bSegs: makeSegPool(MAX_SEG_SEGS_PER_BAND),
    sfSegs: makeSegPool(MAX_SUB_SEGS_PER_BAND),
    sbSegs: makeSegPool(MAX_SUB_SEGS_PER_BAND),
    fCount: 0,
    bCount: 0,
    sfCount: 0,
    sbCount: 0,
    alpha: 0,
  }))

  const dots: DotRender[] = new Array(n)
  for (let i = 0; i < n; i++) {
    dots[i] = { cx: 0, cy: 0, r: 0, opacity: 0, front: false, t: 0, fill: DEFAULT_PALETTE.cloud[nodes[i].cloudIndex], stage: nodes[i].stage }
  }

  const haloX = new Float32Array(n)
  const haloY = new Float32Array(n)

  return {
    nodes,
    rings,
    bands,
    dots,
    haloCount: 0,
    haloAlpha: 0,
    haloX,
    haloY,
    edgeFCount: 0,
    edgeBCount: 0,
    edgesF: makeSegPool(MAX_EDGE_SEGS),
    edgesB: makeSegPool(MAX_EDGE_SEGS),
    sx: new Float64Array(n),
    sy: new Float64Array(n),
    sd: new Float64Array(n),
    ts: new Float32Array(n),
    floorAlpha: 0,
    edgesAlpha: 0,
  }
}

/* ---------- frame geometry (pre-allocated, zero per-frame allocation) ---------- */

export interface SegOut {
  f: [number, number, number, number]
  b: [number, number, number, number]
  hasF: boolean
  hasB: boolean
}

/* single reused scratch — never allocated inside the rAF loop */
const SEG_OUT: SegOut = { f: [0, 0, 0, 0], b: [0, 0, 0, 0], hasF: false, hasB: false }

function segSplit(
  sx: number, sy: number, az: number,
  bx: number, by: number, bz: number,
): SegOut {
  if (az > 0 && bz > 0) {
    SEG_OUT.f[0] = sx; SEG_OUT.f[1] = sy; SEG_OUT.f[2] = bx; SEG_OUT.f[3] = by
    SEG_OUT.hasF = true
    SEG_OUT.hasB = false
    return SEG_OUT
  }
  if (az <= 0 && bz <= 0) {
    SEG_OUT.b[0] = sx; SEG_OUT.b[1] = sy; SEG_OUT.b[2] = bx; SEG_OUT.b[3] = by
    SEG_OUT.hasF = false
    SEG_OUT.hasB = true
    return SEG_OUT
  }
  const t = az / (az - bz)
  const cx = sx + t * (bx - sx)
  const cy = sy + t * (by - sy)
  if (az > 0) {
    SEG_OUT.f[0] = sx; SEG_OUT.f[1] = sy; SEG_OUT.f[2] = cx; SEG_OUT.f[3] = cy
    SEG_OUT.b[0] = cx; SEG_OUT.b[1] = cy; SEG_OUT.b[2] = bx; SEG_OUT.b[3] = by
  } else {
    SEG_OUT.f[0] = bx; SEG_OUT.f[1] = by; SEG_OUT.f[2] = cx; SEG_OUT.f[3] = cy
    SEG_OUT.b[0] = sx; SEG_OUT.b[1] = sy; SEG_OUT.b[2] = cx; SEG_OUT.b[3] = cy
  }
  SEG_OUT.hasF = true
  SEG_OUT.hasB = true
  return SEG_OUT
}

/**
 * One full frame of the bishop: projection + particle positions.
 * @param progress  assembly progress (0 → 1)
 * @param yaw       camera YAW in radians (slow turntable spin)
 * @param time      animation time in ms (ambient cloud wobble)
 */
export function computeFrame(
  prepared: Prepared,
  progress: number,
  yaw: number,
  time = 0,
  vp: ForgeViewport = DEFAULT_VIEWPORT,
  palette: ForgePalette = DEFAULT_PALETTE,
): Prepared {
  const cosY = Math.cos(yaw)
  const sinY = Math.sin(yaw)
  const ox = vp.ox
  const oy = vp.oy
  const sc = vp.scale
  const nodes = prepared.nodes
  const n = nodes.length
  const sx = prepared.sx
  const sy = prepared.sy
  const sd = prepared.sd
  const ts = prepared.ts
  const wob = time / 1000

  for (let i = 0; i < n; i++) {
    const nd = nodes[i]
    const x1 = nd.vx * cosY + nd.vz * sinY
    const z1 = -nd.vx * sinY + nd.vz * cosY
    sx[i] = ox + x1 * sc
    sy[i] = oy + (nd.vy * COS_PITCH + z1 * SIN_PITCH) * sc
    sd[i] = z1
    const dur = Math.max(0.001, nd.globalEnd - nd.globalStart)
    ts[i] = easeInOut(clamp01((progress - nd.globalStart) / dur))
  }

  /* halos — front nodes nearly settled */
  let haloCount = 0
  let arrivalSum = 0
  for (let i = 0; i < n; i++) {
    if (sd[i] > 0 && ts[i] > 0.5) {
      prepared.haloX[haloCount] = sx[i]
      prepared.haloY[haloCount] = sy[i]
      haloCount++
    }
    arrivalSum += ts[i]
  }
  prepared.haloCount = haloCount
  prepared.haloAlpha = 0.19 * clamp01((arrivalSum / n) * 1.6)

  /* rings */
  for (const ring of prepared.rings) {
    let fCount = 0
    let bCount = 0
    for (const [ai, bi] of ring.arcs) {
      const aId = ring.ids[ai]
      const bId = ring.ids[bi]
      const s = segSplit(sx[aId], sy[aId], sd[aId], sx[bId], sy[bId], sd[bId])
      if (s.hasF && fCount < ring.fSegs.length) {
        const F = ring.fSegs[fCount++]
        F.x1 = s.f[0]; F.y1 = s.f[1]; F.x2 = s.f[2]; F.y2 = s.f[3]
      }
      if (s.hasB && bCount < ring.bSegs.length) {
        const B = ring.bSegs[bCount++]
        B.x1 = s.b[0]; B.y1 = s.b[1]; B.x2 = s.b[2]; B.y2 = s.b[3]
      }
    }
    ring.fCount = fCount
    ring.bCount = bCount

    let minTs = 2
    for (const id of ring.ids) if (ts[id] < minTs) minTs = ts[id]
    ring.alpha = clamp01(((minTs) - 0.42) / 0.58)
  }

  /* bands */
  let edgeFCount = 0
  let edgeBCount = 0
  let edgesAlpha = 0
  for (const band of prepared.bands) {
    let fCount = 0
    let bCount = 0
    let sfCount = 0
    let sbCount = 0
    const m = Math.min(band.bottomIds.length, band.topIds.length)
    for (let j = 0; j < m; j++) {
      const a = band.bottomIds[j]
      const c = band.topIds[j]
      const s = segSplit(sx[a], sy[a], sd[a], sx[c], sy[c], sd[c])
      if (s.hasF && fCount < band.fSegs.length) {
        const F = band.fSegs[fCount++]
        F.x1 = s.f[0]; F.y1 = s.f[1]; F.x2 = s.f[2]; F.y2 = s.f[3]
      }
      if (s.hasB && bCount < band.bSegs.length) {
        const B = band.bSegs[bCount++]
        B.x1 = s.b[0]; B.y1 = s.b[1]; B.x2 = s.b[2]; B.y2 = s.b[3]
      }
    }
    for (let j = 0; j < band.subs.length; j += 2) {
      const a = band.subs[j]
      const c = band.subs[j + 1]
      const s = segSplit(sx[a], sy[a], sd[a], sx[c], sy[c], sd[c])
      if (s.hasF && sfCount < band.sfSegs.length) {
        const F = band.sfSegs[sfCount++]
        F.x1 = s.f[0]; F.y1 = s.f[1]; F.x2 = s.f[2]; F.y2 = s.f[3]
      }
      if (s.hasB && sbCount < band.sbSegs.length) {
        const B = band.sbSegs[sbCount++]
        B.x1 = s.b[0]; B.y1 = s.b[1]; B.x2 = s.b[2]; B.y2 = s.b[3]
      }
    }
    let minTs = 2
    for (const id of band.bottomIds) if (ts[id] < minTs) minTs = ts[id]
    for (const id of band.topIds) if (ts[id] < minTs) minTs = ts[id]
    band.alpha = clamp01((minTs - 0.42) / 0.58)
    band.fCount = fCount
    band.bCount = bCount
    band.sfCount = sfCount
    band.sbCount = sbCount

    // slit-edge creases — crisp dark slate creases at the two boundaries of the mitre notch
    if (m === 24) {
      for (const j of [0, m - 1]) {
        const a = band.bottomIds[j]
        const cc = band.topIds[j]
        const s2 = segSplit(sx[a], sy[a], sd[a], sx[cc], sy[cc], sd[cc])
        if (s2.hasF && edgeFCount < prepared.edgesF.length) {
          const F = prepared.edgesF[edgeFCount++]
          F.x1 = s2.f[0]; F.y1 = s2.f[1]; F.x2 = s2.f[2]; F.y2 = s2.f[3]
        }
        if (s2.hasB && edgeBCount < prepared.edgesB.length) {
          const B = prepared.edgesB[edgeBCount++]
          B.x1 = s2.b[0]; B.y1 = s2.b[1]; B.x2 = s2.b[2]; B.y2 = s2.b[3]
        }
      }
      edgesAlpha = Math.max(edgesAlpha, band.alpha)
    }
  }
  prepared.edgeFCount = edgeFCount
  prepared.edgeBCount = edgeBCount
  prepared.edgesAlpha = edgesAlpha

  /* dots — cloud position → settled vertex, spiral trajectories */
  const dots = prepared.dots
  for (let i = 0; i < n; i++) {
    const nd = nodes[i]
    const t = ts[i]
    const inv = 1 - t
    const front = sd[i] > 0
    const spiralAng = nd.phase + inv * nd.spin * TWO_PI
    const spiralMag = 10 * inv * inv
    const driftX = Math.sin(wob * 0.9 + nd.phase) * 3.0 * inv
    const driftY = Math.cos(wob * 0.7 + nd.driftPhase) * 2.4 * inv
    const px = nd.cloudX + (sx[i] - nd.cloudX) * t + Math.cos(spiralAng) * spiralMag + driftX
    const py = nd.cloudY + (sy[i] - nd.cloudY) * t + Math.sin(spiralAng) * spiralMag + driftY
    const settledR = front ? 2.6 : 1.2
    const r = nd.cloudR * inv + settledR * t
    const settledOp = front ? 0.95 : 0.33
    const opacity = 0.85 * inv + settledOp * t
    const settled = t > 0.75
    const d = dots[i]
    d.cx = px
    d.cy = py
    d.r = Math.max(0.4, r)
    d.opacity = Math.max(0.25, opacity)
    d.front = front
    d.t = t
    d.fill = settled ? (front ? palette.deep : palette.dark) : palette.cloud[nd.cloudIndex] ?? palette.accent
    d.stage = nd.stage
  }

  /* floor fade-in */
  prepared.floorAlpha = 0.35 + 0.45 * progress

  return prepared
}

/* ---------- canvas drawing ---------- */

function strokeSegs(ctx: CanvasRenderingContext2D, segs: Seg[], count: number) {
  ctx.beginPath()
  for (let i = 0; i < count; i++) {
    const s = segs[i]
    ctx.moveTo(s.x1, s.y1)
    ctx.lineTo(s.x2, s.y2)
  }
  ctx.stroke()
}

export function drawFrame(ctx: CanvasRenderingContext2D, prepared: Prepared, vp: ForgeViewport = DEFAULT_VIEWPORT, palette: ForgePalette = DEFAULT_PALETTE) {
  ctx.clearRect(vp.x0 - 4, vp.y0 - 4, vp.w + 8, vp.h + 8)

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // floor — concentric perspective rings (grounded, subtle)
  ctx.save()
  ctx.translate(vp.ox, 524)
  ctx.scale(1, 19 / 150)
  const floorGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, 150)
  floorGrad.addColorStop(0, `rgba(${palette.glowRgb},0.32)`)
  floorGrad.addColorStop(0.6, `rgba(${palette.glowRgb},0.12)`)
  floorGrad.addColorStop(1, `rgba(${palette.glowRgb},0)`)
  ctx.globalAlpha = prepared.floorAlpha
  ctx.fillStyle = floorGrad
  ctx.beginPath()
  ctx.arc(0, 0, 150, 0, TWO_PI)
  ctx.fill()
  ctx.restore()
  ctx.globalAlpha = prepared.floorAlpha * 0.32
  ctx.strokeStyle = palette.accent
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.ellipse(vp.ox, 524, 150, 19, 0, 0, TWO_PI)
  ctx.stroke()
  ctx.globalAlpha = prepared.floorAlpha * 0.2
  ctx.strokeStyle = palette.deep
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.ellipse(vp.ox, 524, 102, 12.5, 0, 0, TWO_PI)
  ctx.stroke()
  ctx.globalAlpha = prepared.floorAlpha * 0.16
  ctx.strokeStyle = palette.dark
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.ellipse(vp.ox, 524, 58, 7, 0, 0, TWO_PI)
  ctx.stroke()

  // back hemisphere — ghostly translucent lines
  ctx.strokeStyle = palette.dark
  ctx.lineWidth = 0.7
  for (const b of prepared.bands) {
    ctx.globalAlpha = b.alpha * 0.16
    strokeSegs(ctx, b.bSegs, b.bCount)
  }
  ctx.lineWidth = 0.6
  for (const b of prepared.bands) {
    ctx.globalAlpha = b.alpha * 0.12
    strokeSegs(ctx, b.sbSegs, b.sbCount)
  }
  ctx.lineWidth = 0.7
  for (const r of prepared.rings) {
    ctx.globalAlpha = r.alpha * 0.16
    strokeSegs(ctx, r.bSegs, r.bCount)
  }

  // mint halo behind nearly-settled front vertices
  if (prepared.haloCount > 0) {
    ctx.fillStyle = palette.accent
    ctx.globalAlpha = prepared.haloAlpha
    ctx.beginPath()
    for (let i = 0; i < prepared.haloCount; i++) {
      const x = prepared.haloX[i]
      const y = prepared.haloY[i]
      ctx.moveTo(x - 4.2, y)
      ctx.arc(x, y, 4.2, 0, TWO_PI)
    }
    ctx.fill()
  }

  // front hemisphere — crisp dark slate + deep emerald
  ctx.strokeStyle = palette.deep
  ctx.lineWidth = 1.2
  for (const r of prepared.rings) {
    if (r.alpha <= 0.002 || r.fCount === 0) continue
    ctx.globalAlpha = r.alpha
    strokeSegs(ctx, r.fSegs, r.fCount)
  }
  ctx.strokeStyle = palette.dark
  ctx.lineWidth = 1.2
  for (const b of prepared.bands) {
    if (b.alpha <= 0.002 || b.fCount === 0) continue
    ctx.globalAlpha = b.alpha
    strokeSegs(ctx, b.fSegs, b.fCount)
  }
  ctx.strokeStyle = palette.sub
  ctx.lineWidth = 0.75
  for (const b of prepared.bands) {
    if (b.alpha <= 0.002 || b.sfCount === 0) continue
    ctx.globalAlpha = b.alpha * 0.55
    strokeSegs(ctx, b.sfSegs, b.sfCount)
  }

  // slit edges — crisp dark slate creases tracing the notch (front & faint back)
  if (prepared.edgeFCount > 0 && prepared.edgesAlpha > 0.002) {
    ctx.strokeStyle = palette.dark
    ctx.lineWidth = 1.8
    ctx.globalAlpha = prepared.edgesAlpha * 0.95
    strokeSegs(ctx, prepared.edgesF, prepared.edgeFCount)
    ctx.lineWidth = 1.3
    ctx.globalAlpha = prepared.edgesAlpha * 0.5
    strokeSegs(ctx, prepared.edgesB, prepared.edgeBCount)
  }

  // vertex particles — cloud → settled 3D positions
  for (let i = 0; i < prepared.dots.length; i++) {
    const d = prepared.dots[i]
    // base (stage 1) particles are owned by the hero particle layer — they
    // take over visually once the base settles; skip clouds until then
    if (d.stage === 1 && d.t < 0.75) continue
    if (d.t < 0.03) continue
    const settled = d.t > 0.75
    ctx.globalAlpha = d.opacity
    ctx.fillStyle = d.fill
    ctx.beginPath()
    ctx.arc(d.cx, d.cy, d.r, 0, TWO_PI)
    ctx.fill()
    if (settled && d.front) {
      ctx.strokeStyle = palette.accent
      ctx.lineWidth = 1.1
      ctx.stroke()
    }
  }

  ctx.globalAlpha = 1
}

/* ---------- palette interpolation (colors only; motion untouched) ---------- */

type Rgb = [number, number, number]
interface RgbPalette { deep: Rgb; accent: Rgb; dark: Rgb; sub: Rgb; glowRgb: Rgb; cloud: Rgb[] }

function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
function rgbCss(c: Rgb): string {
  return `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`
}
function paletteToRgb(p: ForgePalette): RgbPalette {
  const triple = p.glowRgb.split(',').map(Number) as unknown as Rgb
  return {
    deep: hexToRgb(p.deep),
    accent: hexToRgb(p.accent),
    dark: hexToRgb(p.dark),
    sub: hexToRgb(p.sub),
    glowRgb: [triple[0] || 0, triple[1] || 0, triple[2] || 0],
    cloud: p.cloud.map(hexToRgb),
  }
}
function cloneRgbPalette(p: RgbPalette): RgbPalette {
  const c = (v: Rgb): Rgb => [v[0], v[1], v[2]]
  return { deep: c(p.deep), accent: c(p.accent), dark: c(p.dark), sub: c(p.sub), glowRgb: c(p.glowRgb), cloud: p.cloud.map(c) }
}
function lerpRgb(a: Rgb, b: Rgb, k: number): Rgb {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
}
function lerpPalette(a: RgbPalette, b: RgbPalette, k: number): RgbPalette {
  return {
    deep: lerpRgb(a.deep, b.deep, k),
    accent: lerpRgb(a.accent, b.accent, k),
    dark: lerpRgb(a.dark, b.dark, k),
    sub: lerpRgb(a.sub, b.sub, k),
    glowRgb: lerpRgb(a.glowRgb, b.glowRgb, k),
    cloud: a.cloud.map((c, i) => lerpRgb(c, b.cloud[i] ?? b.accent, k)),
  }
}
const PALETTE_TRANSITION_MS = 550

/* ==================================================================
   BishopAssembly — the whole piece, one <canvas> instance
   ================================================================== */

export function BishopAssembly({
  progress,
  ariaLabel,
  canvasRef: outerCanvasRef,
  viewport = DEFAULT_VIEWPORT,
  palette = DEFAULT_PALETTE,
}: {
  progress: MotionValue<number>
  ariaLabel: string
  canvasRef?: React.RefObject<HTMLCanvasElement | null>
  /** tight logical frame to crop/scale the drawing into — desktop default. */
  viewport?: ForgeViewport
  /** active filter palette — colors cross-fade in place; the prepared mesh,
      particle buffers and rAF loop are never recreated on palette change. */
  palette?: ForgePalette
}) {
  const reduced = useReducedMotion()
  const internalCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const canvasRef = outerCanvasRef ?? internalCanvasRef
  const rotationRef = useRef(CAM_YAW)
  const smoothProgressRef = useRef(0)
  const lastTimeRef = useRef(0)
  const rafRef = useRef<number | null>(null)
  const isInViewRef = useRef(true)
  const reducedRef = useRef(false)
  /* palette cross-fade state — refs only, so a palette change never
     re-runs the mount effect below or recreates the scene */
  const displayPaletteRef = useRef<ForgePalette>({
    deep: palette.deep, accent: palette.accent, dark: palette.dark, sub: palette.sub,
    glowRgb: palette.glowRgb, cloud: [...palette.cloud],
  })
  const currentRgbRef = useRef<RgbPalette>(paletteToRgb(palette))
  const paletteAnimRef = useRef<{ from: RgbPalette; to: RgbPalette; start: number } | null>(null)
  const drawNowRef = useRef<(() => void) | null>(null)
  const writeDisplayPalette = (c: RgbPalette) => {
    const d = displayPaletteRef.current
    d.deep = rgbCss(c.deep)
    d.accent = rgbCss(c.accent)
    d.dark = rgbCss(c.dark)
    d.sub = rgbCss(c.sub)
    d.glowRgb = `${Math.round(c.glowRgb[0])},${Math.round(c.glowRgb[1])},${Math.round(c.glowRgb[2])}`
    d.cloud = c.cloud.map(rgbCss)
  }

  const mesh = useMemo(() => getForgeMesh(), [])
  const prepared = useMemo(() => prepare(mesh), [mesh])

  reducedRef.current = !!reduced

  /* palette switch: start a colors-only cross-fade (the running rAF loop
     picks it up next frame); reduced motion snaps + redraws once */
  useEffect(() => {
    paletteAnimRef.current = {
      from: cloneRgbPalette(currentRgbRef.current),
      to: paletteToRgb(palette),
      start: performance.now(),
    }
    if (reducedRef.current) {
      currentRgbRef.current = paletteToRgb(palette)
      paletteAnimRef.current = null
      writeDisplayPalette(currentRgbRef.current)
      drawNowRef.current?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [palette])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    let disposed = false
    let rafId: number | null = null
    let isInView = true
    let resizeObserver: ResizeObserver | null = null
    let intersectionObserver: IntersectionObserver | null = null

    const fit = () => {
      const cssW = canvas.clientWidth
      const cssH = canvas.clientHeight
      if (cssW < 2 || cssH < 2) return false
      const scale = Math.min(cssW / viewport.w, cssH / viewport.h)
      const offX = (cssW - viewport.w * scale) / 2 - viewport.x0 * scale
      const offY = (cssH - viewport.h * scale) / 2 - viewport.y0 * scale
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.max(1, Math.round(cssW * dpr))
      canvas.height = Math.max(1, Math.round(cssH * dpr))
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY)
      return true
    }

    const drawNow = () => {
      if (!fit()) return
      const anim = paletteAnimRef.current
      if (anim) {
        const kRaw = clamp01((performance.now() - anim.start) / PALETTE_TRANSITION_MS)
        currentRgbRef.current = lerpPalette(anim.from, anim.to, easeInOut(kRaw))
        writeDisplayPalette(currentRgbRef.current)
        if (kRaw >= 1) paletteAnimRef.current = null
      }
      const activePalette = displayPaletteRef.current
      computeFrame(prepared, smoothProgressRef.current, rotationRef.current, performance.now(), viewport, activePalette)
      drawFrame(ctx, prepared, viewport, activePalette)
    }
    drawNowRef.current = drawNow

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId)
        rafId = null
      }
    }

    const tick = (now: number) => {
      rafId = null
      const last = lastTimeRef.current || now
      const dt = Math.min((now - last) / 1000, 0.05)
      lastTimeRef.current = now

      if (isInView && !document.hidden) {
        // exponential damping toward the target (frame-rate independent)
        const target = reducedRef.current ? 1 : progress.get()
        const ratio = Math.min(1, Math.max(0, dt * 60))
        const dampFactor = 1 - Math.pow(1 - PROGRESS_DAMP, ratio)
        const cur = smoothProgressRef.current
        const next = cur + (target - cur) * dampFactor
        smoothProgressRef.current = Math.abs(target - next) < 0.0005 ? target : next

        // constant angular velocity — silky-smooth at any frame rate
        rotationRef.current += dt * ROTATION_RAD_PER_SEC

        drawNow()

        if (!reducedRef.current) rafId = requestAnimationFrame(tick)
      }
    }

    const ensureLoop = () => {
      if (disposed) return
      if (rafId === null && !reducedRef.current) {
        lastTimeRef.current = 0
        rafId = requestAnimationFrame(tick)
      }
    }

    // reduced motion: one static, fully-assembled frame
    if (reducedRef.current) {
      smoothProgressRef.current = 1
      rotationRef.current = CAM_YAW
      drawNow()
    } else {
      rafId = requestAnimationFrame(tick)
    }

    // pause when off-screen
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(([entry]) => {
        isInView = entry.isIntersecting
        if (isInView) ensureLoop()
        else stopLoop()
      })
      intersectionObserver.observe(canvas)
    }

    const onVisibility = () => {
      if (document.hidden) stopLoop()
      else ensureLoop()
    }
    document.addEventListener('visibilitychange', onVisibility)

    const onResize = () => drawNow()
    window.addEventListener('resize', onResize)
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => drawNow())
      resizeObserver.observe(canvas)
    }

    return () => {
      disposed = true
      stopLoop()
      intersectionObserver?.disconnect()
      resizeObserver?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('resize', onResize)
    }
  }, [prepared, progress, viewport])

  return (
    <canvas
      ref={canvasRef}
      className="forge-figure"
      role="img"
      aria-label={ariaLabel}
      aria-hidden="false"
      tabIndex={-1}
    />
  )
}
