import { defaultSettings } from '../state/settings.js';

export function initColorControl(root, store) {
  const radios = Array.from(root.querySelectorAll('input[name="color"]'));
  const customSwatch = root.querySelector('[data-swatch-custom]');
  const picker = customSwatch.querySelector('.swatch-picker');

  let hasChosenCustom = store.get().color === 'custom';

  function syncUI(state) {
    for (const radio of radios) {
      radio.checked = radio.value === state.color;
    }

    picker.value = state.customColor;
    customSwatch.style.setProperty('--swatch-color', state.customColor);

    if (state.color === 'custom') {
      hasChosenCustom = true;
      customSwatch.dataset.checked = '';
    } else {
      delete customSwatch.dataset.checked;
      if (state.customColor === defaultSettings.customColor) {
        hasChosenCustom = false;
      }
    }

    if (hasChosenCustom) {
      customSwatch.dataset.chosen = '';
    } else {
      delete customSwatch.dataset.chosen;
    }
  }

  for (const radio of radios) {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      store.set({ color: radio.value });
    });
  }

  function handleCustomPick() {
    hasChosenCustom = true;
    store.set({
      color: 'custom',
      customColor: picker.value.toLowerCase(),
    });
  }

  picker.addEventListener('input', handleCustomPick);
  picker.addEventListener('change', handleCustomPick);

  syncUI(store.get());

  store.subscribe((state, prevState) => {
    if (
      state.color !== prevState.color ||
      state.customColor !== prevState.customColor
    ) {
      syncUI(state);
    }
  });
}
