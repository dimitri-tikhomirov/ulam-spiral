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

  function createScheduler(key) {
    let rafId = 0;
    let pendingValue = null;

    function cancel() {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      pendingValue = null;
    }

    function schedule(value) {
      pendingValue = value;
      if (rafId !== 0) return;

      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const next = pendingValue;
        pendingValue = null;
        if (next !== null) {
          store.set({ [key]: next });
        }
      });
    }

    return { cancel, schedule };
  }

  const opacityScheduler = createScheduler('opacity');
  const circleSizeScheduler = createScheduler('circleSize');

  opacitySlider.addEventListener('input', () => {
    const nextOpacity = normalizeOpacity(opacitySlider.value);
    syncOpacity(nextOpacity);
    opacityScheduler.schedule(nextOpacity);
  });

  circleSizeSlider.addEventListener('input', () => {
    const nextCircleSize = normalizeCircleSize(circleSizeSlider.value);
    syncCircleSize(nextCircleSize);
    circleSizeScheduler.schedule(nextCircleSize);
  });

  const initialState = store.get();
  syncOpacity(initialState.opacity);
  syncCircleSize(initialState.circleSize);
  syncDisabled(initialState.circleMode);

  store.subscribe((state, prevState) => {
    if (state.opacity !== prevState.opacity) {
      opacityScheduler.cancel();
      syncOpacity(state.opacity);
    }
    if (state.circleSize !== prevState.circleSize) {
      circleSizeScheduler.cancel();
      syncCircleSize(state.circleSize);
    }
    if (state.circleMode !== prevState.circleMode) {
      syncDisabled(state.circleMode);
    }
  });
}
