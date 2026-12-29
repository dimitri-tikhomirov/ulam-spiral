import { CIRCLE_SCALE } from '../config.js';
import { countDivisors, isPrime } from '../math/primes.js';
import { numberAt } from '../math/spiral.js';

// For even bitmapScale, cell centers fall between 4 pixels (dist = sqrt(0.5)).
// splatCircle reaches 0 coverage at r <= 0.207 and overtakes pi * r^2 near 0.26.
const EVEN_SUBPIXEL_MAX_RADIUS = 0.26;
const IS_LITTLE_ENDIAN =
  new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

export function createLayout() {
  let size = 0;
  let bitmapScale = 1;
  let rotation = 'ccw';
  let startDirection = 'right';
  let circleMode = 'divisors';
  let values = new Uint16Array(0);
  let maxValue = 1;
  let alphaBuffer = new Float32Array(0);
  let currentBitmapSize = 0;
  let bitmapDirty = true;

  let lastAccentR = -1;
  let lastAccentG = -1;
  let lastAccentB = -1;
  let lastOpacity = -1;
  let lastCircleSize = -1;

  const bitmap = document.createElement('canvas');
  const bitmapCtx = bitmap.getContext('2d');
  let imageData = null;
  let imageData32 = null;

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
    bitmapDirty = true;
  }

  function invalidateBitmap() {
    bitmapDirty = true;
  }

  function ensureBuffers(bitmapSize) {
    const totalPixels = bitmapSize * bitmapSize;
    if (currentBitmapSize !== bitmapSize) {
      currentBitmapSize = bitmapSize;
      bitmap.width = bitmapSize;
      bitmap.height = bitmapSize;
      imageData = bitmapCtx.createImageData(bitmapSize, bitmapSize);
      imageData32 = new Uint32Array(imageData.data.buffer);
    }
    if (alphaBuffer.length !== totalPixels) {
      alphaBuffer = new Float32Array(totalPixels);
    } else {
      alphaBuffer.fill(0);
    }
  }

  function writeImageData(accentRgb, totalPixels) {
    const { r, g, b } = accentRgb;
    if (IS_LITTLE_ENDIAN) {
      const bgr = (b << 16) | (g << 8) | r;
      for (let i = 0; i < totalPixels; i += 1) {
        const v = alphaBuffer[i];
        if (v > 0) {
          const a = (v * 255 + 0.5) | 0;
          imageData32[i] = a > 0 ? ((a << 24) | bgr) >>> 0 : 0;
        } else {
          imageData32[i] = 0;
        }
      }
      return;
    }

    const data = imageData.data;
    for (let i = 0; i < totalPixels; i += 1) {
      const offset = i * 4;
      const v = alphaBuffer[i];
      if (v > 0) {
        const a = (v * 255 + 0.5) | 0;
        if (a > 0) {
          data[offset] = r;
          data[offset + 1] = g;
          data[offset + 2] = b;
          data[offset + 3] = a;
        } else {
          data[offset + 3] = 0;
        }
      } else {
        data[offset + 3] = 0;
      }
    }
  }

  function createStamp(radius, opacity, bitmapSize) {
    const oddScale = bitmapScale % 2 === 1;
    const useSubpixel =
      radius <= 0.5 && (oddScale || radius <= EVEN_SUBPIXEL_MAX_RADIUS);

    if (useSubpixel) {
      const halfCell = (bitmapScale - 1) >> 1;
      const area = Math.min(1, Math.PI * radius * radius);

      if (oddScale) {
        return {
          dr: Int16Array.from([halfCell]),
          dc: Int16Array.from([halfCell]),
          offsets: Int32Array.from([halfCell * bitmapSize + halfCell]),
          alpha: Float32Array.from([opacity * area]),
          rMin: halfCell,
          rMax: halfCell,
          cMin: halfCell,
          cMax: halfCell,
        };
      }

      const nextCell = halfCell + 1;
      const a = (opacity * area) / 4;
      return {
        dr: Int16Array.from([halfCell, halfCell, nextCell, nextCell]),
        dc: Int16Array.from([halfCell, nextCell, halfCell, nextCell]),
        offsets: Int32Array.from([
          halfCell * bitmapSize + halfCell,
          halfCell * bitmapSize + nextCell,
          nextCell * bitmapSize + halfCell,
          nextCell * bitmapSize + nextCell,
        ]),
        alpha: Float32Array.from([a, a, a, a]),
        rMin: halfCell,
        rMax: nextCell,
        cMin: halfCell,
        cMax: nextCell,
      };
    }

    const outer = radius + 0.5;
    const maxDistSq = outer * outer;
    const cx = 0.5 * bitmapScale;
    const cy = 0.5 * bitmapScale;
    const loopRMin = Math.floor(cy - outer);
    const loopRMax = Math.floor(cy + outer);
    const loopCMin = Math.floor(cx - outer);
    const loopCMax = Math.floor(cx + outer);

    const drs = [];
    const dcs = [];
    const offsets = [];
    const alphas = [];
    let rMin = Infinity;
    let rMax = -Infinity;
    let cMin = Infinity;
    let cMax = -Infinity;

    for (let rr = loopRMin; rr <= loopRMax; rr += 1) {
      const dy = rr + 0.5 - cy;
      const dySq = dy * dy;
      const rowOffset = rr * bitmapSize;

      for (let cc = loopCMin; cc <= loopCMax; cc += 1) {
        const dx = cc + 0.5 - cx;
        const distSq = dx * dx + dySq;
        if (distSq >= maxDistSq) continue;

        const coverage = Math.min(1, outer - Math.sqrt(distSq));
        drs.push(rr);
        dcs.push(cc);
        offsets.push(rowOffset + cc);
        alphas.push(opacity * coverage);

        if (rr < rMin) rMin = rr;
        if (rr > rMax) rMax = rr;
        if (cc < cMin) cMin = cc;
        if (cc > cMax) cMax = cc;
      }
    }

    return {
      dr: Int16Array.from(drs),
      dc: Int16Array.from(dcs),
      offsets: Int32Array.from(offsets),
      alpha: Float32Array.from(alphas),
      rMin,
      rMax,
      cMin,
      cMax,
    };
  }

  function applyStamp(stamp, baseRow, baseCol, bitmapSize) {
    const { offsets, alpha } = stamp;
    const len = offsets.length;
    if (len === 0) return;

    if (
      baseRow + stamp.rMin >= 0 &&
      baseRow + stamp.rMax < bitmapSize &&
      baseCol + stamp.cMin >= 0 &&
      baseCol + stamp.cMax < bitmapSize
    ) {
      const base = baseRow * bitmapSize + baseCol;
      for (let i = 0; i < len; i += 1) {
        const idx = base + offsets[i];
        alphaBuffer[idx] += (1 - alphaBuffer[idx]) * alpha[i];
      }
      return;
    }

    const { dr, dc } = stamp;
    for (let i = 0; i < len; i += 1) {
      const rr = baseRow + dr[i];
      const cc = baseCol + dc[i];
      if (rr < 0 || rr >= bitmapSize || cc < 0 || cc >= bitmapSize) continue;
      const idx = rr * bitmapSize + cc;
      alphaBuffer[idx] += (1 - alphaBuffer[idx]) * alpha[i];
    }
  }

  function rasterizePrimes(accentRgb) {
    const bitmapSize = size * bitmapScale;
    const totalPixels = bitmapSize * bitmapSize;
    ensureBuffers(bitmapSize);

    const radius = 0.5 * bitmapScale * CIRCLE_SCALE;
    const stamp = createStamp(radius, 1, bitmapSize);

    for (let row = 0; row < size; row += 1) {
      const rowStart = row * size;
      const baseRow = row * bitmapScale;

      for (let col = 0; col < size; col += 1) {
        if (values[rowStart + col] !== 1) continue;
        applyStamp(stamp, baseRow, col * bitmapScale, bitmapSize);
      }
    }

    writeImageData(accentRgb, totalPixels);
    bitmapCtx.putImageData(imageData, 0, 0);
  }

  function rasterizeDivisors(accentRgb, opacity, circleSize) {
    const bitmapSize = size * bitmapScale;
    const totalPixels = bitmapSize * bitmapSize;
    ensureBuffers(bitmapSize);

    const radiusUnit = circleSize * bitmapScale * CIRCLE_SCALE;
    const stamps = new Array(maxValue + 1);

    for (let row = 0; row < size; row += 1) {
      const rowStart = row * size;
      const baseRow = row * bitmapScale;

      for (let col = 0; col < size; col += 1) {
        const d = values[rowStart + col];
        if (d === 0) continue;

        let stamp = stamps[d];
        if (!stamp) {
          stamp = createStamp(d * radiusUnit, opacity, bitmapSize);
          stamps[d] = stamp;
        }
        applyStamp(stamp, baseRow, col * bitmapScale, bitmapSize);
      }
    }

    writeImageData(accentRgb, totalPixels);
    bitmapCtx.putImageData(imageData, 0, 0);
  }

  function getBitmap(accentRgb, opacity, circleSize) {
    const colorChanged =
      accentRgb.r !== lastAccentR ||
      accentRgb.g !== lastAccentG ||
      accentRgb.b !== lastAccentB;
    const divisorChanged =
      circleMode === 'divisors' &&
      (opacity !== lastOpacity || circleSize !== lastCircleSize);
    const alphaChanged = bitmapDirty || divisorChanged;

    if (alphaChanged) {
      if (circleMode === 'divisors') {
        rasterizeDivisors(accentRgb, opacity, circleSize);
      } else {
        rasterizePrimes(accentRgb);
      }
      lastAccentR = accentRgb.r;
      lastAccentG = accentRgb.g;
      lastAccentB = accentRgb.b;
      lastOpacity = opacity;
      lastCircleSize = circleSize;
      bitmapDirty = false;
    } else if (colorChanged) {
      writeImageData(accentRgb, currentBitmapSize * currentBitmapSize);
      bitmapCtx.putImageData(imageData, 0, 0);
      lastAccentR = accentRgb.r;
      lastAccentG = accentRgb.g;
      lastAccentB = accentRgb.b;
    }

    return bitmap;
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
    invalidateBitmap,
    getSize,
    getValues,
    getMaxValue,
    getBitmap,
  };
}
