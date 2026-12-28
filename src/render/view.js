import { MAX_CELL, MAX_FIT_CELL, MIN_GRID_PX } from '../config.js';

export function createView(initialSize) {
  let size = initialSize;
  let width = 1;
  let height = 1;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let isDefault = true;

  const listeners = new Set();

  function notify() {
    for (const listener of listeners) {
      listener();
    }
  }

  function getFitScale() {
    const minDim = Math.min(width, height);
    return Math.min(minDim / size, MAX_FIT_CELL);
  }

  function getMinScale() {
    return Math.min(getFitScale(), MIN_GRID_PX / size);
  }

  function clamp() {
    const minScale = getMinScale();
    scale = Math.min(MAX_CELL, Math.max(minScale, scale));

    const halfGridPx = (size * scale) / 2;
    const cx = width / 2;
    const cy = height / 2;

    offsetX = Math.min(cx + halfGridPx, Math.max(cx - halfGridPx, offsetX));
    offsetY = Math.min(cy + halfGridPx, Math.max(cy - halfGridPx, offsetY));
  }

  function fit(nextSize = size, nextWidth = width, nextHeight = height) {
    size = nextSize;
    width = Math.max(1, nextWidth);
    height = Math.max(1, nextHeight);
    scale = getFitScale();
    offsetX = width / 2;
    offsetY = height / 2;
    isDefault = true;
    notify();
  }

  function setSize(nextSize) {
    fit(nextSize, width, height);
  }

  function resize(nextWidth, nextHeight) {
    const safeWidth = Math.max(1, nextWidth);
    const safeHeight = Math.max(1, nextHeight);

    if (isDefault) {
      fit(size, safeWidth, safeHeight);
      return;
    }

    offsetX += (safeWidth - width) / 2;
    offsetY += (safeHeight - height) / 2;
    width = safeWidth;
    height = safeHeight;
    clamp();
    notify();
  }

  function panBy(dx, dy) {
    const prevX = offsetX;
    const prevY = offsetY;

    offsetX += dx;
    offsetY += dy;
    clamp();

    if (offsetX === prevX && offsetY === prevY) return false;

    isDefault = false;
    notify();
    return true;
  }

  function zoomAt(screenX, screenY, factor) {
    const minScale = getMinScale();
    const nextScale = Math.min(MAX_CELL, Math.max(minScale, scale * factor));

    if (nextScale === scale) return false;

    const ratio = nextScale / scale;
    scale = nextScale;
    offsetX = screenX - (screenX - offsetX) * ratio;
    offsetY = screenY - (screenY - offsetY) * ratio;
    clamp();

    isDefault = false;
    notify();
    return true;
  }

  function reset() {
    if (isDefault) return false;
    fit(size, width, height);
    return true;
  }

  function screenToCell(screenX, screenY) {
    const col = Math.floor((screenX - offsetX) / scale + 0.5);
    const row = Math.floor((screenY - offsetY) / scale + 0.5);
    const half = (size - 1) / 2;

    if (col < -half || col > half || row < -half || row > half) {
      return null;
    }

    return { col, row };
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function getState() {
    return {
      size,
      width,
      height,
      scale,
      offsetX,
      offsetY,
      isDefault,
    };
  }

  return {
    fit,
    setSize,
    resize,
    panBy,
    zoomAt,
    reset,
    screenToCell,
    subscribe,
    getState,
  };
}
