import { CIRCLE_SCALE, MAX_SIZE } from '../config.js';
import { countDivisors, isPrime } from '../math/primes.js';
import { numberAt } from '../math/spiral.js';
import { ALPHA_SHIFT, applyStamp, createStamp } from './circle-stamp.js';

const FINE_BITMAP_SCALE = 4;
const FINE_BITMAP_MAX_SIZE = 501;
const COARSE_BITMAP_SCALE = 3;

// For even bitmapScale, cell centers fall between 4 pixels (dist = sqrt(0.5)).
// Stamp coverage is 0 at r <= 0.207 and overtakes pi * r^2 near 0.26.
const EVEN_SUBPIXEL_MAX_RADIUS = 0.26;
const UPLOAD_BAND_ROWS = 256;

export function getBitmapScale(size) {
  return size <= FINE_BITMAP_MAX_SIZE
    ? FINE_BITMAP_SCALE
    : COARSE_BITMAP_SCALE;
}

export function createLayout() {
  let size = 0;
  let rotation = '';
  let startDirection = '';
  let circleMode = '';
  let values = new Uint16Array(0);
  let maxValue = 1;

  // Values of the largest spiral. Smaller spirals are its centered squares.
  let fullValues = null;
  let fullValuesValid = false;

  // The bitmap holds opacity only and is centered in `capacity` cells, so
  // resizing the spiral leaves everything except its border in place.
  const bitmap = document.createElement('canvas');
  const bitmapCtx = bitmap.getContext('2d');
  let bitmapScale = 0;
  let capacity = 0;
  let stride = 0;
  let alphaBuffer = new Float32Array(0);
  let uploadBand = null;
  let uploadBand32 = null;

  // State of the spiral currently in the bitmap; 0 means it must be redrawn.
  let drawnSize = 0;
  let drawnMaxValue = 0;
  let drawnOpacity = -1;
  let drawnCircleSize = -1;

  function fillValues(target, targetSize) {
    const half = (targetSize - 1) / 2;
    const isDivisors = circleMode === 'divisors';
    let nextMax = 0;
    let index = 0;

    for (let row = -half; row <= half; row += 1) {
      const y = -row;
      for (let col = -half; col <= half; col += 1) {
        const n = numberAt(col, y, rotation, startDirection);
        const value = isDivisors ? countDivisors(n) : isPrime(n) ? 1 : 0;
        target[index] = value;
        if (value > nextMax) {
          nextMax = value;
        }
        index += 1;
      }
    }

    return nextMax;
  }

  function cropValues() {
    const inset = (MAX_SIZE - size) / 2;
    let nextMax = 0;
    let index = 0;

    for (let row = 0; row < size; row += 1) {
      const start = (row + inset) * MAX_SIZE + inset;
      const end = start + size;
      for (let source = start; source < end; source += 1) {
        const value = fullValues[source];
        values[index] = value;
        if (value > nextMax) {
          nextMax = value;
        }
        index += 1;
      }
    }

    return nextMax;
  }

  function buildMask(
    nextSize,
    nextRotation,
    nextStartDirection = 'right',
    nextCircleMode = 'divisors'
  ) {
    const onlySizeChanged =
      size !== 0 &&
      nextRotation === rotation &&
      nextStartDirection === startDirection &&
      nextCircleMode === circleMode;

    size = nextSize;
    rotation = nextRotation;
    startDirection = nextStartDirection;
    circleMode = nextCircleMode;

    if (!onlySizeChanged) {
      fullValuesValid = false;
      drawnSize = 0;
      if (values.length < size * size) {
        values = new Uint16Array(size * size);
      }
      maxValue = fillValues(values, size);
      return;
    }

    if (!fullValuesValid) {
      fullValues ??= new Uint16Array(MAX_SIZE * MAX_SIZE);
      fillValues(fullValues, MAX_SIZE);
      fullValuesValid = true;
    }
    if (values.length < size * size) {
      values = new Uint16Array(MAX_SIZE * MAX_SIZE);
    }
    maxValue = cropValues();
  }

  function ensureBitmap() {
    const nextScale = getBitmapScale(size);
    if (nextScale === bitmapScale && size <= capacity) return;

    // Size the first bitmap exactly, then leave room for further resizing.
    const maxCapacity =
      nextScale === FINE_BITMAP_SCALE ? FINE_BITMAP_MAX_SIZE : MAX_SIZE;
    capacity = capacity === 0 ? size : maxCapacity;
    bitmapScale = nextScale;
    stride = capacity * bitmapScale;
    bitmap.width = stride;
    bitmap.height = stride;
    alphaBuffer = new Float32Array(stride * stride);
    uploadBand = bitmapCtx.createImageData(
      stride,
      Math.min(stride, UPLOAD_BAND_ROWS)
    );
    uploadBand32 = new Uint32Array(uploadBand.data.buffer);
    drawnSize = 0;
  }

  function uploadRegion(left, top, right, bottom) {
    const width = right - left;

    for (let y0 = top; y0 < bottom; y0 += UPLOAD_BAND_ROWS) {
      const rows = Math.min(UPLOAD_BAND_ROWS, bottom - y0);
      for (let y = 0; y < rows; y += 1) {
        const source = (y0 + y) * stride + left;
        const target = y * stride;
        for (let x = 0; x < width; x += 1) {
          uploadBand32[target + x] =
            ((alphaBuffer[source + x] * 255 + 0.5) | 0) << ALPHA_SHIFT;
        }
      }
      bitmapCtx.putImageData(uploadBand, left, y0, 0, 0, width, rows);
    }
  }

  // Redraws a rect of cells, including circles reaching in from outside it.
  // Bounds are in capacity cells, with exclusive ends.
  function rasterizeRegion(rowStart, rowEnd, colStart, colEnd, paint) {
    if (rowStart >= rowEnd || colStart >= colEnd) return;

    const { opacity, radiusUnit, pad, stamps } = paint;
    const regionLeft = colStart * bitmapScale;
    const regionTop = rowStart * bitmapScale;
    const regionRight = colEnd * bitmapScale;
    const regionBottom = rowEnd * bitmapScale;

    for (let y = regionTop; y < regionBottom; y += 1) {
      alphaBuffer.fill(0, y * stride + regionLeft, y * stride + regionRight);
    }

    const gridStart = (capacity - size) / 2;
    const gridEnd = gridStart + size;
    const left = Math.max(regionLeft, gridStart * bitmapScale);
    const top = Math.max(regionTop, gridStart * bitmapScale);
    const right = Math.min(regionRight, gridEnd * bitmapScale);
    const bottom = Math.min(regionBottom, gridEnd * bitmapScale);

    const oddScale = bitmapScale % 2 === 1;
    const halfCell = (bitmapScale - 1) >> 1;
    const cellCenter = bitmapScale / 2;
    const subpixelMaxR = oddScale ? 0.5 : EVEN_SUBPIXEL_MAX_RADIUS;
    const subpixelMaxD = Math.floor(subpixelMaxR / radiusUnit);
    const subpixelFactor = opacity * Math.PI * radiusUnit * radiusUnit;

    const firstRow = Math.max(gridStart, rowStart - pad);
    const lastRow = Math.min(gridEnd, rowEnd + pad);
    const firstCol = Math.max(gridStart, colStart - pad);
    const lastCol = Math.min(gridEnd, colEnd + pad);

    for (let row = firstRow; row < lastRow; row += 1) {
      const rowInside = row >= rowStart && row < rowEnd;
      const valueOffset = (row - gridStart) * size - gridStart;
      const baseRow = row * bitmapScale;
      const subRow0 = (baseRow + halfCell) * stride + halfCell;
      const subRow1 = subRow0 + stride;

      for (let col = firstCol; col < lastCol; col += 1) {
        const d = values[valueOffset + col];
        if (d === 0) continue;

        const baseCol = col * bitmapScale;

        // Fast inline path for subpixel circles, which never leave their cell.
        if (d <= subpixelMaxD) {
          if (!rowInside || col < colStart || col >= colEnd) continue;

          const a = Math.min(opacity, d * d * subpixelFactor);
          if (oddScale) {
            const idx = subRow0 + baseCol;
            alphaBuffer[idx] += (1 - alphaBuffer[idx]) * a;
          } else {
            const qa = a * 0.25;
            const i00 = subRow0 + baseCol;
            const i10 = i00 + 1;
            const i01 = subRow1 + baseCol;
            const i11 = i01 + 1;
            alphaBuffer[i00] += (1 - alphaBuffer[i00]) * qa;
            alphaBuffer[i10] += (1 - alphaBuffer[i10]) * qa;
            alphaBuffer[i01] += (1 - alphaBuffer[i01]) * qa;
            alphaBuffer[i11] += (1 - alphaBuffer[i11]) * qa;
          }
          continue;
        }

        let stamp = stamps[d];
        if (!stamp) {
          stamp = createStamp(
            d * radiusUnit,
            opacity,
            cellCenter,
            cellCenter,
            stride
          );
          stamps[d] = stamp;
        }
        applyStamp(
          alphaBuffer,
          stride,
          stamp,
          baseRow,
          baseCol,
          left,
          top,
          right,
          bottom
        );
      }
    }

    uploadRegion(regionLeft, regionTop, regionRight, regionBottom);
  }

  function rasterize(opacity, circleSize) {
    const radiusCellsUnit = circleSize * CIRCLE_SCALE;
    const largestValue = Math.max(maxValue, drawnMaxValue);
    const pad = Math.ceil(largestValue * radiusCellsUnit + 0.5 / bitmapScale);
    const paint = {
      opacity,
      radiusUnit: radiusCellsUnit * bitmapScale,
      pad,
      stamps: new Array(maxValue + 1),
    };

    // Circles near the old and new borders change; the middle stays valid.
    const keptSize = Math.min(size, drawnSize) - 2 * pad;
    if (keptSize <= 0) {
      rasterizeRegion(0, capacity, 0, capacity, paint);
      return;
    }

    const outerSize = Math.max(size, drawnSize);
    const outerStart = (capacity - outerSize) / 2;
    const outerEnd = outerStart + outerSize;
    const keptStart = (capacity - keptSize) / 2;
    const keptEnd = keptStart + keptSize;

    rasterizeRegion(outerStart, keptStart, outerStart, outerEnd, paint);
    rasterizeRegion(keptEnd, outerEnd, outerStart, outerEnd, paint);
    rasterizeRegion(keptStart, keptEnd, outerStart, keptStart, paint);
    rasterizeRegion(keptStart, keptEnd, keptEnd, outerEnd, paint);
  }

  // Returns the opacity bitmap and the square source rect holding the spiral.
  function getBitmap(nextOpacity, nextCircleSize) {
    // Primes are drawn as opaque circles of value 1 touching the cell edges.
    const opacity = circleMode === 'divisors' ? nextOpacity : 1;
    const circleSize = circleMode === 'divisors' ? nextCircleSize : 0.5;

    ensureBitmap();
    if (opacity !== drawnOpacity || circleSize !== drawnCircleSize) {
      drawnSize = 0;
    }

    if (size !== drawnSize) {
      rasterize(opacity, circleSize);
      drawnSize = size;
      drawnMaxValue = maxValue;
      drawnOpacity = opacity;
      drawnCircleSize = circleSize;
    }

    return {
      canvas: bitmap,
      sourceOffset: ((capacity - size) / 2) * bitmapScale,
      sourceSize: size * bitmapScale,
    };
  }

  function getSize() {
    return size;
  }

  function getValues() {
    return values;
  }

  function getMaxValue() {
    return maxValue;
  }

  return {
    buildMask,
    getSize,
    getValues,
    getMaxValue,
    getBitmap,
  };
}
