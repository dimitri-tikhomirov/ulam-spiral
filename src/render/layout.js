import { DIVISOR_CIRCLE_ALPHA, DIVISOR_RADIUS_UNIT } from '../config.js';
import { countDivisors, isPrime } from '../math/primes.js';
import { numberAt } from '../math/spiral.js';

export function createLayout() {
  let size = 0;
  let bitmapScale = 1;
  let rotation = 'ccw';
  let startDirection = 'right';
  let circleMode = 'divisors';
  let values = new Uint16Array(0);
  let maxValue = 1;
  let alphaBuffer = new Float32Array(0);

  const bitmap = document.createElement('canvas');
  const bitmapCtx = bitmap.getContext('2d');
  let imageData = null;

  function buildMask(
    nextSize,
    nextRotation,
    nextStartDirection = 'right',
    nextCircleMode = 'divisors'
  ) {
    size = nextSize;
    bitmapScale = size <= 501 ? 4 : 3;
    rotation = nextRotation;
    startDirection = nextStartDirection;
    circleMode = nextCircleMode;

    const total = size * size;
    if (values.length !== total) {
      values = new Uint16Array(total);
    }

    const half = (size - 1) / 2;
    const isDivisors = circleMode === 'divisors';
    let nextMax = 0;
    let index = 0;

    for (let row = -half; row <= half; row += 1) {
      const y = -row;
      for (let col = -half; col <= half; col += 1) {
        const n = numberAt(col, y, rotation, startDirection);
        const value = isDivisors ? countDivisors(n) : isPrime(n) ? 1 : 0;
        values[index] = value;
        if (value > nextMax) {
          nextMax = value;
        }
        index += 1;
      }
    }

    maxValue = nextMax;
    const bitmapSize = size * bitmapScale;
    bitmap.width = bitmapSize;
    bitmap.height = bitmapSize;
    imageData = bitmapCtx.createImageData(bitmapSize, bitmapSize);
  }

  function writeImageData(data, accentRgb, totalPixels) {
    const { r, g, b } = accentRgb;
    for (let i = 0; i < totalPixels; i += 1) {
      const offset = i * 4;
      const a = Math.round(alphaBuffer[i] * 255);
      if (a > 0) {
        data[offset] = r;
        data[offset + 1] = g;
        data[offset + 2] = b;
        data[offset + 3] = a;
      } else {
        data[offset + 3] = 0;
      }
    }
  }

  function splatCircle(cx, cy, radius, alpha, bitmapSize) {
    const outer = radius + 0.5;
    const maxDistSq = outer * outer;
    const rMin = Math.max(0, Math.floor(cy - outer));
    const rMax = Math.min(bitmapSize - 1, Math.floor(cy + outer));
    const cMin = Math.max(0, Math.floor(cx - outer));
    const cMax = Math.min(bitmapSize - 1, Math.floor(cx + outer));

    for (let rr = rMin; rr <= rMax; rr += 1) {
      const dy = rr + 0.5 - cy;
      const dySq = dy * dy;
      const destRow = rr * bitmapSize;

      for (let cc = cMin; cc <= cMax; cc += 1) {
        const dx = cc + 0.5 - cx;
        const distSq = dx * dx + dySq;
        if (distSq >= maxDistSq) continue;

        const coverage = Math.min(1, outer - Math.sqrt(distSq));
        const c = alpha * coverage;
        const idx = destRow + cc;
        alphaBuffer[idx] += (1 - alphaBuffer[idx]) * c;
      }
    }
  }

  function recolorPrimes(data, accentRgb, circleScale) {
    const bitmapSize = size * bitmapScale;
    const totalPixels = bitmapSize * bitmapSize;
    if (alphaBuffer.length !== totalPixels) {
      alphaBuffer = new Float32Array(totalPixels);
    } else {
      alphaBuffer.fill(0);
    }

    const radius = 0.5 * bitmapScale * circleScale;
    const singlePixel = radius <= 0.5 && bitmapScale % 2 === 1;
    const halfCell = (bitmapScale - 1) >> 1;

    for (let row = 0; row < size; row += 1) {
      const rowStart = row * size;
      const cy = (row + 0.5) * bitmapScale;

      for (let col = 0; col < size; col += 1) {
        if (values[rowStart + col] !== 1) continue;

        if (singlePixel) {
          const idx =
            (row * bitmapScale + halfCell) * bitmapSize +
            (col * bitmapScale + halfCell);
          const c = Math.min(1, Math.PI * radius * radius);
          alphaBuffer[idx] += (1 - alphaBuffer[idx]) * c;
        } else {
          const cx = (col + 0.5) * bitmapScale;
          splatCircle(cx, cy, radius, 1, bitmapSize);
        }
      }
    }

    writeImageData(data, accentRgb, totalPixels);
  }

  function recolorDivisors(data, accentRgb, circleScale) {
    const bitmapSize = size * bitmapScale;
    const totalPixels = bitmapSize * bitmapSize;
    if (alphaBuffer.length !== totalPixels) {
      alphaBuffer = new Float32Array(totalPixels);
    } else {
      alphaBuffer.fill(0);
    }

    const radiusUnit = DIVISOR_RADIUS_UNIT * bitmapScale * circleScale;
    const oddScale = bitmapScale % 2 === 1;
    const halfCell = (bitmapScale - 1) >> 1;

    for (let row = 0; row < size; row += 1) {
      const rowStart = row * size;
      const cy = (row + 0.5) * bitmapScale;

      for (let col = 0; col < size; col += 1) {
        const d = values[rowStart + col];
        if (d === 0) continue;

        const radius = Math.sqrt(d) * radiusUnit;
        if (radius <= 0.5 && oddScale) {
          const idx =
            (row * bitmapScale + halfCell) * bitmapSize +
            (col * bitmapScale + halfCell);
          const c =
            DIVISOR_CIRCLE_ALPHA * Math.min(1, Math.PI * radius * radius);
          alphaBuffer[idx] += (1 - alphaBuffer[idx]) * c;
          continue;
        }

        const cx = (col + 0.5) * bitmapScale;
        splatCircle(cx, cy, radius, DIVISOR_CIRCLE_ALPHA, bitmapSize);
      }
    }

    writeImageData(data, accentRgb, totalPixels);
  }

  function recolor(accentRgb, circleScale) {
    if (!imageData) return;

    if (circleMode === 'divisors') {
      recolorDivisors(imageData.data, accentRgb, circleScale);
    } else {
      recolorPrimes(imageData.data, accentRgb, circleScale);
    }

    bitmapCtx.putImageData(imageData, 0, 0);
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

  function getBitmap() {
    return bitmap;
  }

  return {
    buildMask,
    recolor,
    getSize,
    getValues,
    getMaxValue,
    getBitmap,
  };
}
