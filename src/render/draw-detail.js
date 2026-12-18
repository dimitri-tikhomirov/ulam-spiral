import { numberAt } from '../math/spiral.js';

let cachedFontFamily = '';
let cachedDigitWidth = 0.6;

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
  settings,
  hoveredCell
) {
  const { size, width, height, scale, offsetX, offsetY } = viewState;
  const { rotation, startDirection, showNumbers, showGrid, circleScale } =
    settings;
  const mask = layout.getMask();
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

  // Prime circles
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const radius = 0.5 * scale * circleScale;

  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  for (let row = rowStart; row <= rowEnd; row += 1) {
    const cy = offsetY + row * scale;
    const rowOffset = (row + half) * size + half;

    for (let col = colStart; col <= colEnd; col += 1) {
      if (mask[rowOffset + col] !== 1) continue;
      const cx = offsetX + col * scale;
      ctx.moveTo(cx + radius, cy);
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    }
  }
  ctx.fill();

  // Numbers
  if (showNumbers) {
    const digitWidth = getDigitWidth(ctx, theme.fontSans);
    const fontSizes = new Array(8);
    const alphas = new Array(8);
    let anyVisible = false;

    for (let d = 1; d <= 7; d += 1) {
      const fontSize = Math.min(
        0.42 * scale,
        (0.8 * scale) / (d * digitWidth)
      );
      fontSizes[d] = fontSize;
      alphas[d] = clamp((fontSize - 8) / 2, 0, 1);
      if (alphas[d] > 0) {
        anyVisible = true;
      }
    }

    if (anyVisible) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      let lastDigits = -1;
      let lastPrime = -1;
      let lastAlpha = -1;

      for (let row = rowStart; row <= rowEnd; row += 1) {
        const cy = offsetY + row * scale;
        const y = -row;
        const rowOffset = (row + half) * size + half;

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

          const prime = mask[rowOffset + col];
          if (prime !== lastPrime) {
            ctx.fillStyle = prime === 1 ? theme.onAccent : theme.textMuted;
            lastPrime = prime;
          }

          const cx = offsetX + col * scale;
          ctx.fillText(String(n), cx, cy);
        }
      }

      ctx.globalAlpha = 1;
    }
  }

  // Hover ring
  if (hoveredCell && scale >= 6) {
    const { col, row } = hoveredCell;
    if (col >= -half && col <= half && row >= -half && row <= half) {
      const left = offsetX + (col - 0.5) * scale;
      const top = offsetY + (row - 0.5) * scale;
      const strokeWidth = scale >= 24 ? 2 : 1.5;
      const inset = strokeWidth / 2;

      ctx.save();
      ctx.strokeStyle = theme.text;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = strokeWidth;
      ctx.strokeRect(
        left + inset,
        top + inset,
        scale - strokeWidth,
        scale - strokeWidth
      );
      ctx.restore();
    }
  }
}
