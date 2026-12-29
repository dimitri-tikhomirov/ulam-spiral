import { CIRCLE_SCALE } from '../config.js';
import { numberAt } from '../math/spiral.js';
import { contrastRatio, relativeLuminance } from './theme.js';

const MIN_COVER_RADIUS = 0.35;

let cachedFontFamily = '';
let cachedDigitWidth = 0.6;
let coverCountsBuffer = new Uint8Array(0);

export function resetDigitWidthCache() {
  cachedFontFamily = '';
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

export function drawDetail(
  ctx,
  dpr,
  viewState,
  theme,
  layout,
  settings
) {
  const { size, width, height, scale, offsetX, offsetY } = viewState;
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

  // Background and grid surface
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  const gridSize = size * scale;
  const gridLeft = offsetX - gridSize / 2;
  const gridTop = offsetY - gridSize / 2;

  ctx.fillStyle = theme.surface;
  ctx.fillRect(gridLeft, gridTop, gridSize, gridSize);

  // Visible cell bounds
  const colStart = Math.max(
    -half,
    Math.floor((0 - offsetX) / scale + 0.5)
  );
  const colEnd = Math.min(
    half,
    Math.floor((width - offsetX) / scale + 0.5)
  );
  const rowStart = Math.max(
    -half,
    Math.floor((0 - offsetY) / scale + 0.5)
  );
  const rowEnd = Math.min(
    half,
    Math.floor((height - offsetY) / scale + 0.5)
  );

  if (colStart > colEnd || rowStart > rowEnd) return;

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
        Math.max(0, (offsetX + (colStart - 0.5) * scale) * dpr)
      );
      const xMaxPx = Math.round(
        Math.min(width * dpr, (offsetX + (colEnd + 0.5) * scale) * dpr)
      );
      const yMinPx = Math.round(
        Math.max(0, (offsetY + (rowStart - 0.5) * scale) * dpr)
      );
      const yMaxPx = Math.round(
        Math.min(height * dpr, (offsetY + (rowEnd + 0.5) * scale) * dpr)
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

  // Precompute number sizing so divisor circle pass knows whether to track coverage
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
}
