<script setup lang="ts">
// Barra de progreso de scroll (arriba).
import { onBeforeUnmount, onMounted, ref } from 'vue'

const pct = ref(0)
let ticking = false
function update() {
  const max = document.documentElement.scrollHeight - window.innerHeight
  pct.value = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0
  ticking = false
}
const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update) } }
onMounted(() => { update(); window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', onScroll) })
onBeforeUnmount(() => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll) })
</script>

<template>
  <div class="nl-progress" :style="{ transform: `scaleX(${pct / 100})` }" aria-hidden="true" />
</template>

<style scoped>
.nl-progress { position: fixed; top: 0; left: 0; right: 0; height: 3px; z-index: 10001; transform-origin: 0 50%;
  background: var(--nl-gradient); box-shadow: 0 0 10px rgba(139, 92, 246, 0.6); pointer-events: none; }
</style>
