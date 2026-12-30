import { DETAIL_MIN_CELL, DETAIL_RASTER_MAX_CELL } from '../config.js';
import { renderDetailRegion, resetDigitWidthCache } from './draw-detail.js';
import { drawOverview } from './draw-overview.js';

const RASTER_TILE_SIZE = 1024;

function canvasToPngBlob(canvas) {
  return new Promise((resolve) => {
    canvas.toBlob(resolve, 'image/png');
  });
}

export async function exportSpiralImage(layout, settings, theme, width, height) {
  if (settings.showNumbers && document.fonts?.ready) {
    await document.fonts.ready;
    resetDigitWidthCache();
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const size = layout.getSize();
    const scale = Math.max(width, height) / size;
    const viewState = {
      size,
      scale,
      offsetX: width / 2,
      offsetY: height / 2,
    };

    const useTiledRaster =
      settings.circleMode === 'divisors' && scale <= DETAIL_RASTER_MAX_CELL;
    const overviewBitmapSize = size * (size <= 501 ? 4 : 3);
    const useOverview =
      settings.circleMode === 'primes' &&
      scale < DETAIL_MIN_CELL &&
      Math.max(width, height) <= overviewBitmapSize;

    if (useOverview) {
      drawOverview(ctx, 1, viewState, theme, layout, settings);
    } else if (useTiledRaster) {
      for (let ty0 = 0; ty0 < height; ty0 += RASTER_TILE_SIZE) {
        const ty1 = Math.min(height, ty0 + RASTER_TILE_SIZE);
        for (let tx0 = 0; tx0 < width; tx0 += RASTER_TILE_SIZE) {
          const tx1 = Math.min(width, tx0 + RASTER_TILE_SIZE);
          renderDetailRegion(
            ctx,
            1,
            viewState,
            theme,
            layout,
            settings,
            tx0,
            ty0,
            tx1,
            ty1
          );
        }
      }
    } else {
      renderDetailRegion(
        ctx,
        1,
        viewState,
        theme,
        layout,
        settings,
        0,
        0,
        width,
        height
      );
    }

    return await canvasToPngBlob(canvas);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
