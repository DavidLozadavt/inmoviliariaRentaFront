<!-- src/layouts/MainLayout.vue -->
<template>
  <AmbientCanvas />
  <div class="main-layout">
    <ScrollExtras />
    <NavBarComponent />

    <main ref="content" class="content">
      <router-view v-slot="{ Component }">
        <transition name="fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>

    <FooterComponent />
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import FooterComponent from '../components/FooterComponent.vue'
import NavBarComponent from '../components/NavBarComponent.vue'
import ScrollExtras from '../components/ui/ScrollExtras.vue'
import AmbientCanvas from '../components/ui/AmbientCanvas.vue'
import { autoReveal } from '../directives/reveal'

// Tarjetas y bloques que aparecen suavemente al hacer scroll en todo el sitio
const REVEAL = '.property-card, .pd-card, .v3d-section, .item, .box, .group, .step, .feature-card, .faq-item, .team-card, section > h2'
const content = ref(null)
let stop = null
// Foco de luz de las tarjetas: posición del puntero relativa a la tarjeta que está debajo.
const SPOT = '.pd-card, .pd-contact-card, .pd-sidebar-gallery, .property-card, .faq-item'
let spotFrame = 0
const onSpot = (e) => {
  if (e.pointerType !== 'mouse' || spotFrame) return
  spotFrame = requestAnimationFrame(() => {
    spotFrame = 0
    const card = e.target instanceof Element ? e.target.closest(SPOT) : null
    if (!card) return
    const r = card.getBoundingClientRect()
    card.style.setProperty('--mx', `${e.clientX - r.left}px`)
    card.style.setProperty('--my', `${e.clientY - r.top}px`)
    // Inclinación 3D (-0.5..0.5) solo en las tarjetas del listado; los bloques grandes no se inclinan.
    if (card.matches('.property-card')) {
      card.style.setProperty('--tx', ((e.clientX - r.left) / r.width - 0.5).toFixed(3))
      card.style.setProperty('--ty', ((e.clientY - r.top) / r.height - 0.5).toFixed(3))
    }
  })
}
onMounted(() => {
  if (content.value) stop = autoReveal(content.value, REVEAL)
  window.addEventListener('pointermove', onSpot, { passive: true })
})
onBeforeUnmount(() => {
  stop && stop()
  window.removeEventListener('pointermove', onSpot)
  cancelAnimationFrame(spotFrame)
})
</script>

<style scoped>
.main-layout {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.content {
  flex: 1;
}
</style>
