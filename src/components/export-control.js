import {
  DEFAULT_EXPORT_SIZE,
  MAX_EXPORT_SIZE,
  MIN_EXPORT_SIZE,
} from '../config.js';
import { exportSpiralImage } from '../render/export-image.js';

const IMAGE_FILENAME = 'ulam-spiral.png';
const EXPORT_ERROR_MESSAGE =
  'Image is too large for this browser. Try a smaller size.';

function normalizeDimension(value, fallback) {
  const trimmed = String(value).trim();
  if (trimmed === '') return fallback;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(MAX_EXPORT_SIZE, Math.max(MIN_EXPORT_SIZE, Math.round(parsed)));
}

function waitForPaint() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(resolve);
    });
  });
}

export function initExportControl(root, store, layout, getTheme, setError) {
  const widthInput = root.querySelector('[data-export-width]');
  const heightInput = root.querySelector('[data-export-height]');
  const downloadButton = root.querySelector('[data-action="export-image"]');

  let width = DEFAULT_EXPORT_SIZE;
  let height = DEFAULT_EXPORT_SIZE;
  let exporting = false;

  function syncUI() {
    widthInput.value = String(width);
    heightInput.value = String(height);
  }

  function commitDimensions() {
    width = normalizeDimension(widthInput.value, width);
    height = normalizeDimension(heightInput.value, height);
    syncUI();
  }

  function bindInput(input) {
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      commitDimensions();
    });

    input.addEventListener('blur', () => {
      commitDimensions();
    });
  }

  bindInput(widthInput);
  bindInput(heightInput);

  downloadButton.addEventListener('click', async () => {
    if (exporting) return;

    commitDimensions();
    setError('');
    exporting = true;
    downloadButton.disabled = true;
    downloadButton.textContent = 'Exporting…';

    try {
      await waitForPaint();
      const blob = await exportSpiralImage(
        layout,
        store.get(),
        getTheme(),
        width,
        height
      );

      if (!blob) {
        setError(EXPORT_ERROR_MESSAGE);
        return;
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = IMAGE_FILENAME;
      link.click();
      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    } catch {
      setError(EXPORT_ERROR_MESSAGE);
    } finally {
      exporting = false;
      downloadButton.disabled = false;
      downloadButton.textContent = 'Export image';
    }
  });

  syncUI();
}
