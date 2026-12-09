import { ref, watch, onUnmounted, type Ref } from 'vue';

/**
 * Invitaciones junto al lanzador (misma lógica que NexiService).
 *  - nunca con el chat abierto ni si el usuario ya lo abrió en esta sesión;
 *  - la primera tarda ~14 s, luego una pausa larga y máximo tres por sesión;
 *  - se pausan con la pestaña oculta o mientras el usuario escribe en otro campo;
 *  - la × las silencia durante una semana (localStorage).
 */
export type InviteVariant = 'quiet' | 'card' | 'chips' | 'tinted' | 'typing';

export interface InviteChip { label: string; prompt: string }
export interface Invite {
  id: string;
  variant: InviteVariant;
  text: string;
  eyebrow?: string;
  cta?: string;
  chips?: InviteChip[];
  icon?: string;
}

const MUTE_KEY = 'lyra_invites_muted_until';
const COUNT_KEY = 'lyra_invites_shown';
const INDEX_KEY = 'lyra_invites_next';
const ENGAGED_KEY = 'lyra_invites_engaged';

const FIRST_DELAY_MS = 14_000;
const VISIBLE_MS = 9_000;
const GAP_MS = 55_000;
const RETRY_MS = 8_000;
const MAX_PER_SESSION = 3;
const MUTE_DAYS = 7;

const read = (store: Storage, key: string) => { try { return store.getItem(key); } catch { return null; } };
const write = (store: Storage, key: string, value: string) => { try { store.setItem(key, value); } catch { /* sin almacenamiento */ } };

const isMuted = () => Number(read(localStorage, MUTE_KEY) || 0) > Date.now();
const isEngaged = () => read(sessionStorage, ENGAGED_KEY) === '1';
const shownCount = () => Number(read(sessionStorage, COUNT_KEY) || 0);

const userIsTyping = () => {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
};

export function useLyraInvites(enabled: Ref<boolean>, getInvites: () => Invite[]) {
  const current = ref<Invite | null>(null);
  let showTimer: number | undefined;
  let hideTimer: number | undefined;

  const clearTimers = () => { window.clearTimeout(showTimer); window.clearTimeout(hideTimer); };
  const schedule = (delay: number, run: () => void) => { window.clearTimeout(showTimer); showTimer = window.setTimeout(run, delay); };

  watch(enabled, (on, _old, onCleanup) => {
    if (!on || isMuted() || isEngaged() || getInvites().length === 0) { current.value = null; return; }
    let cancelled = false;

    const tryShow = () => {
      if (cancelled || shownCount() >= MAX_PER_SESSION) return;
      if (document.hidden || userIsTyping()) { schedule(RETRY_MS, tryShow); return; }
      const list = getInvites();
      const idx = Number(read(sessionStorage, INDEX_KEY) || 0) % list.length;
      write(sessionStorage, INDEX_KEY, String(idx + 1));
      write(sessionStorage, COUNT_KEY, String(shownCount() + 1));
      current.value = list[idx];
      hideTimer = window.setTimeout(() => {
        current.value = null;
        if (shownCount() < MAX_PER_SESSION) schedule(GAP_MS, tryShow);
      }, VISIBLE_MS);
    };

    schedule(FIRST_DELAY_MS, tryShow);
    onCleanup(() => { cancelled = true; clearTimers(); current.value = null; });
  }, { immediate: true });

  /** El usuario está leyendo la invitación: no se retira bajo su cursor. */
  const hold = () => window.clearTimeout(hideTimer);
  const release = () => { window.clearTimeout(hideTimer); hideTimer = window.setTimeout(() => { current.value = null; }, 3_500); };
  const mute = () => { write(localStorage, MUTE_KEY, String(Date.now() + MUTE_DAYS * 86_400_000)); clearTimers(); current.value = null; };
  const engage = () => { write(sessionStorage, ENGAGED_KEY, '1'); clearTimers(); current.value = null; };

  onUnmounted(clearTimers);
  return { current, hold, release, mute, engage };
}
