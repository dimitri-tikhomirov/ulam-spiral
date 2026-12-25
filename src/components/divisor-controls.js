import {
  MAX_CIRCLE_SIZE,
  MAX_OPACITY,
  MIN_CIRCLE_SIZE,
  MIN_OPACITY,
} from '../config.js';
import { normalizeCircleSize, normalizeOpacity } from '../state/settings.js';

export function initDivisorControls(root, store) {
  const opacitySlider = root.querySelector('#opacity-slider');
  const opacityField = opacitySlider.closest('.field');
  const opacityValue = root.querySelector('[data-opacity-value]');

  const circleSizeSlider = root.querySelector('#circle-size-slider');
  const circleSizeField = circleSizeSlider.closest('.field');
  const circleSizeValue = root.querySelector('[data-circle-size-value]');

  function syncOpacity(opacity) {
    const percent =
      ((opacity - MIN_OPACITY) / (MAX_OPACITY - MIN_OPACITY)) * 100;
    opacitySlider.value = String(opacity);
    opacitySlider.style.setProperty('--slider-progress', `${percent}%`);
    opacityValue.textContent = opacity.toFixed(2);
  }

  function syncCircleSize(circleSize) {
    const percent =
      ((circleSize - MIN_CIRCLE_SIZE) / (MAX_CIRCLE_SIZE - MIN_CIRCLE_SIZE)) *
      100;
    circleSizeSlider.value = String(circleSize);
    circleSizeSlider.style.setProperty('--slider-progress', `${percent}%`);
    circleSizeValue.textContent = circleSize.toFixed(3);
  }

  function syncDisabled(circleMode) {
    const disabled = circleMode === 'primes';
    opacitySlider.disabled = disabled;
    circleSizeSlider.disabled = disabled;

    if (disabled) {
      opacityField.dataset.disabled = '';
      circleSizeField.dataset.disabled = '';
    } else {
      delete opacityField.dataset.disabled;
      delete circleSizeField.dataset.disabled;
    }
  }

  opacitySlider.addEventListener('input', () => {
    const nextOpacity = normalizeOpacity(opacitySlider.value);
    syncOpacity(nextOpacity);
    store.set({ opacity: nextOpacity });
  });

  circleSizeSlider.addEventListener('input', () => {
    const nextCircleSize = normalizeCircleSize(circleSizeSlider.value);
    syncCircleSize(nextCircleSize);
    store.set({ circleSize: nextCircleSize });
  });

  const initialState = store.get();
  syncOpacity(initialState.opacity);
  syncCircleSize(initialState.circleSize);
  syncDisabled(initialState.circleMode);

  store.subscribe((state, prevState) => {
    if (state.opacity !== prevState.opacity) {
      syncOpacity(state.opacity);
    }
    if (state.circleSize !== prevState.circleSize) {
      syncCircleSize(state.circleSize);
    }
    if (state.circleMode !== prevState.circleMode) {
      syncDisabled(state.circleMode);
    }
  });
}
