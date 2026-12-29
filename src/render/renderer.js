import { DETAIL_MIN_CELL, HOVER_RING_MIN_CELL } from '../config.js';
import { drawDetail, resetDigitWidthCache } from './draw-detail.js';
import { drawOverview } from './draw-overview.js';

export function createRenderer(
  canvas,
  view,
  layout,
  getSettings,
  getTheme,
  onResize
) {
  const ctx = canvas.getContext('2d');
  let dpr = window.devicePixelRatio || 1;
  let hoveredCell = null;
  let rafId = 0;

  function syncCanvasSize() {
    dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    const targetWidth = Math.round(width * dpr);
    const targetHeight = Math.round(height * dpr);

    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }

    view.resize(width, height);
  }

  function renderNow() {
    rafId = 0;
    const viewState = view.getState();
    const theme = getTheme();
    const settings = getSettings();
    const cellDevicePx = viewState.scale * dpr;

    if (cellDevicePx < DETAIL_MIN_CELL) {
      drawOverview(ctx, dpr, viewState, theme, layout, settings);
    } else {
      drawDetail(ctx, dpr, viewState, theme, layout, settings, hoveredCell);
    }
  }

  function requestRender() {
    if (rafId !== 0) return;
    rafId = requestAnimationFrame(renderNow);
  }

  function isHoverRingVisible() {
    const { scale } = view.getState();
    return scale * dpr >= DETAIL_MIN_CELL && scale >= HOVER_RING_MIN_CELL;
  }

  function setHoveredCell(cell) {
    const same =
      (cell === null && hoveredCell === null) ||
      (cell !== null &&
        hoveredCell !== null &&
        cell.col === hoveredCell.col &&
        cell.row === hoveredCell.row);

    if (same) return;

    hoveredCell = cell;
    if (isHoverRingVisible()) {
      requestRender();
    }
  }

  const resizeObserver = new ResizeObserver(() => {
    syncCanvasSize();
    requestRender();
    if (onResize) {
      onResize();
    }
  });
  resizeObserver.observe(canvas);

  let dprMediaQuery = null;
  function listenDprChange() {
    if (dprMediaQuery) {
      dprMediaQuery.removeEventListener('change', onDprChange);
    }
    dprMediaQuery = window.matchMedia(
      `(resolution: ${window.devicePixelRatio}dppx)`
    );
    dprMediaQuery.addEventListener('change', onDprChange, { once: true });
  }

  function onDprChange() {
    syncCanvasSize();
    requestRender();
    listenDprChange();
  }

  listenDprChange();

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      resetDigitWidthCache();
      requestRender();
    });
  }

  // Initial sizing
  dpr = window.devicePixelRatio || 1;
  const initialWidth = canvas.clientWidth || window.innerWidth;
  const initialHeight = canvas.clientHeight || window.innerHeight;
  canvas.width = Math.round(initialWidth * dpr);
  canvas.height = Math.round(initialHeight * dpr);
  view.fit(getSettings().size, initialWidth, initialHeight);

  return {
    requestRender,
    setHoveredCell,
  };
}
