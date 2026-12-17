import { initColorControl } from './color-control.js';
import { initSizeControl } from './size-control.js';

export function initSettingsPanel(root, store) {
  initSizeControl(root, store);
  initColorControl(root, store);

  const rotationRadios = Array.from(
    root.querySelectorAll('input[name="rotation"]')
  );
  const showNumbersCheckbox = root.querySelector('input[name="showNumbers"]');

  function syncUI(state) {
    for (const radio of rotationRadios) {
      radio.checked = radio.value === state.rotation;
    }
    showNumbersCheckbox.checked = state.showNumbers;
  }

  for (const radio of rotationRadios) {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      store.set({ rotation: radio.value });
    });
  }

  showNumbersCheckbox.addEventListener('change', () => {
    store.set({ showNumbers: showNumbersCheckbox.checked });
  });

  syncUI(store.get());

  store.subscribe((state, prevState) => {
    if (
      state.rotation !== prevState.rotation ||
      state.showNumbers !== prevState.showNumbers
    ) {
      syncUI(state);
    }
  });
}
