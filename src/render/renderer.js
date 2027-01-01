import { DETAIL_MIN_CELL, HOVER_RING_MIN_CELL } from '../config.js';
import {
  drawDetail,
  invalidateLastFrame,
  resetDigitWidthCache,
} from './draw-detail.js';
import { drawOverview } from './draw-overview.js';
import { warmUpDetail } from './warm-up.js';

export function createRenderer(
  canvas,
  overlayCanvas,
  view,
  layout,
  getSettings,
  getTheme,
  onResize
) {
  const ctx = canvas.getContext('2d');
  const overlayCtx = overlayCanvas.getContext('2d');
  let dpr = window.devicePixelRatio || 1;
  let hoveredCell = null;
  let rafId = 0;
  let hasDrawnDetail = false;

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
      overlayCanvas.width = targetWidth;
      overlayCanvas.height = targetHeight;
    }

    view.resize(width, height);
  }

  function isHoverRingVisible(scale = view.getState().scale) {
    return scale * dpr >= DETAIL_MIN_CELL && scale >= HOVER_RING_MIN_CELL;
  }

  function drawHoverRing(viewState = view.getState(), theme = getTheme()) {
    overlayCtx.setTransform(1, 0, 0, 1, 0, 0);
    overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

    const { size, scale, offsetX, offsetY } = viewState;
    if (!hoveredCell || !isHoverRingVisible(scale)) return;

    const half = (size - 1) / 2;
    const { col, row } = hoveredCell;
    if (col < -half || col > half || row < -half || row > half) return;

    const left = offsetX + (col - 0.5) * scale;
    const top = offsetY + (row - 0.5) * scale;
    const strokeWidth = scale >= 24 ? 2 : 1.5;
    const inset = strokeWidth / 2;

    overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    overlayCtx.strokeStyle = theme.text;
    overlayCtx.globalAlpha = 0.65;
    overlayCtx.lineWidth = strokeWidth;
    overlayCtx.strokeRect(
      left + inset,
      top + inset,
      scale - strokeWidth,
      scale - strokeWidth
    );
    overlayCtx.globalAlpha = 1;
  }

  function renderNow() {
    rafId = 0;
    const viewState = view.getState();
    const theme = getTheme();
    const settings = getSettings();
    const cellDevicePx = viewState.scale * dpr;

    if (cellDevicePx < DETAIL_MIN_CELL) {
      invalidateLastFrame();
      drawOverview(ctx, dpr, viewState, theme, layout, settings);
    } else {
      drawDetail(ctx, dpr, viewState, theme, layout, settings);
      hasDrawnDetail = true;
    }

    drawHoverRing(viewState, theme);
  }

  function requestRender() {
    if (rafId !== 0) return;
    rafId = requestAnimationFrame(renderNow);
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
    if (rafId === 0) {
      drawHoverRing();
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
  overlayCanvas.width = canvas.width;
  overlayCanvas.height = canvas.height;
  view.fit(getSettings().size, initialWidth, initialHeight);

  requestAnimationFrame(() => {
    warmUpDetail(
      canvas,
      dpr,
      layout,
      getSettings,
      getTheme,
      () => hasDrawnDetail
    );
  });

  return {
    requestRender,
    setHoveredCell,
  };
}
