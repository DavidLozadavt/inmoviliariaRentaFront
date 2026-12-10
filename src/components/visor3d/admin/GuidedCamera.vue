<script setup lang="ts">
// Cámara guiada para armar un espacio: recorre las superficies que faltan, muestra un nivel en vivo y solo
// deja disparar con el teléfono derecho (paredes) o mirando al piso/techo. La foto sale enderezada y con el
// mismo encuadre 4:3 en todas, así las paredes encajan en la habitación 3D.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { Surface } from '@/types/visor3d'
import { SURFACES } from '@/utils/visor3d/spaces'
import { straightenCrop, tiltFromGravity } from '@/utils/visor3d/camera'

const props = defineProps<{ queue: Surface[] }>()
const emit = defineEmits<{ capture: [surface: Surface, file: File]; close: []; fallback: [] }>()

const video = ref<HTMLVideoElement>()
const idx = ref(0)
const pitch = ref<number | null>(null)
const roll = ref(0)
const error = ref('')
const flash = ref(false)
let stream: MediaStream | null = null

const current = computed(() => props.queue[idx.value])
const label = computed(() => SURFACES.find((s) => s.key === current.value))
const target = computed(() => (current.value === 'floor' ? -90 : current.value === 'ceiling' ? 90 : 0))
// Sin sensor (computador) no se bloquea el disparo
const pitchOk = computed(() => pitch.value === null || Math.abs(pitch.value - target.value) <= 10)
const rollOk = computed(() => pitch.value === null || Math.abs(target.value) === 90 || Math.abs(roll.value) <= 4)
const ready = computed(() => pitchOk.value && rollOk.value)
const hint = computed(() => {
  if (pitch.value === null) return 'Sostén el teléfono derecho y apunta al centro'
  if (!pitchOk.value) return target.value === -90 ? 'Apunta la cámara al piso' : target.value === 90 ? 'Apunta la cámara al techo'
    : pitch.value > target.value ? 'Baja un poco la cámara' : 'Sube un poco la cámara'
  if (!rollOk.value) return roll.value > 0 ? 'Gira un poco a la izquierda' : 'Gira un poco a la derecha'
  return 'Bien, toma la foto'
})
const isIOS = typeof DeviceMotionEvent !== 'undefined' && 'requestPermission' in DeviceMotionEvent

function onMotion(e: DeviceMotionEvent) {
  const g = e.accelerationIncludingGravity
  if (g?.x == null || g.y == null || g.z == null) return
  const t = tiltFromGravity(g.x, g.y, g.z, isIOS)
  pitch.value = t.pitch
  roll.value = t.roll
}

async function start() {
  try {
    // iOS pide permiso para el sensor, y solo dentro de un toque: este start() viene del botón que abrió la cámara
    if (isIOS) await (DeviceMotionEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission().catch(() => 'denied')
    window.addEventListener('devicemotion', onMotion)
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 4096 }, height: { ideal: 3072 } },
    })
    video.value!.srcObject = stream
    await video.value!.play()
  } catch {
    error.value = 'No se pudo abrir la cámara (permiso negado o la página no está en https).'
  }
}

async function shoot() {
  const v = video.value
  if (!v || !ready.value || !v.videoWidth) return
  // Endereza solo paredes: en piso/techo el giro del teléfono no es inclinación
  const blob = await straightenCrop(v, Math.abs(target.value) === 90 ? 0 : roll.value)
  flash.value = true
  setTimeout(() => (flash.value = false), 150)
  navigator.vibrate?.(40)
  emit('capture', current.value, new File([blob], `${current.value}-${Date.now()}.jpg`, { type: 'image/jpeg' }))
  if (idx.value < props.queue.length - 1) idx.value++
  else emit('close')
}

onMounted(() => {
  if (!navigator.mediaDevices?.getUserMedia) return emit('fallback')
  start()
})
onBeforeUnmount(() => {
  window.removeEventListener('devicemotion', onMotion)
  stream?.getTracks().forEach((t) => t.stop())
})
</script>

<template>
  <div class="gc" role="dialog" aria-modal="true" aria-label="Cámara guiada">
    <video ref="video" playsinline muted />
    <div class="frame" :class="{ ok: ready }">
      <i class="g1" /><i class="g2" /><i class="g3" /><i class="g4" />
      <div v-if="pitch !== null && Math.abs(target) !== 90" class="horizon" :style="{ transform: `rotate(${-roll}deg)` }" />
      <div v-if="pitch !== null" class="bubble" :style="{ transform: `translateY(${Math.max(-80, Math.min(80, (pitch - target) * 4))}px)` }" />
    </div>
    <div v-if="flash" class="flash" />

    <header>
      <button type="button" class="x" aria-label="Cerrar cámara" @click="emit('close')">✕</button>
      <div class="t">
        <strong>{{ label?.label }}</strong>
        <small>{{ idx + 1 }} de {{ queue.length }} · {{ label?.hint }}</small>
      </div>
    </header>

    <footer>
      <p v-if="error" class="err">{{ error }} <button type="button" @click="emit('fallback')">Usar la cámara del teléfono</button></p>
      <template v-else>
        <p class="hint" :class="{ ok: ready }" aria-live="polite">{{ hint }}</p>
        <p class="tip">Párate en el centro del espacio, a la altura del pecho, y no te muevas de ahí entre fotos.
          <template v-if="Math.abs(target) !== 90">Después de cada pared gira 90° a la derecha.</template></p>
        <button type="button" class="shutter" :disabled="!ready" aria-label="Tomar foto" @click="shoot" />
      </template>
    </footer>
  </div>
</template>

<style scoped>
.gc { position: fixed; inset: 0; z-index: 100002; /* encima de la burbuja de Lyra (99999) */ background: #000; color: #fff; }
video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.frame { position: absolute; left: 50%; top: 50%; width: min(92vw, 92vh * 4 / 3); aspect-ratio: 4 / 3; transform: translate(-50%, -50%);
  border: 2px solid rgba(255, 255, 255, .7); border-radius: 6px; box-shadow: 0 0 0 100vmax rgba(0, 0, 0, .35); }
.frame.ok { border-color: #4ade80; }
.frame i { position: absolute; background: rgba(255, 255, 255, .25); }
.g1, .g2 { top: 0; bottom: 0; width: 1px; } .g1 { left: 33.3%; } .g2 { left: 66.6%; }
.g3, .g4 { left: 0; right: 0; height: 1px; } .g3 { top: 33.3%; } .g4 { top: 66.6%; }
.horizon { position: absolute; left: 10%; right: 10%; top: 50%; height: 2px; background: #facc15; }
.frame.ok .horizon { background: #4ade80; }
.bubble { position: absolute; left: 50%; top: 50%; width: 22px; height: 22px; margin: -11px; border-radius: 50%; border: 2px solid #facc15; }
.frame.ok .bubble { border-color: #4ade80; background: rgba(74, 222, 128, .3); }
.flash { position: absolute; inset: 0; background: #fff; opacity: .7; }
header { position: absolute; top: 0; left: 0; right: 0; display: flex; gap: 12px; align-items: center; padding: 14px; background: linear-gradient(rgba(0,0,0,.7), transparent); }
.t { display: flex; flex-direction: column; }
.t small { opacity: .8; font-size: 12px; }
.x { background: rgba(0, 0, 0, .5); color: #fff; border: 0; width: 40px; height: 40px; border-radius: 50%; font-size: 18px; cursor: pointer; }
footer { position: absolute; bottom: 0; left: 0; right: 0; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 16px 16px 28px;
  background: linear-gradient(transparent, rgba(0,0,0,.8)); text-align: center; }
.hint { font-weight: 800; color: #facc15; margin: 0; }
.hint.ok { color: #4ade80; }
.tip { font-size: 12px; opacity: .8; margin: 0; max-width: 420px; }
.err { color: #fca5a5; }
.err button { display: block; margin: 8px auto 0; background: #fff; color: #000; border: 0; border-radius: 8px; padding: 8px 14px; font-weight: 700; }
.shutter { width: 72px; height: 72px; border-radius: 50%; border: 5px solid #fff; background: #4ade80; cursor: pointer; }
.shutter:disabled { background: rgba(255, 255, 255, .25); cursor: not-allowed; }
</style>
