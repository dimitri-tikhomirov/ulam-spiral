import {
  areDefaultSettings,
  defaultSettings,
  parseSettings,
  serializeSettings,
} from '../state/settings.js';
import { initColorControl } from './color-control.js';
import { initDivisorControls } from './divisor-controls.js';
import { initExportControl } from './export-control.js';
import { initSizeControl } from './size-control.js';

const SETTINGS_FILENAME = 'ulam-spiral-settings.json';
const MAX_SETTINGS_FILE_BYTES = 100 * 1024;

export function initSettingsPanel(
  root,
  store,
  view,
  layout,
  getTheme,
  onResetView
) {
  initSizeControl(root, store);
  const colorControl = initColorControl(root, store);
  initDivisorControls(root, store);

  const toggleButton = root.querySelector('[data-settings-toggle]');
  const bodyEl = root.querySelector('.settings-body');
  const rotationRadios = Array.from(
    root.querySelectorAll('input[name="rotation"]')
  );
  const startDirectionRadios = Array.from(
    root.querySelectorAll('input[name="startDirection"]')
  );
  const circleModeRadios = Array.from(
    root.querySelectorAll('input[name="circleMode"]')
  );
  const showNumbersToggle = root.querySelector('input[name="showNumbers"]');
  const showGridToggle = root.querySelector('input[name="showGrid"]');
  const themeRadios = Array.from(root.querySelectorAll('input[name="theme"]'));
  const exportSettingsButton = root.querySelector(
    '[data-action="export-settings"]'
  );
  const importSettingsButton = root.querySelector(
    '[data-action="import-settings"]'
  );
  const resetViewButton = root.querySelector('[data-action="reset-view"]');
  const resetSettingsButton = root.querySelector(
    '[data-action="reset-settings"]'
  );
  const fileInput = root.querySelector('[data-settings-file]');
  const errorEl = root.querySelector('[data-settings-error]');

  function setError(message) {
    if (!message) {
      errorEl.hidden = true;
      errorEl.textContent = '';
      return;
    }
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  initExportControl(root, store, layout, getTheme, setError);

  function syncUI(state) {
    for (const radio of rotationRadios) {
      radio.checked = radio.value === state.rotation;
    }
    for (const radio of startDirectionRadios) {
      radio.checked = radio.value === state.startDirection;
    }
    for (const radio of circleModeRadios) {
      radio.checked = radio.value === state.circleMode;
    }
    showNumbersToggle.checked = state.showNumbers;
    showGridToggle.checked = state.showGrid;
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

  for (const radio of circleModeRadios) {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      store.set({ circleMode: radio.value });
    });
  }

  showNumbersToggle.addEventListener('change', () => {
    store.set({ showNumbers: showNumbersToggle.checked });
  });

  showGridToggle.addEventListener('change', () => {
    store.set({ showGrid: showGridToggle.checked });
  });

  for (const radio of themeRadios) {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      store.set({ theme: radio.value });
    });
  }

  exportSettingsButton.addEventListener('click', () => {
    setError('');
    const json = serializeSettings(store.get());
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = SETTINGS_FILENAME;
    link.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  });

  importSettingsButton.addEventListener('click', () => {
    setError('');
    fileInput.click();
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;

    if (file.size > MAX_SETTINGS_FILE_BYTES) {
      setError('Settings file is too large. Choose a valid JSON settings file.');
      return;
    }

    try {
      const text = await file.text();
      const nextSettings = parseSettings(text);
      setError('');
      store.set(nextSettings);
    } catch {
      setError('Could not import settings. Choose a valid JSON settings file.');
    }
  });

  resetViewButton.addEventListener('click', () => {
    view.reset();
    onResetView();
  });

  resetSettingsButton.addEventListener('click', () => {
    setError('');
    store.set(defaultSettings);
    colorControl.reset();
  });

  function setCollapsed(collapsed) {
    if (collapsed) {
      root.dataset.collapsed = '';
      bodyEl.hidden = true;
      toggleButton.setAttribute('aria-expanded', 'false');
      return;
    }

    delete root.dataset.collapsed;
    bodyEl.hidden = false;
    toggleButton.setAttribute('aria-expanded', 'true');
  }

  toggleButton.addEventListener('click', () => {
    setCollapsed(!('collapsed' in root.dataset));
  });

  setCollapsed(window.matchMedia('(max-width: 640px)').matches);
  root.dataset.ready = '';

  syncUI(store.get());
  syncViewActions();

  view.subscribe(syncViewActions);

  store.subscribe((state) => {
    syncUI(state);
  });
}
