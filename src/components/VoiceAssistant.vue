<!-- src/components/VoiceAssistant.vue -->
<template>
  <div class="va-root">
    <!-- Lanzador. Fijo al viewport y con el área segura del dispositivo. -->
    <div class="lx lx-launcher" :data-open="isOpen">
      <button
        ref="orbRef"
        type="button"
        class="lx-orb"
        :data-open="isOpen"
        :aria-label="isOpen ? 'Cerrar el chat' : fabAriaLabel"
        aria-haspopup="dialog"
        :aria-expanded="isOpen"
        @click="togglePanel"
      >
        <span class="lx-orb-ring" aria-hidden="true"></span>
        <span class="lx-orb-face"><img :src="LYRA_MEMOJI" alt="" @error="onMemojiError" /></span>
        <span class="lx-orb-x" aria-hidden="true"><LyraIcon name="close" :size="24" /></span>
        <span class="lx-orb-status" :data-online="!isMaintenance" aria-hidden="true"></span>
      </button>
      <span class="lx-orb-tag" aria-hidden="true">Lyra</span>

      <Transition name="lx-pop">
        <div
          v-if="invite && !isOpen"
          :key="invite.id"
          class="lx-invite"
          :data-variant="invite.variant"
          @pointerenter="holdInvite"
          @pointerleave="releaseInvite"
          @focusin="holdInvite"
          @focusout="releaseInvite"
        >
          <div class="lx-invite-card">
            <button type="button" class="lx-invite-open" :aria-label="`${invite.text} Abrir el chat con Lyra`" @click="togglePanel"></button>
            <div class="lx-invite-body">
              <template v-if="invite.variant === 'quiet'">
                <span class="lx-mini"><img :src="LYRA_MEMOJI" alt="" /></span>
                <span>{{ invite.text }}</span>
              </template>
              <template v-else-if="invite.variant === 'card'">
                <span v-if="invite.eyebrow" class="lx-eyebrow">{{ invite.eyebrow }}</span>
                <span class="lx-invite-title">{{ invite.text }}</span>
                <span v-if="invite.cta" class="lx-invite-cta">{{ invite.cta }} <LyraIcon name="arrow-right" :size="14" /></span>
              </template>
              <template v-else-if="invite.variant === 'chips'">
                <span class="lx-invite-title">{{ invite.text }}</span>
                <div class="lx-chips">
                  <button v-for="c in invite.chips" :key="c.label" type="button" class="lx-chip" @click="openWithPrompt(c.prompt)">{{ c.label }}</button>
                </div>
              </template>
              <template v-else-if="invite.variant === 'tinted'">
                <span class="lx-badge"><LyraIcon :name="invite.icon || 'map'" :size="18" /></span>
                <span>{{ invite.text }}</span>
              </template>
              <template v-else>
                <span v-if="inviteTyped" class="lx-typing-text">{{ invite.text }}</span>
                <span v-else class="lx-dots" aria-hidden="true"><i></i><i></i><i></i></span>
              </template>
            </div>
          </div>
          <button type="button" class="lx-invite-x" aria-label="Ocultar las invitaciones del asistente durante una semana" @click="muteInvites">
            <LyraIcon name="close" :size="12" />
          </button>
        </div>
      </Transition>
    </div>

    <!-- En móvil el chat es una hoja: se atenúa el fondo para enfocar. -->
    <Transition name="lx-fade">
      <div v-if="isOpen" class="lx-scrim" aria-hidden="true" @click="togglePanel"></div>
    </Transition>

    <Transition name="lx-panel">
      <div
        v-if="isOpen"
        ref="vaPanelRef"
        class="lx lx-panel"
        role="dialog"
        aria-label="Chat con Lyra, asistente de NexiLiving"
      >
        <!-- Cabecera -->
        <header class="lx-head lx-rise" style="--i: 0">
          <div class="lx-avatar" :data-listening="isListening">
            <img :src="LYRA_MEMOJI" alt="" />
          </div>
          <div class="lx-who">
            <span class="lx-name" style="cursor: default">Lyra</span>
            <div class="lx-status">
              <span class="lx-dot" :data-state="statusState" aria-hidden="true"></span>
              <span>{{ statusLabel }} · NexiLiving</span>
            </div>
          </div>
          <div class="lx-actions">
            <button
              v-if="voiceSupported"
              type="button"
              class="lx-iconbtn"
              :data-off="!autoSpeechEnabled"
              :aria-pressed="autoSpeechEnabled"
              :aria-label="autoSpeechEnabled ? 'Silenciar la voz del asistente' : 'Activar la voz del asistente'"
              @click="toggleVoice"
            >
              <LyraIcon :name="autoSpeechEnabled ? 'volume' : 'volume-off'" :size="19" />
            </button>
            <button type="button" class="lx-iconbtn" aria-label="Cerrar el chat" @click="togglePanel">
              <LyraIcon name="close" :size="20" />
            </button>
          </div>
        </header>

        <div v-if="error && !isMaintenance" class="lx-note" role="alert">{{ error }}</div>

        <!-- Conversación -->
        <div ref="messagesContainer" class="lx-scroll" tabindex="0" aria-label="Conversación con Lyra">
          <div v-if="isMaintenance" class="lx-offline lx-rise" style="--i: 1">
            <div class="lx-offline-ico"><LyraIcon name="wifi-off" :size="24" /></div>
            <h3>Lyra está en mantenimiento</h3>
            <p>{{ maintenanceMessage || 'Estamos mejorando el asistente. Vuelve pronto.' }}</p>
          </div>

          <template v-else>
            <div v-if="!userStarted" class="lx-hero lx-rise" style="--i: 0">
              <div class="lx-hero-orb"><img :src="LYRA_MEMOJI" alt="Lyra" /></div>
              <h2>Hola, soy Lyra</h2>
              <p>Te ayudo a encontrar propiedades, explorar el mapa y resolver tus dudas.</p>
            </div>

            <div class="lx-log" role="log" aria-live="polite" aria-relevant="additions">
              <div
                v-for="(msg, idx) in conversationHistory"
                :key="idx"
                class="lx-msg"
                :data-role="msg.role"
                :data-after="conversationHistory[idx - 1]?.role === msg.role ? 'same' : undefined"
                :data-lx-last="idx === lastIdx"
              >
                <div class="lx-bubble">
                  <div class="lx-md"><p style="white-space: pre-wrap">{{ msg.content }}</p></div>

                  <template v-if="msg.role === 'assistant' && idx === lastIdx && !isProcessing && !isStreaming">
                    <div v-if="propertiesCount > 0" class="lx-nav" data-status="ok">
                      <LyraIcon name="home" :size="14" />
                      {{ propertiesCount }} propiedad{{ propertiesCount > 1 ? 'es' : '' }} encontrada{{ propertiesCount > 1 ? 's' : '' }}
                    </div>
                    <div v-if="needsClarification" class="lx-nav">Lyra necesita más información</div>
                    <div v-if="suggestedChips.length" class="lx-chips">
                      <button v-for="chip in suggestedChips" :key="chip.label" type="button" class="lx-chip" @click="submitText(chip.label, chip.action)">{{ chip.label }}</button>
                    </div>
                    <div v-if="shouldSuggestMap" class="lx-biz-actions" style="margin-top: 10px">
                      <button type="button" class="lx-biz-btn" data-primary="true" @click="navigateToMap">
                        <LyraIcon name="map" :size="14" /> Ver en el mapa
                      </button>
                    </div>
                  </template>
                </div>
              </div>

              <div v-if="transcript && isProcessing && !lastIsUser" class="lx-msg" data-role="user">
                <div class="lx-bubble"><div class="lx-md"><p>{{ transcript }}</p></div></div>
              </div>

              <div v-if="isProcessing" class="lx-msg" data-role="assistant" data-after="same">
                <div class="lx-typing" role="status" aria-label="Lyra está escribiendo">
                  <span class="lx-dots" aria-hidden="true"><i></i><i></i><i></i></span>
                </div>
              </div>
            </div>

            <div v-if="isListening" class="lx-listening" role="status">
              <span class="lx-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
              {{ liveTranscript || 'Te estoy escuchando…' }}
            </div>

            <section v-if="!userStarted" aria-label="Preguntas sugeridas">
              <p class="lx-sugg-label lx-rise" style="--i: 3">Prueba con</p>
              <div class="lx-tiles">
                <button
                  v-for="(s, i) in SUGGESTIONS"
                  :key="s.id"
                  type="button"
                  class="lx-tile lx-rise"
                  :style="{ '--i': 4 + i }"
                  :disabled="isProcessing"
                  @click="submitText(s.prompt)"
                >
                  <span class="lx-tile-ico"><LyraIcon :name="s.icon" :size="18" /></span>
                  <span><b>{{ s.title }}</b><span>{{ s.hint }}</span></span>
                </button>
              </div>
            </section>
          </template>
        </div>

        <!-- Escritura -->
        <div class="lx-composer">
          <div class="lx-field" :data-disabled="isListening || isMaintenance">
            <label class="lx-sr" for="lx-input">Mensaje para el asistente</label>
            <textarea
              id="lx-input"
              ref="textInputRef"
              v-model="textInput"
              rows="1"
              class="lx-input"
              :placeholder="isListening ? 'Escuchando tu voz…' : 'Escribe tu mensaje…'"
              :disabled="isListening || isMaintenance"
              enterkeyhint="send"
              autocomplete="off"
              @input="growInput"
              @keydown.enter.exact="onEnter"
            ></textarea>
            <button
              v-if="speechSupported"
              type="button"
              class="lx-iconbtn lx-mic"
              :data-on="isListening"
              :disabled="isProcessing || isMaintenance"
              :aria-pressed="isListening"
              :aria-label="isListening ? 'Dejar de escuchar' : 'Dictar un mensaje por voz'"
              @click="toggleListening"
            >
              <LyraIcon :name="isListening ? 'stop' : 'mic'" :size="isListening ? 16 : 19" />
            </button>
            <button
              type="button"
              class="lx-send"
              :data-loading="isProcessing"
              :disabled="isProcessing || isListening || !textInput.trim() || isMaintenance"
              :aria-label="isProcessing ? 'Enviando mensaje' : 'Enviar mensaje'"
              @click="submitText(textInput)"
            >
              <LyraIcon v-if="isProcessing" name="spinner" class="lx-spin" :size="18" />
              <LyraIcon v-else name="send" :size="18" />
            </button>
          </div>
          <p class="lx-hint"><kbd>Enter</kbd> para enviar · <kbd>Shift</kbd> + <kbd>Enter</kbd> para salto de línea</p>
        </div>
      </div>
    </Transition>

    <!-- Modal de visita controlado por Lyra -->
    <RequestVisitModal
      v-if="showVisitModal && visitModalProperty"
      :open="showVisitModal"
      :property="visitModalProperty"
      @close="showVisitModal = false"
      @success="showVisitModal = false"
      @visit-confirmed="handleVisitConfirmed"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import api from '@/services/api';
import { eventBus, EVENTS } from '@/events/eventBus';
import { useLyraStatus } from '@/composables/useLyraStatus';
import { authService } from '@/services/auth';
import RequestVisitModal from '@/components/modals/ModalRequest/RequestVisitModal.vue';
import LyraIcon from '@/components/LyraIcon.vue';
import { useLyraInvites, type Invite } from '@/composables/useLyraInvites';
import '@/assets/css/lyra.css';

// ─────────────────────────────────────────────
// STATE
// ─────────────────────────────────────────────
const isOpen = ref(false);
const isListening = ref(false);
const isProcessing = ref(false);
const isSpeaking = ref(false);
const isMinimized = ref(false); 
const showPulse = ref(false); 
const lastResponsesBlacklist = ref<string[]>([]); // ITEM 2: Blacklist de eco

// Helper para similarity (ITEM 2)
function getSimilarity(s1: string, s2: string): number {
  const longer = s1.length > s2.length ? s1 : s2;
  const shorter = s1.length > s2.length ? s2 : s1;
  if (longer.length === 0) return 1.0;
  return (longer.length - editDistance(longer, shorter)) / longer.length;
}

function editDistance(s1: string, s2: string): number {
  s1 = s1.toLowerCase(); s2 = s2.toLowerCase();
  const costs = [];
  for (let i = 0; i <= s1.length; i++) {
    let lastValue = i;
    for (let j = 0; j <= s2.length; j++) {
      if (i === 0) costs[j] = j;
      else {
        if (j > 0) {
          let newValue = costs[j - 1];
          if (s1.charAt(i - 1) !== s2.charAt(j - 1))
            newValue = Math.min(Math.min(newValue, lastValue), costs[j]) + 1;
          costs[j - 1] = lastValue;
          lastValue = newValue;
        }
      }
    }
    if (i > 0) costs[s2.length] = lastValue;
  }
  return costs[s2.length];
}

// ── ITEM 3: Sanitización de Markdown para Voz ───────────────────────
function stripMarkdown(text: string): string {
  if (!text) return '';
  return text
    .replace(/(\*\*|__)(.*?)\1/g, '$2') // bold
    .replace(/(\*|_)(.*?)\1/g, '$2')    // italic
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1') // links
    .replace(/#{1,6}\s+(.+)/g, '$1')    // headers
    .replace(/`([^`]+)`/g, '$1');       // inline code
}

const router = useRouter();
const route = useRoute();

watch(route, () => {
  // ITEM 2: Minimizar al navegar
  if (isOpen.value) {
    isMinimized.value = true;
  }
});

watch(isMinimized, (val) => {
  if (!val) showPulse.value = false;
});
const transcript = ref('');
const liveTranscript = ref('');
const assistantMessage = ref('');
const textInput = ref('');
const error = ref<string | null>(null);

const { status: lyraStatus, message: maintenanceMessage } = useLyraStatus();
const isMaintenance = computed(() => lyraStatus.value === 'maintenance');
const propertiesCount = ref(0);
const activeFilters = ref<Record<string, any>>({});
const needsClarification = ref(false);
const suggestedChips = ref<{ label: string; action: string | null }[]>([]);
const streamingMessage = ref('');
const isStreaming = ref(false);
const sessionId = sessionStorage.getItem('lyra_sessionId') || `va_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
sessionStorage.setItem('lyra_sessionId', sessionId);

const showVisitModal = ref(false);
const visitModalProperty = ref<any>(null);
const pendingSuggestion = ref<boolean | null>(null); // FLAG: ¿Hay una ciudad sugerida esperando confirmación?
const suggestedCity = ref<string | null>(null); // DATA: Ciudad sugerida
const lastSearchedCity = ref<string | null>(null); // DATA: Última ciudad con resultados
const userCoordinates = ref<{ lat: number; lng: number } | null>(null); // DATA: Coordenadas GPS

const conversationHistory = ref<{ role: string; content: string; streaming?: boolean }[]>([]);
const messagesContainer = ref<HTMLElement | null>(null);
const vaPanelRef = ref<HTMLElement | null>(null);
const textInputRef = ref<HTMLTextAreaElement | null>(null);
const orbRef = ref<HTMLElement | null>(null);
const silenceTimer = ref<any>(null);
const autoSpeechEnabled = ref(false); // Voz desactivada por defecto para más rapidez

// ─────────────────────────────────────────────
// SPEECH RECOGNITION
// ─────────────────────────────────────────────
const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
let speechSupported = false;
if (SpeechRecognition) {
  try {
    new SpeechRecognition();
    speechSupported = true;
  } catch (e) {
    speechSupported = false;
  }
}
let recognition: any = null;

if (speechSupported) {
  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'es-CO';
  recognition.maxAlternatives = 1;

  recognition.onresult = (event: any) => {
    let interim = '';
    let finalSelection = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const t = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalSelection = t;
      } else {
        interim += t;
      }
    }
    
    const currentText = (finalSelection || interim).trim();
    if (currentText.length > 1) {
      // ── ITEM 3: Deshabilitar interrupción por voz ──────────────────
      if (isSpeaking.value) {
        // Modo sordo absoluto: no procesamos nada mientras Lyra habla
        return; 
      }

      // ── ITEM 2: Blacklist de frases propias ────────────────────────
      const isEcho = lastResponsesBlacklist.value.some(phrase => {
        return getSimilarity(currentText, phrase) > 0.6;
      });

      if (isEcho) {
        console.log('[Lyra] Blacklist match detected (echo), ignoring:', currentText);
        return;
      }

      liveTranscript.value = currentText;
      
      if (silenceTimer.value) clearTimeout(silenceTimer.value);
      silenceTimer.value = setTimeout(() => {
        const textToSubmit = liveTranscript.value;
        if (textToSubmit.trim().length > 1) {
          submitText(textToSubmit);
          liveTranscript.value = '';
          transcript.value = '';
        }
      }, 1200);
    }
  };

  recognition.onerror = (event: any) => {
    if (event.error === 'no-speech') return;
    console.warn('[VoiceAssistant] recognition error:', event.error);
    isListening.value = false;
    liveTranscript.value = '';
  };

  recognition.onend = () => {
    if (isListening.value && !isSpeaking.value) {
      try {
        recognition.start();
      } catch { /* ignore */ }
    }
  };
}

// ─────────────────────────────────────────────
// SPEECH SYNTHESIS
// ─────────────────────────────────────────────
const synth = window.speechSynthesis;

let audioUnlocked = false;
function unlockAudio() {
  if (audioUnlocked || !synth) return;
  const utterance = new SpeechSynthesisUtterance('');
  utterance.volume = 0;
  synth.speak(utterance);
  audioUnlocked = true;
}

let cachedVoice: SpeechSynthesisVoice | null = null;

async function getBestVoice(): Promise<SpeechSynthesisVoice | null> {
  if (cachedVoice) return cachedVoice;

  let voices = synth.getVoices();
  
  if (voices.length === 0) {
    await new Promise<void>(resolve => {
      let resolved = false;
      const fallback = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          synth.onvoiceschanged = null;
          resolve();
        }
      }, 500);
      
      synth.onvoiceschanged = () => {
        if (!resolved) {
          resolved = true;
          clearTimeout(fallback);
          synth.onvoiceschanged = null;
          resolve();
        }
      };
    });
    voices = synth.getVoices();
  }

  if (voices.length === 0) return null;

  const exactMatches = [
    'Google español',
    'Google US Spanish',
    'Microsoft Sabina',
    'Microsoft Dalia'
  ];

  for (const name of exactMatches) {
    const match = voices.find(v => v.name === name);
    if (match) {
      cachedVoice = match;
      return match;
    }
  }

  const googleVoice = voices.find(v => v.name.includes('Google'));
  if (googleVoice) {
    cachedVoice = googleVoice;
    return googleVoice;
  }

  const msVoice = voices.find(v => v.name.includes('Microsoft'));
  if (msVoice) {
    cachedVoice = msVoice;
    return msVoice;
  }

  const esVoice = voices.find(v => v.lang.toLowerCase().startsWith('es'));
  if (esVoice) {
    cachedVoice = esVoice;
    return esVoice;
  }

  cachedVoice = voices[0];
  return cachedVoice;
}

function playSound(type: 'start' | 'process' | 'success') {
  const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  
  osc.connect(gain);
  gain.connect(ctx.destination);
  
  if (type === 'start') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
  } else if (type === 'process') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, ctx.currentTime);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
  }

  osc.start();
  osc.stop(ctx.currentTime + 0.2);
}

async function speak(text: string) {
  if (!synth || !text || !autoSpeechEnabled.value) return;

  // Interrumpir cualquier habla previa
  if (synth.speaking) synth.cancel();

  // ── CAPA 1: Mute del micrófono mientras Lyra habla ──────────────
  if (isListening.value && recognition) {
    try { recognition.stop(); } catch(e) {}
  }

  isSpeaking.value = true;
  assistantMessage.value = text;

  // ── ITEM 2: Blacklist (mantener últimas 3) ──────────────────────
  lastResponsesBlacklist.value.unshift(text);
  if (lastResponsesBlacklist.value.length > 3) {
    lastResponsesBlacklist.value.pop();
  }

  // ── ITEM 3: Sanitización de Markdown ────────────────────────────
  const cleanText = stripMarkdown(text);
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.rate = 1.05;
  utterance.pitch = 1.0;

  const bestVoice = await getBestVoice();
  if (bestVoice) {
    utterance.voice = bestVoice;
    utterance.lang = bestVoice.lang || 'es-CO';
  } else {
    utterance.lang = 'es-CO';
  }

  utterance.onend = () => {
    isSpeaking.value = false;
    
    // ── ITEM 2: Silence Buffer Dinámico (Resuelve eco y naturalidad) ──
    const wordCount = text.split(/\s+/).length || 1;
    const dynamicBuffer = Math.min(Math.max(wordCount * 50, 800), 2000);
    
    console.log(`[Lyra] Speech ended (${wordCount} words). Waiting ${dynamicBuffer}ms for eco dissipation...`);
    
    setTimeout(() => {
      if (isListening.value && recognition && !isSpeaking.value) {
        try { recognition.start(); } catch(e) {}
      }
    }, dynamicBuffer);
  };

  utterance.onerror = () => {
    isSpeaking.value = false;
    setTimeout(() => {
      if (isListening.value && recognition && !isSpeaking.value) {
        try { recognition.start(); } catch(e) {}
      }
    }, 1000);
  };

  synth.speak(utterance);
}

function stopSpeaking() {
  if (synth.speaking) {
    synth.cancel();
    isSpeaking.value = false;
    // Forzamos reinicio tras parada manual
    if (isListening.value && recognition) {
      setTimeout(() => {
        try { recognition.start(); } catch(e) {}
      }, 500);
    }
  }
}

// ─────────────────────────────────────────────
// COMPUTED
// ─────────────────────────────────────────────
const statusText = computed(() => {
  if (isMaintenance.value) return '🛠️ En mantenimiento';
  if (isListening.value) return '🎙️ Escuchando...';
  if (isProcessing.value) return '🔍 Procesando...';
  if (isSpeaking.value) return '🔊 Hablando...';
  return '💬 Listo para ayudarte';
});

const fabAriaLabel = computed(() => {
  if (isListening.value) return 'Asistente escuchando';
  if (isProcessing.value) return 'Asistente procesando';
  if (isSpeaking.value) return 'Asistente hablando';
  return 'Abrir asistente de voz';
});

const isOnMapView = computed(() => {
  return route.path === '/mapa' || route.name === 'MapExplorer';
});

const shouldSuggestMap = computed(() => {
  return propertiesCount.value > 0 && !isOnMapView.value;
});

const lastAssistantMessage = computed(() => {
  return [...conversationHistory.value].reverse().find(m => m.role === 'assistant');
});

// ─────────────────────────────────────────────
// ACTIONS
// ─────────────────────────────────────────────
function togglePanel() {
  unlockAudio();
  isOpen.value = !isOpen.value;
  if (isOpen.value) {
    nextTick(() => {
      if (window.matchMedia('(pointer: fine)').matches) textInputRef.value?.focus({ preventScroll: true });
      messagesContainer.value?.scrollTo({ top: messagesContainer.value.scrollHeight });
    });
  } else {
    // Stop everything when closing
    stopListening();
    synth?.cancel();
    isSpeaking.value = false;
  }
}

function toggleListening() {
  unlockAudio();
  if (isListening.value) {
    stopListening();
  } else {
    startListening();
  }
}

function startListening() {
  if (!recognition) return;
  playSound('start');
  error.value = null;
  liveTranscript.value = '';
  isListening.value = true;
  try {
    recognition.start();
  } catch (e) {
    console.warn('[VoiceAssistant] recognition start error:', e);
    isListening.value = false;
  }
}

function stopListening() {
  if (!recognition) return;
  isListening.value = false;
  liveTranscript.value = '';
  try {
    recognition.stop();
  } catch { /* already stopped */ }
}


function submitText(text: string, chipAction: string | null = null) {
  unlockAudio();
  const trimmed = (text || '').trim();
  if (!trimmed || isProcessing.value) return;
  
  if (isListening.value) {
    playSound('process');
  }

  transcript.value = trimmed;
  textInput.value = '';
  error.value = null;
  processQuery(trimmed, false, chipAction);
}

let retryCount = 0;

async function streamAssistantMessage(fullText: string) {
  isStreaming.value = true;
  streamingMessage.value = '';
  
  // Añadir al historial marcador de streaming
  const msgIndex = conversationHistory.value.length;
  conversationHistory.value.push({ role: 'assistant', content: '', streaming: true });

  const words = fullText.split(' ');
  for (let i = 0; i < words.length; i++) {
    streamingMessage.value += (i === 0 ? '' : ' ') + words[i];
    conversationHistory.value[msgIndex].content = streamingMessage.value;
    
    // Auto-scroll
    scrollToBottom();
    
    // Delay natural
    await new Promise(resolve => setTimeout(resolve, 40 + Math.random() * 30));
  }

  conversationHistory.value[msgIndex].streaming = false;
  isStreaming.value = false;
}

async function processQuery(text: string, skipHistory = false, chipAction: string | null = null) {
  if (isMaintenance.value) {
    handleError(maintenanceMessage.value || 'Lyra está en mantenimiento en este momento. Vuelve pronto.');
    return;
  }

  isProcessing.value = true;
  error.value = null;
  assistantMessage.value = '';
  propertiesCount.value = 0;
  activeFilters.value = {};
  needsClarification.value = false;
  suggestedChips.value = []; // Reset chips

  let userLat: number | null = null;
  let userLng: number | null = null;

  const lowerText = text.toLowerCase();
  const locationPhrases = [
    'mi ubicación', 'mi ubicacion', 'cerca de mí', 'cerca de mi', 'donde estoy',
    'propiedades cercanas', 'cerca de acá', 'cerca de aca', 
    'algo cerca', 'qué hay cerca', 'que hay cerca', 'por aquí', 'por aqui',
    'por acá', 'por aca', 'cerca a mi', 'mi zona', 'mi sector'
  ];
  const affirmationPhrases = ['si', 'sí', 'claro', 'dale', 'ya esta', 'ya está', 'activo', 'listo', 'hazlo'];
  
  const needsLocation = locationPhrases.some(phrase => lowerText.includes(phrase)) || 
                       (localStorage.getItem('lyra_awaiting_gps') === 'true' && affirmationPhrases.some(phrase => lowerText.includes(phrase)));

  if (needsLocation) {
    if (!navigator.geolocation) {
      handleError('Tu navegador no soporta geolocalización. ¿En qué ciudad deseas buscar?');
      isProcessing.value = false;
      localStorage.removeItem('lyra_awaiting_gps');
      return;
    }

    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 8000, enableHighAccuracy: true });
      });
      userLat = pos.coords.latitude;
      userLng = pos.coords.longitude;
      userCoordinates.value = { lat: userLat, lng: userLng };
      localStorage.removeItem('lyra_awaiting_gps');
    } catch (err) {
      handleError('Para mostrarte propiedades cercanas necesito tu ubicación. ¿Puedes activar el GPS en tu navegador?');
      isProcessing.value = false;
      return;
    }
  }

  try {
    const response = await api.post('/lyra/interpret', {
      text,
      session_id: sessionId,
      user_lat: userLat,
      user_lng: userLng,
      pending_suggestion: pendingSuggestion.value ?? null,
      suggested_city: suggestedCity.value ?? null,
      chip_action: chipAction,
      context: {
        last_city: lastSearchedCity.value,
        coordinates: userCoordinates.value
      }
    });

    const data = response.data;

    if (data.success) {
      // ── MAPA: PINES UNO A UNO (Canal paralelo) ───────────────────────
      if (data.properties && data.properties.length > 0) {
        // Emitir uno a uno con delay para el efecto visual
        const props = [...data.properties];
        propertiesCount.value = props.length;
        
        // Empezamos a soltar pines incluso antes de terminar de procesar el texto
        (async () => {
          for (let i = 0; i < props.length; i++) {
            eventBus.emit(EVENTS.VOICE_PROPERTIES_FOUND, [props[i]]);
            await new Promise(r => setTimeout(r, 150));
          }
        })();
      }

      // ── FILTROS Y MAPA ──────────────────────────────────────────────
      if (data.filters_applied) {
        eventBus.emit(EVENTS.VOICE_FILTERS_APPLIED, data.filters_applied);
        if (data.filters_applied.city) {
          lastSearchedCity.value = data.filters_applied.city;
        }
      }
      if (data.map_center) {
        if (!isOnMapView.value) {
          router.push({ name: 'MapExplorer' });
          setTimeout(() => {
            eventBus.emit(EVENTS.VOICE_MAP_CENTER, data.map_center);
          }, 800);
        } else {
          eventBus.emit(EVENTS.VOICE_MAP_CENTER, data.map_center);
        }
      }

      // ── TEXTO: STREAMING (Canal conversación) ────────────────────────
      isProcessing.value = false; // Paramos el spinner de carga para mostrar el streaming
      suggestedChips.value = data.suggested_chips || [];
      needsClarification.value = data.needs_clarification || false;
      
      // Actualizar estado de sugerencia pendiente basado en la respuesta
      pendingSuggestion.value = data.pending_suggestion || false;
      suggestedCity.value = data.suggested_city || null;
      
      // Si la respuesta fue exitosa y ya procesamos la sugerencia, limpiamos el flag
      if (data.success && !data.pending_suggestion) {
        pendingSuggestion.value = false;
        suggestedCity.value = null;
      }
      
      // Añadir mensaje del usuario al historial antes del streaming (si no es un evento automático)
      if (!skipHistory) {
        conversationHistory.value.push({ role: 'user', content: text });
      }
      
      await streamAssistantMessage(data.response_text || 'Listo.');

      // Feedback visual si Lyra responde mientras está minimizada
      if (isMinimized.value) {
        showPulse.value = true;
        setTimeout(() => showPulse.value = false, 3000);
      }

      // ── VOZ (Opcional por texto primero) ───────────────────────────
      if (autoSpeechEnabled.value) {
        speak(data.response_text || '');
      }

      // ── VOICE ACTIONS ───────────────────────────────────────────────
      if (data.voice_action) {
        const payload = data.voice_action_payload ?? {};

        switch (data.voice_action) {
          case 'auto_minimize':
            setTimeout(() => {
              isMinimized.value = true;
            }, data.auto_minimize_delay || 3000);
            break;

          case 'view_property':
            if (payload.id) {
              eventBus.emit(EVENTS.LYRA_VIEW_PROPERTY, { id: payload.id });
              if (!isOnMapView.value) {
                setTimeout(() => router.push({ name: 'PropertyDetail', params: { id: payload.id } }), 800);
              }
            }
            break;

          case 'open_visit_modal':
            if (payload && payload.id) {
              visitModalProperty.value = payload;
              showVisitModal.value = true;
              eventBus.emit(EVENTS.LYRA_OPEN_VISIT_MODAL, payload);
            }
            break;

          case 'auth_resume':
            const resumePayload = data.voice_action_payload ?? {};
            // ── ITEM: Persistir contexto completo y redirigir ─────────────
            sessionStorage.setItem('lyra_pending_auth_context', JSON.stringify({
              timestamp: Date.now(),
              property: resumePayload.property || visitModalProperty.value || (data.properties ? data.properties[0] : null),
              fecha: resumePayload.fecha || '',
              hora: resumePayload.hora || '',
              lastPath: route.fullPath
            }));
            localStorage.setItem('lyra_pending_resume_flag', 'true');
            
            router.push({ name: 'Login', query: { redirect: route.fullPath } });
            break;

          case 'enable_gps_tracking':
            eventBus.emit(EVENTS.LYRA_ENABLE_GPS);
            break;
        }
      }

      // ── REQUIRES LOCATION: auto GPS re-send ─────────────────────
      if (data.requires_location) {
        let gpsSuccess = false;
        // Auto-capture GPS and re-send the same request with coordinates
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              timeout: 8000,
              enableHighAccuracy: true,
            });
          });
          // Re-send with coordinates
          const retryResponse = await api.post('/lyra/interpret', {
            text,
            session_id: sessionId,
            user_lat: pos.coords.latitude,
            user_lng: pos.coords.longitude,
            pending_suggestion: pendingSuggestion.value ?? null,
            suggested_city: suggestedCity.value ?? null,
            chip_action: chipAction
          });
          const retryData = retryResponse.data;
          
          if (retryData.success && retryData.response_text) {
            gpsSuccess = true;
            // Update the last assistant message with the retry result
            if (conversationHistory.value.length > 0) {
              conversationHistory.value[conversationHistory.value.length - 1].content = retryData.response_text;
            }
            assistantMessage.value = retryData.response_text;
            propertiesCount.value = retryData.properties?.length ?? 0;
            activeFilters.value = retryData.filters_applied || {};

            if (retryData.properties && retryData.properties.length > 0) {
              eventBus.emit(EVENTS.VOICE_PROPERTIES_FOUND, retryData.properties);
            }
            if (retryData.filters_applied) {
              eventBus.emit(EVENTS.VOICE_FILTERS_APPLIED, retryData.filters_applied);
            }
            if (retryData.map_center) {
              if (!isOnMapView.value) {
                router.push({ name: 'MapExplorer' });
                setTimeout(() => eventBus.emit(EVENTS.VOICE_MAP_CENTER, retryData.map_center), 800);
              } else {
                eventBus.emit(EVENTS.VOICE_MAP_CENTER, retryData.map_center);
              }
            }
            
            // Handle actions from retry
            if (retryData.voice_action === 'enable_gps_tracking') {
              eventBus.emit(EVENTS.LYRA_ENABLE_GPS);
            }

            speak(retryData.response_text || '');
          }
        } catch {
          // GPS failed — fall back to original message
        }
        
        if (!gpsSuccess) {
          speak(data.response_text || '');
        }
      } else {
        // Normal flow (no location prompt)
        speak(data.response_text || '');
      }
      
      localStorage.removeItem('lyra_awaiting_gps');
      retryCount = 0;
    } else {
      handleError('No pude procesar tu solicitud. Inténtalo de nuevo.');
    }

  } catch (err: any) {
    console.error('[VoiceAssistant] API error:', err);

    // NUEVO: Manejo específico de mantenimiento (503)
    if (err.response?.status === 503 && err.response?.data?.maintenance) {
      retryCount = 0;
      isProcessing.value = false;
      handleError(err.response.data.message || 'Lyra está en mantenimiento en este momento. Vuelve pronto.');
      return;
    }

    // Retry once on network error
    if (retryCount < 1) {
      retryCount++;
      setTimeout(() => processQuery(text), 1500);
      return;
    }

    retryCount = 0;

    if (err.response?.status === 429) {
      handleError('Has hecho muchas consultas seguidas. Espera un momento e intenta de nuevo.');
    } else if (err.response?.status === 422) {
      handleError('No pude entender tu consulta. Intenta con otras palabras.');
    } else {
      handleError('Error de conexión. Verifica tu internet e intenta de nuevo.');
    }
  } finally {
    isProcessing.value = false;
    scrollToBottom();
  }
}

function handleError(msg: string) {
  error.value = msg;
  assistantMessage.value = '';
}


function navigateToMap() {
  router.push({ name: 'MapExplorer' });
  // Emit after a brief delay so the map component has time to mount
  setTimeout(() => {
    eventBus.emit(EVENTS.VOICE_NAVIGATE_MAP, true);
  }, 800);
}

const handleVisitConfirmed = ({ property: _property, date, time }: any) => {
    showVisitModal.value = false;
    
    // Formatear para enviar a Lyra y cerrar el flujo de cache
    const dateObj = new Date(date + 'T12:00:00');
    const dateFormatted = dateObj.toLocaleDateString('es-CO', {
        weekday: 'long', day: 'numeric', month: 'long'
    });
    const timeFormatted = time.substring(0, 5); // "10:00"
    
    // Enviar al backend de Lyra para que limpie los estados de cache
    submitText(`visita confirmada para el ${dateFormatted} a las ${timeFormatted}`);
};

const scrollToBottom = () => {
  if (!messagesContainer.value) return
  setTimeout(() => {
    if (messagesContainer.value) {
      messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight
    }
  }, 150)
}
watch(() => conversationHistory.value.length, scrollToBottom)

// ─────────────────────────────────────────────
// KEYBOARD SHORTCUT
// ─────────────────────────────────────────────
function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isOpen.value) {
    togglePanel();
  }
}

onMounted(() => {
  localStorage.removeItem('lyra_awaiting_gps');
  document.addEventListener('keydown', handleKeydown);
  if (synth) synth.getVoices();

  // VisualViewport logic for Mobile Keyboard

  // Bug 1 Fix: Limpiar estilos inline al volver a desktop

  // ── ITEM: Suscripción a Pusher para auto-retomar (Item 2) ────────
  const echo = (window as any).Echo;
  if (echo) {
    // Escuchamos en un canal público basado en la sesión para el evento de auth
    echo.channel(`lyra-auth-${sessionId}`)
      .listen('.user.authenticated', (data: any) => {
        console.log('[Lyra] Pusher: Usuario autenticado detectado!', data);
        handlePostLoginResume();
      });
  }

  // ── Escuchar evento de login interno ───────────────────────────
  eventBus.on(EVENTS.USER_LOGGED_IN, handlePostLoginResume);

  // ── Si el usuario acaba de volver del login ───────────────────
  const hasPendingResume = localStorage.getItem('lyra_pending_resume_flag');
  if (hasPendingResume && authService.isAuthenticated()) {
    localStorage.removeItem('lyra_pending_resume_flag');
    resumeAfterAuth();
  }
});
async function resumeAfterAuth() {
  const contextRaw = sessionStorage.getItem('lyra_pending_auth_context');
  if (!contextRaw) return;

  const context = JSON.parse(contextRaw);
  const now = Date.now();

  // ── ITEM 1: TTL 10 minutos ─────────────────────────────────────
  if (now - (context.timestamp || 0) > 600000) {
    console.log('[Lyra] Contexto expirado (>10m). limpieza.');
    sessionStorage.removeItem('lyra_pending_auth_context');
    localStorage.removeItem('lyra_pending_resume_flag');
    return;
  }

  console.log('[Lyra] Bypass NLP: Ejecutando acción directa post-login.');

  // Preparar UI
  isOpen.value = true;
  isMinimized.value = false;
  isProcessing.value = true;

  try {
    const response = await api.post('/lyra/execute', {
      action: 'agendar_visita',
      session_id: sessionId,
      payload: {
        property: context.property,
        fecha: context.fecha,
        hora: context.hora
      }
    });

    const data = response.data;
    
    // Simular que Lyra habla y muestra el mensaje técnico como respuesta final
    conversationHistory.value.push({
      role: 'assistant',
      content: data.response_text
    });

    if (data.response_speech) {
      speak(data.response_speech);
    }

    // Limpiar banderas
    sessionStorage.removeItem('lyra_pending_auth_context');
    localStorage.removeItem('lyra_pending_resume_flag');

  } catch (error) {
    console.error('[Lyra] Error en ejecución directa:', error);
    conversationHistory.value.push({
      role: 'assistant',
      content: 'Hubo un problema al enviar tu solicitud automáticamente. Por favor, dime de nuevo: "Agendar visita".'
    });
  } finally {
    isProcessing.value = false;
  }
}

function handlePostLoginResume() {
  const hasPendingResume = localStorage.getItem('lyra_pending_resume_flag');
  if (hasPendingResume) {
    localStorage.removeItem('lyra_pending_resume_flag');
    resumeAfterAuth();
  }
}

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown);
  eventBus.off(EVENTS.USER_LOGGED_IN, handlePostLoginResume);
  

  
  stopListening();
  synth?.cancel();
});

// ─────────────────────────────────────────────
// UI del asistente (mismo diseño que NexiService: lyra.css)
// ─────────────────────────────────────────────
const LYRA_MEMOJI = '/media/app/lyra-memoji.png';
const onMemojiError = (e: Event) => {
  (e.target as HTMLImageElement).style.visibility = 'hidden';
};

const SUGGESTIONS = [
  { id: 'map', icon: 'map', title: 'Explorar el mapa', hint: 'Ve propiedades cerca de ti', prompt: 'Muéstrame el mapa' },
  { id: 'apto', icon: 'building', title: 'Apartamento en Santa Marta', hint: 'Cerca al mar', prompt: 'Busco un apartamento en Santa Marta cerca al mar' },
  { id: 'casas', icon: 'home', title: 'Casas en Medellín', hint: 'Amplias y por menos de 4 millones', prompt: 'Casas amplias en Medellín por menos de 4 millones' },
  { id: 'help', icon: 'sparkles', title: '¿Qué puedes hacer?', hint: 'Conoce lo que sé hacer', prompt: '¿Qué puedes hacer?' },
];

const buildInvites = (): Invite[] => [
  { id: 'quiet', variant: 'quiet', text: '¿Buscas una propiedad? Te ayudo a encontrarla.' },
  { id: 'card', variant: 'card', eyebrow: 'Lyra · Asistente', text: 'Estoy aquí para resolver tus dudas', cta: 'Hablemos' },
  { id: 'chips', variant: 'chips', text: '¿Qué te gustaría hacer?', chips: [
    { label: 'Ver el mapa', prompt: 'Muéstrame el mapa' },
    { label: 'Casas en Medellín', prompt: 'Casas amplias en Medellín por menos de 4 millones' },
  ] },
  { id: 'tinted', variant: 'tinted', icon: 'map', text: 'Encuentra propiedades cerca de ti, directo en el mapa' },
  { id: 'typing', variant: 'typing', text: 'Pregúntame por ciudad, precio o tipo de inmueble' },
];

const inviteEnabled = computed(() => !isOpen.value && !isMaintenance.value);
const { current: invite, hold: holdInvite, release: releaseInvite, mute: muteInvites, engage: engageInvites } =
  useLyraInvites(inviteEnabled, buildInvites);
watch(isOpen, (open) => { if (open) engageInvites(); });

const inviteTyped = ref(true);
watch(invite, (inv) => {
  if (inv?.variant !== 'typing') { inviteTyped.value = true; return; }
  inviteTyped.value = false;
  window.setTimeout(() => { inviteTyped.value = true; }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1100);
});

function openWithPrompt(prompt: string) {
  if (!isOpen.value) togglePanel();
  nextTick(() => submitText(prompt));
}

const statusState = computed(() =>
  isMaintenance.value ? 'offline' : isSpeaking.value ? 'speaking' : isListening.value ? 'listening' : 'online');
const statusLabel = computed(() =>
  ({ offline: 'Sin conexión', speaking: 'Hablando…', listening: 'Escuchando…', online: 'En línea' } as Record<string, string>)[statusState.value]);
const userStarted = computed(() => conversationHistory.value.some((m) => m.role === 'user'));
const lastIdx = computed(() => conversationHistory.value.length - 1);
const lastIsUser = computed(() => conversationHistory.value[lastIdx.value]?.role === 'user');
const voiceSupported = !!synth;

function toggleVoice() {
  autoSpeechEnabled.value = !autoSpeechEnabled.value;
  if (!autoSpeechEnabled.value) stopSpeaking();
}

function growInput() {
  const el = textInputRef.value;
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
}
watch(textInput, () => nextTick(growInput));

function onEnter(e: KeyboardEvent) {
  if (e.isComposing) return;
  e.preventDefault();
  if (!isProcessing.value && !isListening.value && textInput.value.trim()) submitText(textInput.value);
}

// Móvil: la hoja sigue al viewport visual (teclado virtual) y la página de detrás no se desplaza.
let prevOverflow: string | null = null;
function applyViewport() {
  const el = vaPanelRef.value;
  const vv = window.visualViewport;
  const mobile = window.matchMedia('(max-width: 639.98px)').matches;
  if (el) {
    if (mobile && vv) {
      el.style.setProperty('--lx-vh', `${vv.height}px`);
      el.style.setProperty('--lx-vt', `${vv.offsetTop}px`);
    } else {
      el.style.removeProperty('--lx-vh');
      el.style.removeProperty('--lx-vt');
    }
  }
  if (isOpen.value && mobile && prevOverflow === null) {
    prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  } else if ((!isOpen.value || !mobile) && prevOverflow !== null) {
    document.body.style.overflow = prevOverflow;
    prevOverflow = null;
  }
}
watch(isOpen, () => nextTick(applyViewport));
onMounted(() => {
  window.visualViewport?.addEventListener('resize', applyViewport);
  window.visualViewport?.addEventListener('scroll', applyViewport);
});
onUnmounted(() => {
  window.visualViewport?.removeEventListener('resize', applyViewport);
  window.visualViewport?.removeEventListener('scroll', applyViewport);
  if (prevOverflow !== null) document.body.style.overflow = prevOverflow;
});
</script>

<style>
/* Entradas y salidas del asistente (el resto del diseño vive en assets/css/lyra.css) */
.lx-panel-enter-active { transition: opacity 0.3s cubic-bezier(0.2, 0.8, 0.2, 1), transform 0.42s cubic-bezier(0.2, 0.8, 0.2, 1); }
.lx-panel-leave-active { transition: opacity 0.18s ease-in, transform 0.18s ease-in; }
.lx-panel-enter-from { opacity: 0; transform: translateY(16px) scale(0.92); }
.lx-panel-leave-to { opacity: 0; transform: translateY(10px) scale(0.96); }
.lx-pop-enter-active { transition: opacity 0.3s cubic-bezier(0.2, 0.8, 0.2, 1), transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1); }
.lx-pop-leave-active { transition: opacity 0.18s ease, transform 0.18s ease; }
.lx-pop-enter-from { opacity: 0; transform: translateY(10px) scale(0.94); }
.lx-pop-leave-to { opacity: 0; transform: translateY(6px) scale(0.97); }
.lx-fade-enter-active, .lx-fade-leave-active { transition: opacity 0.2s ease; }
.lx-fade-enter-from, .lx-fade-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .lx-panel-enter-from, .lx-panel-leave-to, .lx-pop-enter-from, .lx-pop-leave-to { transform: none; }
}
</style>
