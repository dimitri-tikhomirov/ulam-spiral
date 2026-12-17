import { areDefaultSettings, defaultSettings } from '../state/settings.js';
import { initColorControl } from './color-control.js';
import { initSizeControl } from './size-control.js';

export function initSettingsPanel(root, store, view, onResetView) {
  initSizeControl(root, store);
  initColorControl(root, store);

  const rotationRadios = Array.from(
    root.querySelectorAll('input[name="rotation"]')
  );
  const startDirectionRadios = Array.from(
    root.querySelectorAll('input[name="startDirection"]')
  );
  const showNumbersCheckbox = root.querySelector('input[name="showNumbers"]');
  const themeRadios = Array.from(root.querySelectorAll('input[name="theme"]'));
  const resetViewButton = root.querySelector('[data-action="reset-view"]');
  const resetSettingsButton = root.querySelector(
    '[data-action="reset-settings"]'
  );

  function syncUI(state) {
    for (const radio of rotationRadios) {
      radio.checked = radio.value === state.rotation;
    }
    for (const radio of startDirectionRadios) {
      radio.checked = radio.value === state.startDirection;
    }
    showNumbersCheckbox.checked = state.showNumbers;
    for (const radio of themeRadios) {
      radio.checked = radio.value === state.theme;
    }
    resetSettingsButton.disabled = areDefaultSettings(state);
  }

  function syncViewActions() {
    resetViewButton.disabled = view.getState().isDefault;
  }

  for (const radio of rotationRadios) {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      store.set({ rotation: radio.value });
    });
  }

  for (const radio of startDirectionRadios) {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      store.set({ startDirection: radio.value });
    });
  }

  showNumbersCheckbox.addEventListener('change', () => {
    store.set({ showNumbers: showNumbersCheckbox.checked });
  });

  for (const radio of themeRadios) {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      store.set({ theme: radio.value });
    });
  }

  resetViewButton.addEventListener('click', () => {
    view.reset();
    onResetView();
  });

  resetSettingsButton.addEventListener('click', () => {
    store.set(defaultSettings);
  });

  syncUI(store.get());
  syncViewActions();

  view.subscribe(syncViewActions);

  store.subscribe((state) => {
    syncUI(state);
  });
}
