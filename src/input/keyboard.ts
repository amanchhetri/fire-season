import { useFires } from '../state/store';

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(t.tagName) || t.getAttribute('role') === 'slider');

/** Space toggles play; Left/Right step the window by its length. Ignored while a control has the key. */
export function installKeyboard(target: Window = window): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;
    // A modal (About the data) has the keyboard while it is open.
    if (typeof document !== 'undefined' && document.querySelector('dialog[open]')) return;
    const s = useFires.getState();
    if (e.key === ' ' || e.code === 'Space') {
      // A focused button handles Space itself (it clicks).
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      s.togglePlay();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      if (s.time.mode !== 'window') return;
      e.preventDefault();
      s.stepWindow(e.key === 'ArrowRight' ? 1 : -1);
    }
  };
  target.addEventListener('keydown', onKey);
  return () => target.removeEventListener('keydown', onKey);
}
