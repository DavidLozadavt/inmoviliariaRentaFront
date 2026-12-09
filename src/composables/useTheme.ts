import { ref } from 'vue';

const KEY = 'nexiliving_theme';
const stored = localStorage.getItem(KEY);
const isDark = ref(stored ? stored === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches);

function apply() {
  const root = document.documentElement;
  root.classList.toggle('dark', isDark.value);
  root.style.colorScheme = isDark.value ? 'dark' : 'light';
}
apply();

export function useTheme() {
  const toggleTheme = () => {
    isDark.value = !isDark.value;
    localStorage.setItem(KEY, isDark.value ? 'dark' : 'light');
    apply();
  };
  return { isDark, toggleTheme };
}
