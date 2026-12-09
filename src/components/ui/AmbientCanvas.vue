<script setup lang="ts">
// Fondo del sitio con profundidad: partículas moradas en tres planos (lejos, medio y cerca, con
// desenfoque tipo bokeh) que se desplazan con el puntero y el scroll según su distancia, una luz
// que sigue al cursor y focos ambientales que derivan despacio. Decorativo: aria-hidden, sin
// eventos, y quieto con movimiento reducido o pestaña oculta.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useTheme } from '@/composables/useTheme'

const canvas = ref<HTMLCanvasElement | null>(null)
const { isDark } = useTheme()

type P = { x: number; y: number; z: number; size: number; vy: number; sway: number; phase: number; tint: number; bokeh: boolean }

const DPR_MAX = 1.5
const FRAME_MS = 1000 / 30
let ctx: CanvasRenderingContext2D | null = null
let W = 0
let H = 0
let parts: P[] = []
let sprites: HTMLCanvasElement[] = []
let raf = 0
let last = 0
const t0 = performance.now()
const pointer = { x: 0.5, y: 0.35, tx: 0.5, ty: 0.35, active: false }
let scrollY = 0
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')

function rng(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

// Tonos de la marca: morado, violeta claro y lila; un toque azul para que no sea un solo color.
const TINTS_DARK = ['155, 92, 255', '196, 163, 255', '122, 43, 249', '140, 160, 255']
const TINTS_LIGHT = ['122, 43, 249', '155, 92, 255', '106, 20, 226', '110, 130, 230']

// Un sprite de luz por tono: dibujar una imagen escalada es mucho más barato que un gradiente por partícula.
function makeSprites() {
  const tints = isDark.value ? TINTS_DARK : TINTS_LIGHT
  sprites = tints.map((c) => {
    const s = document.createElement('canvas')
    s.width = s.height = 64
    const g = s.getContext('2d')!
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, `rgba(${c}, 1)`)
    grad.addColorStop(0.25, `rgba(${c}, 0.55)`)
    grad.addColorStop(1, `rgba(${c}, 0)`)
    g.fillStyle = grad
    g.fillRect(0, 0, 64, 64)
    return s
  })
}

function build() {
  if (!canvas.value) return
  const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX)
  W = window.innerWidth
  H = window.innerHeight
  canvas.value.width = Math.round(W * dpr)
  canvas.value.height = Math.round(H * dpr)
  ctx = canvas.value.getContext('2d')
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  makeSprites()
  const r = rng(7)
  const count = Math.round(Math.min(170, Math.max(50, (W * H) / 8500)))
  parts = Array.from({ length: count }, () => {
    const z = Math.pow(r(), 1.6) // más partículas lejos que cerca
    const bokeh = z > 0.82
    return {
      x: r() * W, y: r() * H, z,
      size: bokeh ? 26 + r() * 48 : 3 + z * 11,
      vy: -(0.06 + z * 0.32), sway: 0.2 + r() * 0.6, phase: r() * Math.PI * 2,
      tint: Math.floor(r() * (r() < 0.85 ? 3 : 4)), bokeh,
    }
  })
}

function draw(now: number, animate: boolean) {
  if (!ctx) return
  const t = (now - t0) / 1000
  const dark = isDark.value
  ctx.clearRect(0, 0, W, H)

  // Focos ambientales.
  const foci = dark
    ? [{ x: 0.15 + Math.sin(t * 0.05) * 0.06, y: 0.1, r: 0.7, c: 'rgba(122, 43, 249, 0.16)' }, { x: 0.88 + Math.cos(t * 0.04) * 0.05, y: 0.8, r: 0.65, c: 'rgba(161, 45, 253, 0.1)' }, { x: 0.55, y: 0.5 + Math.sin(t * 0.03) * 0.08, r: 0.5, c: 'rgba(90, 120, 220, 0.05)' }]
    : [{ x: 0.15 + Math.sin(t * 0.05) * 0.06, y: 0.1, r: 0.7, c: 'rgba(122, 43, 249, 0.07)' }, { x: 0.88 + Math.cos(t * 0.04) * 0.05, y: 0.8, r: 0.65, c: 'rgba(161, 45, 253, 0.05)' }]
  for (const f of foci) {
    const g = ctx.createRadialGradient(f.x * W, f.y * H, 0, f.x * W, f.y * H, f.r * Math.max(W, H))
    g.addColorStop(0, f.c)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }

  // Luz que sigue al cursor, con retardo suave.
  pointer.x += (pointer.tx - pointer.x) * 0.08
  pointer.y += (pointer.ty - pointer.y) * 0.08
  if (pointer.active) {
    const px = pointer.x * W
    const py = pointer.y * H
    const g = ctx.createRadialGradient(px, py, 0, px, py, 360)
    g.addColorStop(0, dark ? 'rgba(140, 80, 255, 0.13)' : 'rgba(122, 43, 249, 0.06)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(px - 360, py - 360, 720, 720)
  }

  // Partículas: lo cercano se mueve más con el puntero y el scroll (parallax).
  const ox = (pointer.x - 0.5) * 46
  const oy = (pointer.y - 0.5) * 30
  for (const p of parts) {
    if (animate) {
      p.y += p.vy
      if (p.y < -60) { p.y = H + 60; p.x = Math.random() * W }
    }
    const sx = p.x + Math.sin(t * p.sway + p.phase) * 10 * p.z - ox * p.z
    let sy = (p.y - scrollY * 0.25 * p.z - oy * p.z) % (H + 120)
    if (sy < -60) sy += H + 120
    const tw = 0.65 + 0.35 * Math.sin(t * (0.6 + p.sway) + p.phase)
    const base = p.bokeh ? (dark ? 0.2 : 0.09) : (dark ? 0.4 + p.z * 0.6 : 0.2 + p.z * 0.35)
    ctx.globalAlpha = base * tw
    const s = p.size
    ctx.drawImage(sprites[p.tint], sx - s / 2, sy - s / 2, s, s)
  }
  ctx.globalAlpha = 1
}

function loop(now: number) {
  raf = requestAnimationFrame(loop)
  if (now - last < FRAME_MS) return
  last = now
  draw(now, true)
}

function stop() { cancelAnimationFrame(raf); raf = 0 }
function still() { pointer.x = pointer.tx; pointer.y = pointer.ty; draw(performance.now(), false) }
function start() {
  stop()
  if (reduce.matches || document.hidden) { still(); return }
  raf = requestAnimationFrame(loop)
}

let resizeTimer = 0
const onResize = () => { clearTimeout(resizeTimer); resizeTimer = window.setTimeout(() => { build(); start() }, 150) }
const onPointer = (e: PointerEvent) => {
  if (e.pointerType !== 'mouse') return
  pointer.tx = e.clientX / W
  pointer.ty = e.clientY / H
  pointer.active = true
}
const onLeave = () => { pointer.active = false }
const onScroll = () => { scrollY = window.scrollY; if (!raf) still() }
const onVisibility = () => start()

onMounted(() => {
  scrollY = window.scrollY
  build()
  start()
  window.addEventListener('resize', onResize)
  window.addEventListener('pointermove', onPointer, { passive: true })
  document.documentElement.addEventListener('pointerleave', onLeave)
  window.addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('visibilitychange', onVisibility)
  reduce.addEventListener('change', start)
})

onBeforeUnmount(() => {
  stop()
  clearTimeout(resizeTimer)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('pointermove', onPointer)
  document.documentElement.removeEventListener('pointerleave', onLeave)
  window.removeEventListener('scroll', onScroll)
  document.removeEventListener('visibilitychange', onVisibility)
  reduce.removeEventListener('change', start)
})

watch(isDark, () => { build(); start() })
</script>

<template>
  <canvas ref="canvas" class="nl-ambient" aria-hidden="true" />
</template>

<style scoped>
.nl-ambient { position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 0; pointer-events: none; display: block; }
</style>
