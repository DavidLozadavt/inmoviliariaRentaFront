<script setup lang="ts">
/**
 * Iconos de trazo del asistente (mismo set que NexiService: 24x24, trazo 1.9,
 * puntas redondeadas). Decorativos: el texto accesible lo pone el botón.
 */
defineProps<{ name: string; size?: number }>();
</script>

<template>
  <svg
    :width="size ?? 18"
    :height="size ?? 18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="name === 'check' ? 2.4 : name === 'send' ? 2.3 : name === 'spinner' ? 2.4 : 1.9"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path v-if="name === 'close'" d="M6 6l12 12M18 6L6 18" />
    <path v-else-if="name === 'chevron-down'" d="M6 9l6 6 6-6" />
    <path v-else-if="name === 'arrow-right'" d="M5 12h14M13 6l6 6-6 6" />
    <path v-else-if="name === 'arrow-down'" d="M12 5v14M6 13l6 6 6-6" />
    <path v-else-if="name === 'send'" d="M12 19V5M5.5 11.5L12 5l6.5 6.5" />
    <path v-else-if="name === 'spinner'" d="M12 3a9 9 0 1 0 9 9" />
    <template v-else-if="name === 'mic'">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </template>
    <rect v-else-if="name === 'stop'" x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none" />
    <template v-else-if="name === 'volume'">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </template>
    <template v-else-if="name === 'volume-off'">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </template>
    <path v-else-if="name === 'check'" d="M5 12.5l4.5 4.5L19 7.5" />
    <path v-else-if="name === 'refresh'" d="M20 11a8 8 0 1 0-2.3 6.1M20 5v6h-6" />
    <template v-else-if="name === 'wifi-off'">
      <path d="M3 3l18 18M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 3.2-2M10.7 6.1A15 15 0 0 1 22 9.6M2 9.6a15 15 0 0 1 3.4-2.4" />
      <circle cx="12" cy="20" r="0.8" fill="currentColor" />
    </template>
    <template v-else-if="name === 'map'">
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.4" />
    </template>
    <template v-else-if="name === 'search'">
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </template>
    <path v-else-if="name === 'home'" d="M4 11l8-6.5 8 6.5M6 9.5V19h12V9.5M10 19v-5h4v5" />
    <path v-else-if="name === 'building'" d="M6 20V5.5A1.5 1.5 0 0 1 7.5 4h6A1.5 1.5 0 0 1 15 5.5V20M15 10h2.5A1.5 1.5 0 0 1 19 11.5V20M4 20h16M9 8h2M9 12h2M9 16h2" />
    <path v-else-if="name === 'sparkles'" d="M10 4l1.6 4.4L16 10l-4.4 1.6L10 16l-1.6-4.4L4 10l4.4-1.6L10 4zM18 14l.8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8L18 14z" />
    <template v-else-if="name === 'compass'">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M15.5 8.5l-2 5-5 2 2-5 5-2z" />
    </template>
  </svg>
</template>
