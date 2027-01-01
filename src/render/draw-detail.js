import { CIRCLE_SCALE } from '../config.js';
import { numberAt } from '../math/spiral.js';
import {
  drawDetailDivisorsRaster,
  shouldUseDetailRaster,
} from './detail-raster.js';
import { contrastRatio, relativeLuminance } from './theme.js';

const MIN_COVER_RADIUS = 0.35;

let cachedFontFamily = '';
let cachedDigitWidth = 0.6;
let coverCountsBuffer = new Uint8Array(0);

const cacheCanvas = document.createElement('canvas');
const cacheCtx = cacheCanvas.getContext('2d');
let cacheValid = false;
let cacheKey = '';
let cachedOffsetX = 0;
let cachedOffsetY = 0;

export function resetDigitWidthCache() {
  cachedFontFamily = '';
}

export function invalidateDetailCache() {
  cacheValid = false;
}

function getCoverCounts(length) {
  if (coverCountsBuffer.length < length) {
    coverCountsBuffer = new Uint8Array(length);
  }
  coverCountsBuffer.fill(0, 0, length);
  return coverCountsBuffer;
}

function shouldUseOnAccent(count, opacity, theme) {
  if (count <= 0) return false;

  const alpha = 1 - (1 - opacity) ** count;
  const invAlpha = 1 - alpha;
  const { surfaceRgb, accentRgb, textLuminance, onAccentLuminance } = theme;
  const bgLuminance = relativeLuminance({
    r: surfaceRgb.r * invAlpha + accentRgb.r * alpha,
    g: surfaceRgb.g * invAlpha + accentRgb.g * alpha,
    b: surfaceRgb.b * invAlpha + accentRgb.b * alpha,
  });

  return (
    contrastRatio(bgLuminance, onAccentLuminance) >
    contrastRatio(bgLuminance, textLuminance)
  );
}

function getDigitWidth(ctx, fontSans) {
  if (fontSans === cachedFontFamily) return cachedDigitWidth;

  ctx.font = `500 100px ${fontSans}`;
  cachedDigitWidth = ctx.measureText('0').width / 100;
  cachedFontFamily = fontSans;
  return cachedDigitWidth;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function countDigits(n) {
  if (n < 10) return 1;
  if (n < 100) return 2;
  if (n < 1000) return 3;
  if (n < 10000) return 4;
  if (n < 100000) return 5;
  if (n < 1000000) return 6;
  return 7;
}

function makeCacheKey(dpr, widthPx, heightPx, viewState, theme, settings) {
  return [
    dpr,
    widthPx,
    heightPx,
    viewState.size,
    viewState.scale,
    settings.rotation,
    settings.startDirection,
    settings.circleMode,
    settings.showNumbers ? 1 : 0,
    settings.showGrid ? 1 : 0,
    settings.opacity,
    settings.circleSize,
    theme.bg,
    theme.surface,
    theme.gridLine,
    theme.accent,
    theme.text,
    theme.onAccent,
  ].join('|');
}

export function renderDetailRegion(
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
  const {
    rotation,
    startDirection,
    circleMode,
    showNumbers,
    showGrid,
    opacity,
    circleSize,
  } = settings;
  const values = layout.getValues();
  const maxValue = layout.getMaxValue();
  const half = (size - 1) / 2;

  const isFullFrame =
    dx0 === 0 && dy0 === 0 && dx1 === ctx.canvas.width && dy1 === ctx.canvas.height;

  ctx.save();
  if (!isFullFrame) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(dx0, dy0, rectW, rectH);
    ctx.clip();
  }

  // Background and grid surface
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = theme.bg;
  ctx.fillRect(dx0, dy0, rectW, rectH);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const gridSize = size * scale;
  const gridLeft = offsetX - gridSize / 2;
  const gridTop = offsetY - gridSize / 2;

  ctx.fillStyle = theme.surface;
  ctx.fillRect(gridLeft, gridTop, gridSize, gridSize);

  const rx0 = dx0 / dpr;
  const rx1 = dx1 / dpr;
  const ry0 = dy0 / dpr;
  const ry1 = dy1 / dpr;

  // Precompute number sizing so bounds and divisor circle pass know whether numbers are visible
  const fontSizes = showNumbers ? new Array(8) : null;
  const alphas = showNumbers ? new Array(8) : null;
  let anyNumbersVisible = false;

  if (showNumbers) {
    const digitWidth = getDigitWidth(ctx, theme.fontSans);

    for (let d = 1; d <= 7; d += 1) {
      const fontSize = Math.min(
        0.42 * scale,
        (0.8 * scale) / (d * digitWidth)
      );
      fontSizes[d] = fontSize;
      alphas[d] = clamp((fontSize - 8) / 2, 0, 1);
      if (alphas[d] > 0) {
        anyNumbersVisible = true;
      }
    }
  }

  // Pad by 1 cell when numbers are visible so strip edges never clip glyphs.
  const cellPad = anyNumbersVisible ? 1 : 0;
  const colStart = Math.max(
    -half,
    Math.floor((rx0 - offsetX) / scale + 0.5) - cellPad
  );
  const colEnd = Math.min(
    half,
    Math.floor((rx1 - offsetX) / scale + 0.5) + cellPad
  );
  const rowStart = Math.max(
    -half,
    Math.floor((ry0 - offsetY) / scale + 0.5) - cellPad
  );
  const rowEnd = Math.min(
    half,
    Math.floor((ry1 - offsetY) / scale + 0.5) + cellPad
  );

  if (colStart > colEnd || rowStart > rowEnd) {
    ctx.restore();
    return;
  }

  // Grid lines in device pixels for crisp 1 px lines
  if (showGrid) {
    const lineAlpha = clamp((scale - 5) / 7, 0, 1);
    if (lineAlpha > 0) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = lineAlpha;
      ctx.strokeStyle = theme.gridLine;
      ctx.lineWidth = 1;

      const xMinPx = Math.round(
        Math.max(dx0, (offsetX + (colStart - 0.5) * scale) * dpr)
      );
      const xMaxPx = Math.round(
        Math.min(dx1, (offsetX + (colEnd + 0.5) * scale) * dpr)
      );
      const yMinPx = Math.round(
        Math.max(dy0, (offsetY + (rowStart - 0.5) * scale) * dpr)
      );
      const yMaxPx = Math.round(
        Math.min(dy1, (offsetY + (rowEnd + 0.5) * scale) * dpr)
      );

      ctx.beginPath();
      for (let col = colStart; col <= colEnd + 1; col += 1) {
        const x = Math.floor((offsetX + (col - 0.5) * scale) * dpr) + 0.5;
        ctx.moveTo(x, yMinPx);
        ctx.lineTo(x, yMaxPx);
      }
      for (let row = rowStart; row <= rowEnd + 1; row += 1) {
        const y = Math.floor((offsetY + (row - 0.5) * scale) * dpr) + 0.5;
        ctx.moveTo(xMinPx, y);
        ctx.lineTo(xMaxPx, y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  const visCols = colEnd - colStart + 1;
  const visRows = rowEnd - rowStart + 1;
  const trackCoverage = circleMode === 'divisors' && anyNumbersVisible;
  const coverCounts = trackCoverage
    ? getCoverCounts(visCols * visRows)
    : null;

  // Circles (clipped to grid bounds)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.save();
  ctx.beginPath();
  ctx.rect(gridLeft, gridTop, gridSize, gridSize);
  ctx.clip();

  if (circleMode === 'divisors') {
    // The raster does not track number coverage, so visible numbers need vectors.
    if (!anyNumbersVisible && shouldUseDetailRaster(scale * dpr, circleSize)) {
      drawDetailDivisorsRaster(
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
      );
    } else {
      const radiusCellsUnit = circleSize * CIRCLE_SCALE;
      const radiusUnit = radiusCellsUnit * scale;
      // Leave 0.5 device px per circle so adjacent AA fringes never overlap.
      const smallMaxRadiusPx = 0.5 * scale - 0.5 / dpr;
      const smallMaxD = Math.max(0, Math.floor(smallMaxRadiusPx / radiusUnit));
      const minCoverD = Math.ceil(MIN_COVER_RADIUS / radiusCellsUnit);

      ctx.fillStyle = theme.accent;
      ctx.globalAlpha = opacity;

      // Pass 1: non-overlapping small circles batched into a single path.
      // Source-over blending of identical color and opacity is commutative,
      // so drawing all small circles before larger ones is pixel-exact.
      if (smallMaxD >= 1) {
        ctx.beginPath();
        for (let row = rowStart; row <= rowEnd; row += 1) {
          const cy = offsetY + row * scale;
          const rowOffset = (row + half) * size + half;
          const coverRowOffset = (row - rowStart) * visCols - colStart;

          for (let col = colStart; col <= colEnd; col += 1) {
            const d = values[rowOffset + col];
            if (d === 0 || d > smallMaxD) continue;

            const cx = offsetX + col * scale;
            const radius = d * radiusUnit;
            ctx.moveTo(cx + radius, cy);
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);

            if (coverCounts && d >= minCoverD) {
              const idx = coverRowOffset + col;
              if (coverCounts[idx] < 255) {
                coverCounts[idx] += 1;
              }
            }
          }
        }
        ctx.fill();
      }

      // Pass 2: larger circles that can overlap adjacent cells.
      if (maxValue > smallMaxD) {
        const pad = Math.ceil(maxValue * radiusCellsUnit);
        const drawColStart = Math.max(-half, colStart - pad);
        const drawColEnd = Math.min(half, colEnd + pad);
        const drawRowStart = Math.max(-half, rowStart - pad);
        const drawRowEnd = Math.min(half, rowEnd + pad);

        for (let row = drawRowStart; row <= drawRowEnd; row += 1) {
          const cy = offsetY + row * scale;
          const rowOffset = (row + half) * size + half;

          for (let col = drawColStart; col <= drawColEnd; col += 1) {
            const d = values[rowOffset + col];
            if (d <= smallMaxD) continue;

            const cx = offsetX + col * scale;
            const radius = d * radiusUnit;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fill();

            if (!coverCounts) continue;
            const radiusCells = d * radiusCellsUnit;
            if (radiusCells < MIN_COVER_RADIUS) continue;

            const rSq = radiusCells * radiusCells;
            const rFloor = Math.floor(radiusCells);
            const targetRowStart = Math.max(rowStart, row - rFloor);
            const targetRowEnd = Math.min(rowEnd, row + rFloor);
            const targetColStart = Math.max(colStart, col - rFloor);
            const targetColEnd = Math.min(colEnd, col + rFloor);

            for (let tr = targetRowStart; tr <= targetRowEnd; tr += 1) {
              const dy = tr - row;
              const dySq = dy * dy;
              const coverRowOffset = (tr - rowStart) * visCols - colStart;

              for (let tc = targetColStart; tc <= targetColEnd; tc += 1) {
                const dx = tc - col;
                if (dx * dx + dySq <= rSq) {
                  const idx = coverRowOffset + tc;
                  if (coverCounts[idx] < 255) {
                    coverCounts[idx] += 1;
                  }
                }
              }
            }
          }
        }
      }
    }
  } else {
    const radius = 0.5 * scale * CIRCLE_SCALE;
    const pad = Math.max(0, Math.ceil(0.5 * CIRCLE_SCALE - 0.5));
    const drawColStart = Math.max(-half, colStart - pad);
    const drawColEnd = Math.min(half, colEnd + pad);
    const drawRowStart = Math.max(-half, rowStart - pad);
    const drawRowEnd = Math.min(half, rowEnd + pad);

    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    for (let row = drawRowStart; row <= drawRowEnd; row += 1) {
      const cy = offsetY + row * scale;
      const rowOffset = (row + half) * size + half;

      for (let col = drawColStart; col <= drawColEnd; col += 1) {
        if (values[rowOffset + col] !== 1) continue;
        const cx = offsetX + col * scale;
        ctx.moveTo(cx + radius, cy);
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }

  ctx.restore();

  // Numbers
  if (anyNumbersVisible) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let lastDigits = -1;
    let lastTone = -1;
    let lastAlpha = -1;
    const toneByCount = coverCounts ? [] : null;

    for (let row = rowStart; row <= rowEnd; row += 1) {
      const cy = offsetY + row * scale;
      const y = -row;
      const rowOffset = (row + half) * size + half;
      const coverRowOffset = (row - rowStart) * visCols - colStart;

      for (let col = colStart; col <= colEnd; col += 1) {
        const n = numberAt(col, y, rotation, startDirection);
        const d = countDigits(n);
        const alpha = alphas[d];
        if (alpha <= 0) continue;

        if (d !== lastDigits) {
          ctx.font = `500 ${fontSizes[d].toFixed(2)}px ${theme.fontSans}`;
          lastDigits = d;
        }

        if (alpha !== lastAlpha) {
          ctx.globalAlpha = alpha;
          lastAlpha = alpha;
        }

        if (coverCounts) {
          const count = coverCounts[coverRowOffset + col];
          let tone = toneByCount[count];
          if (tone === undefined) {
            tone = shouldUseOnAccent(count, opacity, theme) ? 1 : 0;
            toneByCount[count] = tone;
          }
          if (tone !== lastTone) {
            ctx.fillStyle = tone === 1 ? theme.onAccent : theme.text;
            lastTone = tone;
          }
        } else {
          const cellValue = values[rowOffset + col];
          if (cellValue !== lastTone) {
            ctx.fillStyle =
              cellValue === 1 ? theme.onAccent : theme.textMuted;
            lastTone = cellValue;
          }
        }

        const cx = offsetX + col * scale;
        ctx.fillText(String(n), cx, cy);
      }
    }

    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

export function drawDetail(ctx, dpr, viewState, theme, layout, settings) {
  const widthPx = ctx.canvas.width;
  const heightPx = ctx.canvas.height;
  if (widthPx === 0 || heightPx === 0) return;

  const key = makeCacheKey(dpr, widthPx, heightPx, viewState, theme, settings);

  if (cacheValid && key === cacheKey) {
    const dxPx = (viewState.offsetX - cachedOffsetX) * dpr;
    const dyPx = (viewState.offsetY - cachedOffsetY) * dpr;
    const shiftX = Math.round(dxPx);
    const shiftY = Math.round(dyPx);
    const isIntegerShift =
      Math.abs(dxPx - shiftX) < 1e-6 && Math.abs(dyPx - shiftY) < 1e-6;

    if (
      isIntegerShift &&
      Math.abs(shiftX) < widthPx &&
      Math.abs(shiftY) < heightPx
    ) {
      if (shiftX === 0 && shiftY === 0) return;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(cacheCanvas, shiftX, shiftY);
      ctx.restore();

      let remY0 = 0;
      let remY1 = heightPx;

      if (shiftY > 0) {
        renderDetailRegion(
          ctx,
          dpr,
          viewState,
          theme,
          layout,
          settings,
          0,
          0,
          widthPx,
          shiftY
        );
        remY0 = shiftY;
      } else if (shiftY < 0) {
        const y0 = heightPx + shiftY;
        renderDetailRegion(
          ctx,
          dpr,
          viewState,
          theme,
          layout,
          settings,
          0,
          y0,
          widthPx,
          heightPx
        );
        remY1 = y0;
      }

      if (shiftX > 0) {
        renderDetailRegion(
          ctx,
          dpr,
          viewState,
          theme,
          layout,
          settings,
          0,
          remY0,
          shiftX,
          remY1
        );
      } else if (shiftX < 0) {
        renderDetailRegion(
          ctx,
          dpr,
          viewState,
          theme,
          layout,
          settings,
          widthPx + shiftX,
          remY0,
          widthPx,
          remY1
        );
      }

      cacheCtx.globalCompositeOperation = 'copy';
      cacheCtx.drawImage(ctx.canvas, 0, 0);
      cachedOffsetX = viewState.offsetX;
      cachedOffsetY = viewState.offsetY;
      return;
    }
  }

  // Full redraw and cache update
  renderDetailRegion(ctx, dpr, viewState, theme, layout, settings, 0, 0, widthPx, heightPx);

  if (cacheCanvas.width !== widthPx || cacheCanvas.height !== heightPx) {
    cacheCanvas.width = widthPx;
    cacheCanvas.height = heightPx;
  }
  cacheCtx.globalCompositeOperation = 'copy';
  cacheCtx.drawImage(ctx.canvas, 0, 0);
  cacheValid = true;
  cacheKey = key;
  cachedOffsetX = viewState.offsetX;
  cachedOffsetY = viewState.offsetY;
}
