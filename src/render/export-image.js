import { DETAIL_MIN_CELL } from '../config.js';
import { shouldUseDetailRaster } from './detail-raster.js';
import { renderDetailRegion } from './draw-detail.js';
import { drawOverview } from './draw-overview.js';
import { getBitmapScale } from './layout.js';

const RASTER_TILE_SIZE = 1024;

function canvasToPngBlob(canvas) {
  return new Promise((resolve) => {
    canvas.toBlob(resolve, 'image/png');
  });
}

export async function exportSpiralImage(layout, settings, theme, width, height) {
  const exportSettings = {
    ...settings,
    showNumbers: false,
    showGrid: false,
  };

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
      exportSettings.circleMode === 'divisors' &&
      shouldUseDetailRaster(scale, exportSettings.circleSize);
    const overviewBitmapSize = size * getBitmapScale(size);
    const useOverview =
      exportSettings.circleMode === 'primes' &&
      scale < DETAIL_MIN_CELL &&
      Math.max(width, height) <= overviewBitmapSize;

    if (useOverview) {
      drawOverview(ctx, 1, viewState, theme, layout, exportSettings);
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
            exportSettings,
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
        exportSettings,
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
