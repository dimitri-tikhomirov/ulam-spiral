import { MAX_SIZE, MIN_SIZE } from '../config.js';
import { normalizeSize } from '../state/settings.js';

export function initSizeControl(root, store) {
  const slider = root.querySelector('#size-slider');
  const numberInput = root.querySelector('[data-size-input]');

  let pendingRaf = 0;
  let pendingSize = null;

  function cancelPending() {
    if (pendingRaf !== 0) {
      cancelAnimationFrame(pendingRaf);
      pendingRaf = 0;
    }
    pendingSize = null;
  }

  function scheduleSize(nextSize) {
    pendingSize = nextSize;
    if (pendingRaf !== 0) return;

    pendingRaf = requestAnimationFrame(() => {
      pendingRaf = 0;
      const value = pendingSize;
      pendingSize = null;
      if (value !== null) {
        store.set({ size: value });
      }
    });
  }

  function syncUI(size) {
    const percent = ((size - MIN_SIZE) / (MAX_SIZE - MIN_SIZE)) * 100;
    slider.value = String(size);
    slider.style.setProperty('--slider-progress', `${percent}%`);
    numberInput.value = String(size);
  }

  function commitNumberInput() {
    cancelPending();
    if (numberInput.value.trim() === '') {
      syncUI(store.get().size);
      return;
    }
    const nextSize = normalizeSize(numberInput.value);
    syncUI(nextSize);
    store.set({ size: nextSize });
  }

  slider.addEventListener('input', () => {
    const nextSize = normalizeSize(slider.value);
    syncUI(nextSize);
    scheduleSize(nextSize);
  });

  numberInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    commitNumberInput();
  });

  numberInput.addEventListener('blur', () => {
    commitNumberInput();
  });

  syncUI(store.get().size);

  store.subscribe((state, prevState) => {
    if (state.size !== prevState.size) {
      cancelPending();
      syncUI(state.size);
    }
  });
}
