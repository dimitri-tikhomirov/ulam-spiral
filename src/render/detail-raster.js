import {
  DETAIL_RASTER_EXTENDED_MAX_CELL,
  DETAIL_RASTER_EXTENDED_MAX_CIRCLE_SIZE,
  DETAIL_RASTER_MAX_CELL,
} from '../config.js';
import {
  ALPHA_SHIFT,
  applyStamp,
  blendSpan,
  createStamp,
  packRgb,
} from './circle-stamp.js';

// Cached stamps snap circle centers to quarter pixels.
const PHASE_BITS = 2;
const PHASES = 1 << PHASE_BITS;
const PHASE_MASK = PHASES - 1;
const CACHED_STAMP_MAX_RADIUS = 6;

const rasterCanvas = document.createElement('canvas');
const rasterCtx = rasterCanvas.getContext('2d');
let imageData = null;
let imageData32 = null;
let alphaBuffer = new Float32Array(0);
let bufferW = 0;
let bufferH = 0;

let stamps = [];
let stampRadiusUnit = -1;
let stampOpacity = -1;

// Large circles overlap heavily, so vector fills overtake the raster sooner.
export function shouldUseDetailRaster(cellDevicePx, circleSize) {
  const maxCell =
    circleSize <= DETAIL_RASTER_EXTENDED_MAX_CIRCLE_SIZE
      ? DETAIL_RASTER_EXTENDED_MAX_CELL
      : DETAIL_RASTER_MAX_CELL;
  return cellDevicePx <= maxCell;
}

export function reserveDetailRaster(width, height) {
  if (width <= bufferW && height <= bufferH) return;

  bufferW = Math.max(bufferW, width);
  bufferH = Math.max(bufferH, height);
  rasterCanvas.width = bufferW;
  rasterCanvas.height = bufferH;
  imageData = rasterCtx.createImageData(bufferW, bufferH);
  imageData32 = new Uint32Array(imageData.data.buffer);
  alphaBuffer = new Float32Array(bufferW * bufferH);
  // Stamp offsets depend on the buffer width.
  stamps = [];
}

function blendSubpixelCircle(centerX, centerY, alpha, width, height) {
  const x = centerX - 0.5;
  const y = centerY - 0.5;
  const col = Math.floor(x);
  const row = Math.floor(y);
  if (col < -1 || col >= width || row < -1 || row >= height) return;

  const right = (x - col) * alpha;
  const left = alpha - right;
  const bottomShare = y - row;
  const topShare = 1 - bottomShare;
  const hasLeft = col >= 0;
  const hasRight = col + 1 < width;

  if (row >= 0) {
    const index = row * bufferW + col;
    if (hasLeft) {
      alphaBuffer[index] += (1 - alphaBuffer[index]) * left * topShare;
    }
    if (hasRight) {
      alphaBuffer[index + 1] +=
        (1 - alphaBuffer[index + 1]) * right * topShare;
    }
  }
  if (row + 1 < height) {
    const index = (row + 1) * bufferW + col;
    if (hasLeft) {
      alphaBuffer[index] += (1 - alphaBuffer[index]) * left * bottomShare;
    }
    if (hasRight) {
      alphaBuffer[index + 1] +=
        (1 - alphaBuffer[index + 1]) * right * bottomShare;
    }
  }
}

function blendLargeCircle(centerX, centerY, radius, opacity, width, height) {
  const outer = radius + 0.5;
  const outerSq = outer * outer;
  const innerSq = (radius - 0.5) ** 2;
  const firstRow = Math.max(0, Math.floor(centerY - outer));
  const lastRow = Math.min(height - 1, Math.floor(centerY + outer));

  for (let row = firstRow; row <= lastRow; row += 1) {
    const dy = row + 0.5 - centerY;
    const dySq = dy * dy;
    if (dySq >= outerSq) continue;

    const outerHalfX = Math.sqrt(outerSq - dySq);
    const colStart = Math.max(0, Math.ceil(centerX - outerHalfX - 0.5));
    const colEnd = Math.min(
      width - 1,
      Math.floor(centerX + outerHalfX - 0.5)
    );
    if (colStart > colEnd) continue;

    let solidStart = colEnd + 1;
    let solidEnd = colEnd;
    if (dySq < innerSq) {
      const innerHalfX = Math.sqrt(innerSq - dySq);
      const start = Math.max(colStart, Math.ceil(centerX - innerHalfX - 0.5));
      const end = Math.min(colEnd, Math.floor(centerX + innerHalfX - 0.5));
      if (start <= end) {
        solidStart = start;
        solidEnd = end;
      }
    }

    const rowOffset = row * bufferW;
    blendSpan(
      alphaBuffer,
      rowOffset + solidStart,
      rowOffset + solidEnd + 1,
      opacity
    );

    for (let col = colStart; col <= colEnd; col += 1) {
      if (col === solidStart) {
        col = solidEnd;
        continue;
      }
      const dx = col + 0.5 - centerX;
      const distSq = dx * dx + dySq;
      if (distSq >= outerSq) continue;
      const index = rowOffset + col;
      alphaBuffer[index] +=
        (1 - alphaBuffer[index]) *
        opacity *
        Math.min(1, outer - Math.sqrt(distSq));
    }
  }
}

export function drawDetailDivisorsRaster(
  ctx,
  dpr,
  viewState,
  theme,
  layout,
  settings,
  dx0,
  dy0,
  dx1,
  dy1
) {
  const { size, scale, offsetX, offsetY } = viewState;
  const { opacity, circleSize } = settings;
  const cellPx = scale * dpr;
  const centerX = offsetX * dpr;
  const centerY = offsetY * dpr;
  const halfGridPx = (size * cellPx) / 2;

  // Skip pixels outside the spiral, which can fill much of a tall screen.
  const left = Math.max(dx0, Math.floor(centerX - halfGridPx));
  const top = Math.max(dy0, Math.floor(centerY - halfGridPx));
  const right = Math.min(dx1, Math.ceil(centerX + halfGridPx));
  const bottom = Math.min(dy1, Math.ceil(centerY + halfGridPx));
  const width = right - left;
  const height = bottom - top;
  if (width <= 0 || height <= 0) return;

  reserveDetailRaster(width, height);
  for (let y = 0; y < height; y += 1) {
    alphaBuffer.fill(0, y * bufferW, y * bufferW + width);
  }

  const radiusUnit = circleSize * cellPx;
  if (radiusUnit !== stampRadiusUnit || opacity !== stampOpacity) {
    stamps = [];
    stampRadiusUnit = radiusUnit;
    stampOpacity = opacity;
  }

  const values = layout.getValues();
  const half = (size - 1) / 2;
  const pad = Math.ceil(layout.getMaxValue() * circleSize);
  const originX = centerX - left;
  const originY = centerY - top;
  const firstCol = Math.max(-half, Math.floor(0.5 - originX / cellPx) - pad);
  const lastCol = Math.min(
    half,
    Math.floor((width - originX) / cellPx + 0.5) + pad
  );
  const firstRow = Math.max(-half, Math.floor(0.5 - originY / cellPx) - pad);
  const lastRow = Math.min(
    half,
    Math.floor((height - originY) / cellPx + 0.5) + pad
  );

  const subpixelMaxD = Math.floor(0.5 / radiusUnit);
  const cachedMaxD = Math.floor(CACHED_STAMP_MAX_RADIUS / radiusUnit);
  const subpixelFactor = opacity * Math.PI * radiusUnit * radiusUnit;

  for (let row = firstRow; row <= lastRow; row += 1) {
    const cy = originY + row * cellPx;
    const phaseY = Math.round(cy * PHASES);
    const baseRow = phaseY >> PHASE_BITS;
    const phaseKeyY = (phaseY & PHASE_MASK) << PHASE_BITS;
    const valueOffset = (row + half) * size + half;

    for (let col = firstCol; col <= lastCol; col += 1) {
      const d = values[valueOffset + col];
      if (d === 0) continue;

      const cx = originX + col * cellPx;

      if (d <= subpixelMaxD) {
        const alpha = Math.min(opacity, d * d * subpixelFactor);
        blendSubpixelCircle(cx, cy, alpha, width, height);
        continue;
      }

      if (d > cachedMaxD) {
        blendLargeCircle(cx, cy, d * radiusUnit, opacity, width, height);
        continue;
      }

      const phaseX = Math.round(cx * PHASES);
      const key =
        (d << (2 * PHASE_BITS)) | phaseKeyY | (phaseX & PHASE_MASK);
      let stamp = stamps[key];
      if (!stamp) {
        stamp = createStamp(
          d * radiusUnit,
          opacity,
          (phaseX & PHASE_MASK) / PHASES,
          (phaseY & PHASE_MASK) / PHASES,
          bufferW
        );
        stamps[key] = stamp;
      }
      applyStamp(
        alphaBuffer,
        bufferW,
        stamp,
        baseRow,
        phaseX >> PHASE_BITS,
        0,
        0,
        width,
        height
      );
    }
  }

  const rgb = packRgb(theme.accentRgb);
  for (let y = 0; y < height; y += 1) {
    const start = y * bufferW;
    const end = start + width;
    for (let i = start; i < end; i += 1) {
      imageData32[i] =
        (((alphaBuffer[i] * 255 + 0.5) | 0) << ALPHA_SHIFT) | rgb;
    }
  }

  rasterCtx.putImageData(imageData, 0, 0, 0, 0, width, height);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(rasterCanvas, 0, 0, width, height, left, top, width, height);
  ctx.restore();
}
