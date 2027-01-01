import {
  DETAIL_RASTER_EXTENDED_MAX_CELL,
  DETAIL_RASTER_EXTENDED_MAX_CIRCLE_SIZE,
  DETAIL_RASTER_MAX_CELL,
} from '../config.js';

const IS_LITTLE_ENDIAN =
  new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
const SUBPIXEL_STEPS = 4;
const CACHED_STAMP_MAX_RADIUS = 6;

const rasterCanvas = document.createElement('canvas');
const rasterCtx = rasterCanvas.getContext('2d');
let imageData = null;
let imageData32 = null;
let alphaBuffer = new Float32Array(0);
let bufferW = 0;
let bufferH = 0;

let stampCache = new Map();
let stampCacheRadiusUnit = -1;
let stampCacheOpacity = -1;

// Large circles overlap heavily, so vector fills overtake the raster sooner.
export function shouldUseDetailRaster(cellDevicePx, circleSize) {
  const maxCell =
    circleSize <= DETAIL_RASTER_EXTENDED_MAX_CIRCLE_SIZE
      ? DETAIL_RASTER_EXTENDED_MAX_CELL
      : DETAIL_RASTER_MAX_CELL;
  return cellDevicePx <= maxCell;
}

function ensureBuffers(width, height) {
  if (width > bufferW || height > bufferH) {
    bufferW = Math.max(bufferW, width);
    bufferH = Math.max(bufferH, height);
    rasterCanvas.width = bufferW;
    rasterCanvas.height = bufferH;
    imageData = rasterCtx.createImageData(bufferW, bufferH);
    imageData32 = new Uint32Array(imageData.data.buffer);
    alphaBuffer = new Float32Array(bufferW * bufferH);
  }

  for (let y = 0; y < height; y += 1) {
    const start = y * bufferW;
    alphaBuffer.fill(0, start, start + width);
  }
}

function buildPhaseStamp(radius, opacity, fx, fy) {
  const outer = radius + 0.5;
  const outerSq = outer * outer;
  const inner = Math.max(0, radius - 0.5);
  const innerSq = inner * inner;
  const loopRMin = Math.floor(fy - outer);
  const loopRMax = Math.floor(fy + outer);
  const rows = [];

  for (let rr = loopRMin; rr <= loopRMax; rr += 1) {
    const dy = rr + 0.5 - fy;
    const dySq = dy * dy;
    if (dySq >= outerSq) continue;

    const outerHalfX = Math.sqrt(outerSq - dySq);
    const cStart = Math.ceil(fx - outerHalfX - 0.5);
    const cEnd = Math.floor(fx + outerHalfX - 0.5);
    if (cStart > cEnd) continue;

    let sStart = 1;
    let sEnd = 0;
    if (dySq < innerSq) {
      const innerHalfX = Math.sqrt(innerSq - dySq);
      sStart = Math.ceil(fx - innerHalfX - 0.5);
      sEnd = Math.floor(fx + innerHalfX - 0.5);
    }

    const hasSolid = sStart <= sEnd;
    const leftDcs = [];
    const leftAlphas = [];
    const leftEnd = hasSolid ? Math.min(sStart - 1, cEnd) : cEnd;

    for (let cc = cStart; cc <= leftEnd; cc += 1) {
      const dx = cc + 0.5 - fx;
      const distSq = dx * dx + dySq;
      if (distSq >= outerSq) continue;
      const coverage = Math.min(1, outer - Math.sqrt(distSq));
      leftDcs.push(cc);
      leftAlphas.push(opacity * coverage);
    }

    const rightDcs = [];
    const rightAlphas = [];
    if (hasSolid) {
      const rightStart = Math.max(sEnd + 1, cStart);
      for (let cc = rightStart; cc <= cEnd; cc += 1) {
        const dx = cc + 0.5 - fx;
        const distSq = dx * dx + dySq;
        if (distSq >= outerSq) continue;
        const coverage = Math.min(1, outer - Math.sqrt(distSq));
        rightDcs.push(cc);
        rightAlphas.push(opacity * coverage);
      }
    }

    const edgeLen = leftDcs.length + rightDcs.length;
    let edgeDc = null;
    let edgeAlpha = null;
    if (edgeLen > 0) {
      edgeDc = new Int16Array(edgeLen);
      edgeAlpha = new Float32Array(edgeLen);
      for (let i = 0; i < leftDcs.length; i += 1) {
        edgeDc[i] = leftDcs[i];
        edgeAlpha[i] = leftAlphas[i];
      }
      const offset = leftDcs.length;
      for (let i = 0; i < rightDcs.length; i += 1) {
        edgeDc[offset + i] = rightDcs[i];
        edgeAlpha[offset + i] = rightAlphas[i];
      }
    }

    if (!hasSolid && edgeLen === 0) continue;

    rows.push({
      dr: rr,
      sStart: hasSolid ? sStart : 1,
      sEnd: hasSolid ? sEnd : 0,
      edgeDc,
      edgeAlpha,
    });
  }

  return rows;
}

function getPhaseStamp(d, radius, opacity, px, py) {
  const key = (d << 4) | (py << 2) | px;
  let rows = stampCache.get(key);
  if (!rows) {
    rows = buildPhaseStamp(
      radius,
      opacity,
      px / SUBPIXEL_STEPS,
      py / SUBPIXEL_STEPS
    );
    stampCache.set(key, rows);
  }
  return rows;
}

function splatRows(rows, baseX, baseY, width, height, opacity, invOpacity) {
  const solidOpaque = opacity === 1;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const yy = baseY + row.dr;
    if (yy < 0 || yy >= height) continue;

    const rowOffset = yy * bufferW;

    if (row.sStart <= row.sEnd) {
      let x0 = baseX + row.sStart;
      let x1 = baseX + row.sEnd;
      if (x0 < 0) x0 = 0;
      if (x1 >= width) x1 = width - 1;
      if (x0 <= x1) {
        const start = rowOffset + x0;
        const end = rowOffset + x1 + 1;
        if (solidOpaque) {
          alphaBuffer.fill(1, start, end);
        } else {
          for (let idx = start; idx < end; idx += 1) {
            alphaBuffer[idx] = alphaBuffer[idx] * invOpacity + opacity;
          }
        }
      }
    }

    const { edgeDc, edgeAlpha } = row;
    if (!edgeDc) continue;

    for (let j = 0; j < edgeDc.length; j += 1) {
      const xx = baseX + edgeDc[j];
      if (xx < 0 || xx >= width) continue;
      const idx = rowOffset + xx;
      alphaBuffer[idx] += (1 - alphaBuffer[idx]) * edgeAlpha[j];
    }
  }
}

function splatLargeCircle(
  cx,
  cy,
  radius,
  opacity,
  invOpacity,
  width,
  height
) {
  const outer = radius + 0.5;
  const outerSq = outer * outer;
  const inner = Math.max(0, radius - 0.5);
  const innerSq = inner * inner;
  const solidOpaque = opacity === 1;

  let y0 = Math.floor(cy - outer);
  let y1 = Math.floor(cy + outer);
  if (y0 < 0) y0 = 0;
  if (y1 >= height) y1 = height - 1;

  for (let yy = y0; yy <= y1; yy += 1) {
    const dy = yy + 0.5 - cy;
    const dySq = dy * dy;
    if (dySq >= outerSq) continue;

    const outerHalfX = Math.sqrt(outerSq - dySq);
    let xStart = Math.ceil(cx - outerHalfX - 0.5);
    let xEnd = Math.floor(cx + outerHalfX - 0.5);
    if (xStart < 0) xStart = 0;
    if (xEnd >= width) xEnd = width - 1;
    if (xStart > xEnd) continue;

    const rowOffset = yy * bufferW;

    let sStart = 1;
    let sEnd = 0;
    if (dySq < innerSq) {
      const innerHalfX = Math.sqrt(innerSq - dySq);
      sStart = Math.ceil(cx - innerHalfX - 0.5);
      sEnd = Math.floor(cx + innerHalfX - 0.5);
      if (sStart < xStart) sStart = xStart;
      if (sEnd > xEnd) sEnd = xEnd;
    }

    const hasSolid = sStart <= sEnd;
    if (hasSolid) {
      const start = rowOffset + sStart;
      const end = rowOffset + sEnd + 1;
      if (solidOpaque) {
        alphaBuffer.fill(1, start, end);
      } else {
        for (let idx = start; idx < end; idx += 1) {
          alphaBuffer[idx] = alphaBuffer[idx] * invOpacity + opacity;
        }
      }
    }

    const leftEnd = hasSolid ? sStart - 1 : xEnd;
    for (let xx = xStart; xx <= leftEnd; xx += 1) {
      const dx = xx + 0.5 - cx;
      const distSq = dx * dx + dySq;
      if (distSq >= outerSq) continue;
      const a = opacity * Math.min(1, outer - Math.sqrt(distSq));
      const idx = rowOffset + xx;
      alphaBuffer[idx] += (1 - alphaBuffer[idx]) * a;
    }

    if (hasSolid) {
      for (let xx = sEnd + 1; xx <= xEnd; xx += 1) {
        const dx = xx + 0.5 - cx;
        const distSq = dx * dx + dySq;
        if (distSq >= outerSq) continue;
        const a = opacity * Math.min(1, outer - Math.sqrt(distSq));
        const idx = rowOffset + xx;
        alphaBuffer[idx] += (1 - alphaBuffer[idx]) * a;
      }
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
  const rectW = dx1 - dx0;
  const rectH = dy1 - dy0;
  if (rectW <= 0 || rectH <= 0) return;

  const { size, scale, offsetX, offsetY } = viewState;
  const { opacity, circleSize } = settings;
  const values = layout.getValues();
  const maxValue = layout.getMaxValue();
  const half = (size - 1) / 2;

  const scalePx = scale * dpr;
  const radiusCellsUnit = circleSize;
  const radiusUnitPx = radiusCellsUnit * scalePx;
  const invOpacity = 1 - opacity;

  if (
    radiusUnitPx !== stampCacheRadiusUnit ||
    opacity !== stampCacheOpacity
  ) {
    stampCache.clear();
    stampCacheRadiusUnit = radiusUnitPx;
    stampCacheOpacity = opacity;
  }

  ensureBuffers(rectW, rectH);

  const originX = offsetX * dpr - dx0;
  const originY = offsetY * dpr - dy0;
  const pad = Math.ceil(maxValue * radiusCellsUnit);

  const colStart = Math.max(
    -half,
    Math.floor((dx0 / dpr - offsetX) / scale + 0.5) - pad
  );
  const colEnd = Math.min(
    half,
    Math.floor((dx1 / dpr - offsetX) / scale + 0.5) + pad
  );
  const rowStart = Math.max(
    -half,
    Math.floor((dy0 / dpr - offsetY) / scale + 0.5) - pad
  );
  const rowEnd = Math.min(
    half,
    Math.floor((dy1 / dpr - offsetY) / scale + 0.5) + pad
  );

  const subpixelMaxD = Math.floor(0.5 / radiusUnitPx);
  const cachedMaxD = Math.floor(CACHED_STAMP_MAX_RADIUS / radiusUnitPx);
  const subpixelAreaFactor = opacity * Math.PI * radiusUnitPx * radiusUnitPx;

  for (let row = rowStart; row <= rowEnd; row += 1) {
    const cy = originY + row * scalePx;
    const rowOffset = (row + half) * size + half;

    for (let col = colStart; col <= colEnd; col += 1) {
      const d = values[rowOffset + col];
      if (d === 0) continue;

      const cx = originX + col * scalePx;

      if (d <= subpixelMaxD) {
        const a = Math.min(opacity, d * d * subpixelAreaFactor);
        const gx = cx - 0.5;
        const gy = cy - 0.5;
        const ix = Math.floor(gx);
        const iy = Math.floor(gy);
        const fx = gx - ix;
        const fy = gy - iy;
        const invFx = 1 - fx;
        const invFy = 1 - fy;

        if (iy >= 0 && iy < rectH) {
          const rowIdx = iy * bufferW;
          if (ix >= 0 && ix < rectW) {
            const idx = rowIdx + ix;
            alphaBuffer[idx] += (1 - alphaBuffer[idx]) * (a * invFx * invFy);
          }
          const ix1 = ix + 1;
          if (ix1 >= 0 && ix1 < rectW) {
            const idx = rowIdx + ix1;
            alphaBuffer[idx] += (1 - alphaBuffer[idx]) * (a * fx * invFy);
          }
        }
        const iy1 = iy + 1;
        if (iy1 >= 0 && iy1 < rectH) {
          const rowIdx = iy1 * bufferW;
          if (ix >= 0 && ix < rectW) {
            const idx = rowIdx + ix;
            alphaBuffer[idx] += (1 - alphaBuffer[idx]) * (a * invFx * fy);
          }
          const ix1 = ix + 1;
          if (ix1 >= 0 && ix1 < rectW) {
            const idx = rowIdx + ix1;
            alphaBuffer[idx] += (1 - alphaBuffer[idx]) * (a * fx * fy);
          }
        }
        continue;
      }

      const radius = d * radiusUnitPx;

      if (d <= cachedMaxD) {
        let baseX = Math.floor(cx);
        let baseY = Math.floor(cy);
        let px = Math.round((cx - baseX) * SUBPIXEL_STEPS);
        let py = Math.round((cy - baseY) * SUBPIXEL_STEPS);
        if (px === SUBPIXEL_STEPS) {
          px = 0;
          baseX += 1;
        }
        if (py === SUBPIXEL_STEPS) {
          py = 0;
          baseY += 1;
        }
        const rows = getPhaseStamp(d, radius, opacity, px, py);
        splatRows(rows, baseX, baseY, rectW, rectH, opacity, invOpacity);
        continue;
      }

      splatLargeCircle(cx, cy, radius, opacity, invOpacity, rectW, rectH);
    }
  }

  const { r, g, b } = theme.accentRgb;
  if (IS_LITTLE_ENDIAN) {
    const bgr = (b << 16) | (g << 8) | r;
    for (let y = 0; y < rectH; y += 1) {
      const start = y * bufferW;
      const end = start + rectW;
      for (let idx = start; idx < end; idx += 1) {
        const v = alphaBuffer[idx];
        if (v > 0) {
          const a = (v * 255 + 0.5) | 0;
          imageData32[idx] = a > 0 ? ((a << 24) | bgr) >>> 0 : 0;
        } else {
          imageData32[idx] = 0;
        }
      }
    }
  } else {
    const data = imageData.data;
    for (let y = 0; y < rectH; y += 1) {
      const start = y * bufferW;
      const end = start + rectW;
      for (let idx = start; idx < end; idx += 1) {
        const off = idx * 4;
        const v = alphaBuffer[idx];
        if (v > 0) {
          const a = (v * 255 + 0.5) | 0;
          if (a > 0) {
            data[off] = r;
            data[off + 1] = g;
            data[off + 2] = b;
            data[off + 3] = a;
          } else {
            data[off + 3] = 0;
          }
        } else {
          data[off + 3] = 0;
        }
      }
    }
  }

  rasterCtx.putImageData(imageData, 0, 0, 0, 0, rectW, rectH);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(rasterCanvas, 0, 0, rectW, rectH, dx0, dy0, rectW, rectH);
  ctx.restore();
}
