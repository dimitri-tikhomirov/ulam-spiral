import { MAX_SIZE, MIN_SIZE } from '../config.js';
import { normalizeSize } from '../state/settings.js';

export function initSizeControl(root, store) {
  const slider = root.querySelector('#size-slider');
  const numberInput = root.querySelector('[data-size-input]');

  function syncUI(size) {
    const percent = ((size - MIN_SIZE) / (MAX_SIZE - MIN_SIZE)) * 100;
    slider.value = String(size);
    slider.style.setProperty('--slider-progress', `${percent}%`);
    numberInput.value = String(size);
  }

  function commitNumberInput() {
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
    store.set({ size: nextSize });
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
      syncUI(state.size);
    }
  });
}
