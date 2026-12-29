const DEFAULT_CUSTOM_COLOR = '#d9772b';

function isHexColor(value) {
  return typeof value === 'string' && value.startsWith('#');
}

export function initColorControl(root, store) {
  const radios = Array.from(root.querySelectorAll('input[name="color"]'));
  const customSwatch = root.querySelector('[data-swatch-custom]');
  const picker = customSwatch.querySelector('.swatch-picker');

  const initialColor = store.get().color;
  let lastCustomColor = isHexColor(initialColor)
    ? initialColor
    : DEFAULT_CUSTOM_COLOR;
  let hasChosenCustom = isHexColor(initialColor);

  function syncUI(state) {
    for (const radio of radios) {
      radio.checked = radio.value === state.color;
    }

    if (isHexColor(state.color)) {
      lastCustomColor = state.color;
      hasChosenCustom = true;
      customSwatch.dataset.checked = '';
      picker.setAttribute(
        'aria-label',
        `Custom color, ${state.color}, selected`
      );
    } else {
      delete customSwatch.dataset.checked;
      picker.setAttribute(
        'aria-label',
        hasChosenCustom ? `Custom color, ${lastCustomColor}` : 'Custom color'
      );
    }

    picker.value = lastCustomColor;
    customSwatch.style.setProperty('--swatch-color', lastCustomColor);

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
    lastCustomColor = picker.value.toLowerCase();
    store.set({ color: lastCustomColor });
  }

  picker.addEventListener('input', handleCustomPick);
  picker.addEventListener('change', handleCustomPick);

  function reset() {
    lastCustomColor = DEFAULT_CUSTOM_COLOR;
    hasChosenCustom = false;
    syncUI(store.get());
  }

  syncUI(store.get());

  store.subscribe((state, prevState) => {
    if (state.color !== prevState.color) {
      syncUI(state);
    }
  });

  return { reset };
}
