import { DIVISOR_CIRCLE_ALPHA, DIVISOR_RADIUS_UNIT } from '../config.js';
import { countDivisors, isPrime } from '../math/primes.js';
import { numberAt } from '../math/spiral.js';

export function createLayout() {
  let size = 0;
  let rotation = 'ccw';
  let startDirection = 'right';
  let circleMode = 'primes';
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
    nextCircleMode = 'primes'
  ) {
    size = nextSize;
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
    bitmap.width = size;
    bitmap.height = size;
    imageData = bitmapCtx.createImageData(size, size);
  }

  function recolorPrimes(data, accentRgb, circleScale) {
    const total = values.length;
    const alpha = Math.round(
      Math.min(1, (Math.PI / 4) * circleScale * circleScale) * 255
    );
    const { r, g, b } = accentRgb;

    for (let i = 0; i < total; i += 1) {
      const offset = i * 4;
      if (values[i] === 1) {
        data[offset] = r;
        data[offset + 1] = g;
        data[offset + 2] = b;
        data[offset + 3] = alpha;
      } else {
        data[offset + 3] = 0;
      }
    }
  }

  function recolorDivisors(data, accentRgb, circleScale) {
    const total = values.length;
    if (alphaBuffer.length !== total) {
      alphaBuffer = new Float32Array(total);
    } else {
      alphaBuffer.fill(0);
    }

    const radiusUnit = DIVISOR_RADIUS_UNIT * circleScale;

    for (let row = 0; row < size; row += 1) {
      const rowStart = row * size;
      for (let col = 0; col < size; col += 1) {
        const d = values[rowStart + col];
        if (d === 0) continue;

        const radius = d * radiusUnit;
        if (radius <= 0.5) {
          const coverage = Math.min(1, Math.PI * radius * radius);
          const c = DIVISOR_CIRCLE_ALPHA * coverage;
          const idx = rowStart + col;
          alphaBuffer[idx] += (1 - alphaBuffer[idx]) * c;
          continue;
        }

        const outer = radius + 0.5;
        const ceilR = Math.ceil(outer);
        const maxDistSq = outer * outer;
        const rMin = Math.max(0, row - ceilR);
        const rMax = Math.min(size - 1, row + ceilR);
        const cMin = Math.max(0, col - ceilR);
        const cMax = Math.min(size - 1, col + ceilR);

        for (let rr = rMin; rr <= rMax; rr += 1) {
          const dy = rr - row;
          const dySq = dy * dy;
          const destRow = rr * size;

          for (let cc = cMin; cc <= cMax; cc += 1) {
            const dx = cc - col;
            const distSq = dx * dx + dySq;
            if (distSq >= maxDistSq) continue;

            const coverage = Math.min(1, outer - Math.sqrt(distSq));
            const c = DIVISOR_CIRCLE_ALPHA * coverage;
            const idx = destRow + cc;
            alphaBuffer[idx] += (1 - alphaBuffer[idx]) * c;
          }
        }
      }
    }

    const { r, g, b } = accentRgb;
    for (let i = 0; i < total; i += 1) {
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
