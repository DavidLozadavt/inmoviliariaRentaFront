<script setup lang="ts">
// Visor de un proyecto de lotes que llega del ERP: el GLB trae el plano como suelo y un
// objeto por lote llamado como su código. Aquí se pinta cada lote según su estado actual.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { BuildingPayload, Unit } from '@/types/visor3d'
import { LEGENDS, STATUS_LABELS, formatCOP, unitColor } from '@/utils/visor3d/colors'
import { mediaUrl } from '@/utils/visor3d/device'

// initialUnitId: lote marcado al abrir (detalle de la propiedad); su ficha no repite el enlace a sí misma.
const props = defineProps<{ payload: BuildingPayload; isPublic?: boolean; initialUnitId?: number }>()

const box = ref<HTMLDivElement>()
const state = ref<'loading' | 'ok' | 'error'>('loading')
const selectedCode = ref<string | null>(props.payload.units.find((u) => u.id === props.initialUnitId)?.unit_code ?? null)

const unitsByCode = computed(() => new Map(props.payload.units.map((u) => [u.unit_code, u])))
const selected = computed<Unit | undefined>(() => (selectedCode.value ? unitsByCode.value.get(selectedCode.value) : undefined))
const counters = computed(() => {
  const c = { available: 0, reserved: 0, sold: 0 }
  for (const u of props.payload.units) {
    if (u.commercial_status === 'available') c.available++
    else if (u.commercial_status === 'reserved') c.reserved++
    else c.sold++
  }
  return c
})

// Resumen y tabla bajo el 3D: lo mismo que ve el comprador en la ficha, para todos los lotes.
const filtro = ref<'all' | 'available' | 'reserved' | 'sold'>('all')
const resumen = computed(() => {
  const us = props.payload.units
  const precios = us.filter((u) => u.commercial_status === 'available' && u.price > 0).map((u) => Number(u.price))
  const areas = us.map((u) => Number(u.area_m2) || 0)
  return {
    total: us.length,
    area: areas.reduce((a, b) => a + b, 0),
    desde: precios.length ? Math.min(...precios) : 0,
    hasta: precios.length ? Math.max(...precios) : 0,
    vendido: us.length ? Math.round((counters.value.sold / us.length) * 100) : 0,
  }
})
const estadoDe = (u: Unit) => (u.commercial_status === 'available' || u.commercial_status === 'reserved' ? u.commercial_status : 'sold')
const lista = computed(() =>
  [...props.payload.units]
    .filter((u) => filtro.value === 'all' || estadoDe(u) === filtro.value)
    .sort((a, b) => a.unit_code.localeCompare(b.unit_code, 'es', { numeric: true })),
)
const m2 = (n: number) => `${Math.round(n).toLocaleString('es-CO')} m²`

let renderer: THREE.WebGLRenderer | undefined
let controls: OrbitControls | undefined
let observer: ResizeObserver | undefined
let lots = new Map<string, THREE.Mesh[]>()
const materials: THREE.Material[] = []

function paint() {
  materials.splice(0).forEach((m) => m.dispose())
  lots.forEach((meshes, code) => {
    const u = unitsByCode.value.get(code)
    const sel = code === selectedCode.value
    const m = new THREE.MeshStandardMaterial({
      color: sel ? '#f97316' : unitColor(u, 'commercial'),
      emissive: sel ? '#3e127c' : '#000000',
      transparent: true,
      opacity: sel ? 0.95 : 0.8,
      roughness: 0.7,
      side: THREE.DoubleSide,
    })
    materials.push(m)
    meshes.forEach((mesh) => (mesh.material = m))
  })
}

onMounted(() => {
  const el = box.value!
  const url = mediaUrl(props.payload.config.model_url)
  if (!url) {
    state.value = 'error'
    return
  }
  const height = () => el.clientHeight || 520
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#0c0c12')
  const camera = new THREE.PerspectiveCamera(45, el.clientWidth / height(), 0.1, 5000)
  renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(el.clientWidth, height())
  el.appendChild(renderer.domElement)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 2.2))
  const sun = new THREE.DirectionalLight(0xffffff, 1.4)
  sun.position.set(30, 60, 40)
  scene.add(sun)
  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.maxPolarAngle = Math.PI / 2.05

  new GLTFLoader().load(
    url,
    (gltf) => {
      scene.add(gltf.scene)
      const found = new Map<string, THREE.Mesh[]>()
      gltf.scene.traverse((o) => {
        const mesh = o as THREE.Mesh
        // Todos los lotes del modelo; uno sin unidad (no publicado) queda gris.
        if (mesh.isMesh && o.name && o.name !== 'plano') found.set(o.name, [...(found.get(o.name) ?? []), mesh])
      })
      lots = found
      paint()
      const bb = new THREE.Box3().setFromObject(gltf.scene)
      const center = bb.getCenter(new THREE.Vector3())
      const size = bb.getSize(new THREE.Vector3()).length() || 10
      camera.position.copy(center).add(new THREE.Vector3(0, 0.75, 0.6).multiplyScalar(size))
      camera.near = size / 1000
      camera.far = size * 20
      camera.updateProjectionMatrix()
      controls!.target.copy(center)
      controls!.maxDistance = size * 3
      state.value = 'ok'
    },
    undefined,
    () => (state.value = 'error'),
  )

  // Clic sin arrastre = elegir el lote bajo el cursor.
  const ray = new THREE.Raycaster()
  let down = { x: 0, y: 0 }
  renderer.domElement.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }))
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return
    const r = renderer!.domElement.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
    const hit = ray.intersectObjects([...lots.values()].flat(), false)[0]
    selectedCode.value = hit && unitsByCode.value.has(hit.object.name) ? hit.object.name : null
  })

  observer = new ResizeObserver(() => {
    camera.aspect = el.clientWidth / height()
    camera.updateProjectionMatrix()
    renderer!.setSize(el.clientWidth, height())
  })
  observer.observe(el)
  renderer.setAnimationLoop(() => {
    controls!.update()
    renderer!.render(scene, camera)
  })
})

// El refresco "en vivo" trae estados nuevos: se repinta sin recargar el modelo.
watch([() => props.payload.units, selectedCode], paint)

onBeforeUnmount(() => {
  observer?.disconnect()
  renderer?.setAnimationLoop(null)
  controls?.dispose()
  materials.forEach((m) => m.dispose())
  renderer?.dispose()
  renderer?.domElement.remove()
})
</script>

<template>
  <div class="wrap">
  <header class="info">
    <div>
      <small>Proyecto de lotes</small>
      <h2>{{ payload.building.name }}</h2>
      <p v-if="payload.building.address || payload.building.city">📍 {{ [payload.building.address, payload.building.city].filter(Boolean).join(', ') }}</p>
    </div>
    <dl class="stats">
      <div><dt>Lotes</dt><dd>{{ resumen.total }}</dd></div>
      <div><dt>Área total</dt><dd>{{ m2(resumen.area) }}</dd></div>
      <div><dt>Disponibles desde</dt><dd>{{ resumen.desde ? formatCOP(resumen.desde) : '—' }}</dd></div>
      <div><dt>Hasta</dt><dd>{{ resumen.hasta ? formatCOP(resumen.hasta) : '—' }}</dd></div>
      <div><dt>Vendido</dt><dd>{{ resumen.vendido }} %</dd></div>
    </dl>
  </header>
  <div class="loteo">
    <div ref="box" class="canvas" />
    <div v-if="state !== 'ok'" class="state">{{ state === 'loading' ? 'Cargando lotes en 3D…' : 'No se pudo abrir el modelo 3D del proyecto.' }}</div>
    <ul class="legend" aria-label="Leyenda">
      <li v-for="l in LEGENDS.commercial" :key="l.key"><i :style="{ background: l.color }" />{{ l.key === 'rented' ? 'Vendido' : l.label }}</li>
    </ul>
    <div class="counters">
      <span>{{ counters.available }} disponibles</span>
      <span>{{ counters.reserved }} separados</span>
      <span>{{ counters.sold }} vendidos</span>
    </div>
    <p v-if="state === 'ok' && !selected" class="hint">Arrastra para girar · rueda o pellizco para zoom · clic en un lote</p>
    <aside v-if="selected" class="card" aria-live="polite">
      <header>
        <div>
          <small>Lote</small>
          <h3>{{ selected.unit_code }}</h3>
        </div>
        <button type="button" class="x" aria-label="Cerrar" @click="selectedCode = null">×</button>
      </header>
      <dl>
        <dt>Estado</dt><dd>{{ STATUS_LABELS[selected.commercial_status] ?? selected.commercial_status }}</dd>
        <dt>Área</dt><dd>{{ selected.area_m2 ? `${selected.area_m2} m²` : '—' }}</dd>
        <dt>Precio</dt><dd>{{ formatCOP(selected.price) }}</dd>
      </dl>
      <a v-if="selected.id !== initialUnitId" class="go" :href="`/properties/${selected.id}`" :target="isPublic ? '_blank' : undefined" rel="noopener">Ver ficha del lote</a>
    </aside>
  </div>
  <section class="tabla">
    <header>
      <h3>Lotes</h3>
      <div class="filtros" role="group" aria-label="Filtrar por estado">
        <button v-for="f in ([['all', 'Todos'], ['available', 'Disponibles'], ['reserved', 'Separados'], ['sold', 'Vendidos']] as const)" :key="f[0]" type="button" :class="{ on: filtro === f[0] }" @click="filtro = f[0]">{{ f[1] }}</button>
      </div>
    </header>
    <table>
      <thead><tr><th>Lote</th><th>Área</th><th>Precio</th><th>Estado</th></tr></thead>
      <tbody>
        <tr v-for="u in lista" :key="u.id" :class="{ sel: u.unit_code === selectedCode }" tabindex="0" @click="selectedCode = u.unit_code" @keydown.enter="selectedCode = u.unit_code">
          <td><b>{{ u.unit_code }}</b></td>
          <td>{{ u.area_m2 ? m2(Number(u.area_m2)) : '—' }}</td>
          <td>{{ formatCOP(u.price) }}</td>
          <td><span class="pill" :style="{ background: unitColor(u, 'commercial') }">{{ estadoDe(u) === 'sold' ? 'Vendido' : (STATUS_LABELS[u.commercial_status] ?? u.commercial_status) }}</span></td>
        </tr>
        <tr v-if="!lista.length"><td colspan="4" class="vacio">No hay lotes con ese estado.</td></tr>
      </tbody>
    </table>
  </section>
  </div>
</template>

<style scoped>
.wrap { display: grid; gap: 14px; }
.info { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 14px; align-items: flex-end; }
.info small { color: var(--v3d-muted); text-transform: uppercase; letter-spacing: .08em; font-size: 11px; }
.info h2 { margin: 2px 0; font-size: 26px; }
.info p { margin: 0; color: var(--v3d-muted); }
.stats { display: flex; flex-wrap: wrap; gap: 10px; margin: 0; }
.stats div { border: 1px solid var(--v3d-border, #ddd); border-radius: 10px; padding: 8px 12px; min-width: 110px; }
.stats dt { font-size: 11px; color: var(--v3d-muted); }
.stats dd { margin: 2px 0 0; font-weight: 700; text-align: left; }
.tabla header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
.tabla h3 { margin: 0; }
.filtros { display: flex; gap: 6px; }
.filtros button { border: 1px solid var(--v3d-border, #ddd); background: none; color: inherit; border-radius: 999px; padding: 4px 12px; cursor: pointer; }
.filtros button.on { background: var(--v3d-accent, #7840c7); color: #fff; border-color: transparent; }
.tabla { max-height: 420px; overflow: auto; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th { text-align: left; color: var(--v3d-muted); font-weight: 600; position: sticky; top: 0; background: var(--v3d-card, #fff); }
th, td { padding: 8px 10px; border-bottom: 1px solid var(--v3d-border, #eee); }
tbody tr { cursor: pointer; }
tbody tr:hover, tbody tr.sel { background: rgba(120, 64, 199, .1); }
.pill { color: #fff; border-radius: 999px; padding: 2px 10px; font-size: 12px; font-weight: 600; }
.vacio { text-align: center; color: var(--v3d-muted); cursor: default; }
.loteo { position: relative; height: 70vh; min-height: 420px; border-radius: 14px; overflow: hidden; background: #0c0c12; }
.canvas { width: 100%; height: 100%; }
.state { position: absolute; inset: 0; display: grid; place-items: center; color: var(--v3d-muted); }
.legend { position: absolute; left: 12px; bottom: 12px; display: flex; gap: 12px; list-style: none; margin: 0; padding: 6px 10px; background: rgba(0, 0, 0, 0.55); border-radius: 8px; font-size: 12px; color: #fff; }
.legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; }
.counters { position: absolute; left: 12px; top: 12px; display: flex; gap: 8px; font-size: 12px; }
.counters span { background: rgba(0, 0, 0, 0.55); color: #fff; padding: 4px 8px; border-radius: 8px; }
.hint { position: absolute; right: 12px; bottom: 12px; margin: 0; font-size: 12px; color: #fff; background: rgba(0, 0, 0, 0.45); padding: 4px 8px; border-radius: 8px; }
.card { position: absolute; right: 12px; top: 12px; width: 240px; background: var(--v3d-card, #fff); color: var(--v3d-text, #111); border: 1px solid var(--v3d-border, #ddd); border-radius: 12px; padding: 12px; }
.card header { display: flex; justify-content: space-between; align-items: flex-start; }
.card h3 { margin: 0; font-size: 20px; }
.card small { color: var(--v3d-muted); }
.x { background: none; border: 0; font-size: 20px; cursor: pointer; color: inherit; }
dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 10px; margin: 10px 0; font-size: 14px; }
dt { color: var(--v3d-muted); }
dd { margin: 0; text-align: right; font-weight: 600; }
.go { display: block; text-align: center; background: var(--v3d-accent, #7840c7); color: #fff; border-radius: 8px; padding: 8px; text-decoration: none; font-weight: 600; }
</style>
