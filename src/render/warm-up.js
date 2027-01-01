import { DETAIL_MIN_CELL } from '../config.js';
import { reserveDetailRaster } from './detail-raster.js';
import { renderDetailRegion } from './draw-detail.js';

const TILE_SIZE = 256;
const PASSES = 24;
const IDLE_TIMEOUT = 500;

// Safari lacks requestIdleCallback.
const requestIdle = window.requestIdleCallback
  ? (callback) => window.requestIdleCallback(callback, { timeout: IDLE_TIMEOUT })
  : (callback) => setTimeout(callback, 50);

// The first detail frame is slow because its buffers are not allocated and its
// code is not optimized by the browser yet. Draws small offscreen tiles in idle
// time to get both done before the first zoom.
export function warmUpDetail(
  canvas,
  dpr,
  layout,
  getSettings,
  getTheme,
  isDone
) {
  const tile = document.createElement('canvas');
  tile.width = TILE_SIZE;
  tile.height = TILE_SIZE;
  const ctx = tile.getContext('2d');
  let pass = 0;

  function step() {
    if (isDone() || pass === PASSES) return;

    if (pass === 0) {
      reserveDetailRaster(canvas.width, canvas.height);
    }

    const center = TILE_SIZE / 2 / dpr;
    renderDetailRegion(
      ctx,
      dpr,
      {
        size: layout.getSize(),
        scale: (DETAIL_MIN_CELL * (1 + pass / PASSES)) / dpr,
        offsetX: center,
        offsetY: center,
      },
      getTheme(),
      layout,
      getSettings(),
      0,
      0,
      TILE_SIZE,
      TILE_SIZE
    );
    pass += 1;
    requestIdle(step);
  }

  requestIdle(step);
}
