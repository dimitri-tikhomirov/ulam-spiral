import { CIRCLE_SCALE, MAX_SIZE } from '../config.js';
import { countDivisors, isPrime } from '../math/primes.js';
import { numberAt } from '../math/spiral.js';

const FINE_BITMAP_SCALE = 4;
const FINE_BITMAP_MAX_SIZE = 501;
const COARSE_BITMAP_SCALE = 3;

// For even bitmapScale, cell centers fall between 4 pixels (dist = sqrt(0.5)).
// splatCircle reaches 0 coverage at r <= 0.207 and overtakes pi * r^2 near 0.26.
const EVEN_SUBPIXEL_MAX_RADIUS = 0.26;
const HYBRID_STAMP_MIN_RADIUS = 4;
const UPLOAD_BAND_ROWS = 256;
const IS_LITTLE_ENDIAN =
  new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
const ALPHA_SHIFT = IS_LITTLE_ENDIAN ? 24 : 0;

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

  function createFlatStamp(radius, opacity) {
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
      const rowOffset = rr * stride;

      for (let cc = loopCMin; cc <= loopCMax; cc += 1) {
        const dx = cc + 0.5 - cx;
        const distSq = dx * dx + dySq;
        if (distSq >= maxDistSq) continue;

        drs.push(rr);
        dcs.push(cc);
        offsets.push(rowOffset + cc);
        alphas.push(opacity * Math.min(1, outer - Math.sqrt(distSq)));

        if (rr < rMin) rMin = rr;
        if (rr > rMax) rMax = rr;
        if (cc < cMin) cMin = cc;
        if (cc > cMax) cMax = cc;
      }
    }

    return {
      hybrid: false,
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

  function createHybridStamp(radius, opacity) {
    const outer = radius + 0.5;
    const outerSq = outer * outer;
    const inner = Math.max(0, radius - 0.5);
    const innerSq = inner * inner;
    const cx = 0.5 * bitmapScale;
    const cy = 0.5 * bitmapScale;
    const loopRMin = Math.floor(cy - outer);
    const loopRMax = Math.floor(cy + outer);

    const spans = [];
    const edr = [];
    const edc = [];
    const eoff = [];
    const ea = [];
    let rMin = Infinity;
    let rMax = -Infinity;
    let cMin = Infinity;
    let cMax = -Infinity;

    for (let rr = loopRMin; rr <= loopRMax; rr += 1) {
      const dy = rr + 0.5 - cy;
      const dySq = dy * dy;
      if (dySq >= outerSq) continue;

      const outerHalfX = Math.sqrt(outerSq - dySq);
      const cStart = Math.ceil(cx - outerHalfX - 0.5);
      const cEnd = Math.floor(cx + outerHalfX - 0.5);
      if (cStart > cEnd) continue;

      let sStart = 1;
      let sEnd = 0;
      if (dySq < innerSq) {
        const innerHalfX = Math.sqrt(innerSq - dySq);
        sStart = Math.ceil(cx - innerHalfX - 0.5);
        sEnd = Math.floor(cx + innerHalfX - 0.5);
      }

      const hasSolid = sStart <= sEnd;
      if (hasSolid) {
        spans.push(rr, sStart, sEnd);
        if (rr < rMin) rMin = rr;
        if (rr > rMax) rMax = rr;
        if (sStart < cMin) cMin = sStart;
        if (sEnd > cMax) cMax = sEnd;
      }

      const rowOff = rr * stride;
      const leftEnd = hasSolid ? Math.min(sStart - 1, cEnd) : cEnd;

      for (let cc = cStart; cc <= leftEnd; cc += 1) {
        const dx = cc + 0.5 - cx;
        const distSq = dx * dx + dySq;
        if (distSq >= outerSq) continue;

        edr.push(rr);
        edc.push(cc);
        eoff.push(rowOff + cc);
        ea.push(opacity * Math.min(1, outer - Math.sqrt(distSq)));

        if (rr < rMin) rMin = rr;
        if (rr > rMax) rMax = rr;
        if (cc < cMin) cMin = cc;
        if (cc > cMax) cMax = cc;
      }

      if (hasSolid) {
        const rightStart = Math.max(sEnd + 1, cStart);
        for (let cc = rightStart; cc <= cEnd; cc += 1) {
          const dx = cc + 0.5 - cx;
          const distSq = dx * dx + dySq;
          if (distSq >= outerSq) continue;

          edr.push(rr);
          edc.push(cc);
          eoff.push(rowOff + cc);
          ea.push(opacity * Math.min(1, outer - Math.sqrt(distSq)));

          if (rr < rMin) rMin = rr;
          if (rr > rMax) rMax = rr;
          if (cc < cMin) cMin = cc;
          if (cc > cMax) cMax = cc;
        }
      }
    }

    return {
      hybrid: true,
      spans: Int16Array.from(spans),
      edr: Int16Array.from(edr),
      edc: Int16Array.from(edc),
      eoff: Int32Array.from(eoff),
      ea: Float32Array.from(ea),
      rMin,
      rMax,
      cMin,
      cMax,
    };
  }

  function createStamp(radius, opacity) {
    return radius >= HYBRID_STAMP_MIN_RADIUS
      ? createHybridStamp(radius, opacity)
      : createFlatStamp(radius, opacity);
  }

  // Composites a stamp, clipped to a pixel rect with exclusive right and bottom.
  function applyStamp(
    stamp,
    baseRow,
    baseCol,
    left,
    top,
    right,
    bottom,
    opacity,
    invOpacity
  ) {
    const rMin = baseRow + stamp.rMin;
    const rMax = baseRow + stamp.rMax;
    const cMin = baseCol + stamp.cMin;
    const cMax = baseCol + stamp.cMax;
    if (rMax < top || rMin >= bottom || cMax < left || cMin >= right) return;

    const inBounds =
      rMin >= top && rMax < bottom && cMin >= left && cMax < right;

    if (!stamp.hybrid) {
      const { offsets, alpha } = stamp;
      const len = offsets.length;
      if (inBounds) {
        const base = baseRow * stride + baseCol;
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
        if (rr < top || rr >= bottom || cc < left || cc >= right) continue;
        const idx = rr * stride + cc;
        alphaBuffer[idx] += (1 - alphaBuffer[idx]) * alpha[i];
      }
      return;
    }

    const { spans, eoff, ea, edr, edc } = stamp;
    const solidOpaque = opacity === 1;

    if (inBounds) {
      const base = baseRow * stride + baseCol;
      for (let i = 0; i < spans.length; i += 3) {
        const rowBase = base + spans[i] * stride;
        const start = rowBase + spans[i + 1];
        const end = rowBase + spans[i + 2] + 1;
        if (solidOpaque) {
          alphaBuffer.fill(1, start, end);
        } else {
          for (let idx = start; idx < end; idx += 1) {
            alphaBuffer[idx] = alphaBuffer[idx] * invOpacity + opacity;
          }
        }
      }
      for (let i = 0; i < eoff.length; i += 1) {
        const idx = base + eoff[i];
        alphaBuffer[idx] += (1 - alphaBuffer[idx]) * ea[i];
      }
      return;
    }

    for (let i = 0; i < spans.length; i += 3) {
      const rr = baseRow + spans[i];
      if (rr < top || rr >= bottom) continue;
      const start = rr * stride + Math.max(left, baseCol + spans[i + 1]);
      const end = rr * stride + Math.min(right, baseCol + spans[i + 2] + 1);
      if (start >= end) continue;
      if (solidOpaque) {
        alphaBuffer.fill(1, start, end);
      } else {
        for (let idx = start; idx < end; idx += 1) {
          alphaBuffer[idx] = alphaBuffer[idx] * invOpacity + opacity;
        }
      }
    }

    for (let i = 0; i < edr.length; i += 1) {
      const rr = baseRow + edr[i];
      const cc = baseCol + edc[i];
      if (rr < top || rr >= bottom || cc < left || cc >= right) continue;
      const idx = rr * stride + cc;
      alphaBuffer[idx] += (1 - alphaBuffer[idx]) * ea[i];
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

    const invOpacity = 1 - opacity;
    const oddScale = bitmapScale % 2 === 1;
    const halfCell = (bitmapScale - 1) >> 1;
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
          stamp = createStamp(d * radiusUnit, opacity);
          stamps[d] = stamp;
        }
        applyStamp(
          stamp,
          baseRow,
          baseCol,
          left,
          top,
          right,
          bottom,
          opacity,
          invOpacity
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
