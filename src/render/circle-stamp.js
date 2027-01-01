// Below this radius, solid spans are too short to beat per-pixel blending.
const SPAN_MIN_RADIUS = 4;

const IS_LITTLE_ENDIAN =
  new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

// Shift that puts an alpha byte in place within a Uint32 view of ImageData.
export const ALPHA_SHIFT = IS_LITTLE_ENDIAN ? 24 : 0;

// Packs a color for a Uint32 view of ImageData, leaving the alpha byte empty.
export function packRgb({ r, g, b }) {
  return IS_LITTLE_ENDIAN
    ? (b << 16) | (g << 8) | r
    : (r << 24) | (g << 16) | (b << 8);
}

// Precomputes an antialiased circle for a buffer with the given row stride.
// The center is relative to the pixel the stamp is later placed at.
export function createStamp(radius, opacity, centerX, centerY, stride) {
  const outer = radius + 0.5;
  const outerSq = outer * outer;
  const innerSq = radius >= SPAN_MIN_RADIUS ? (radius - 0.5) ** 2 : 0;
  const firstRow = Math.floor(centerY - outer);
  const lastRow = Math.floor(centerY + outer);

  const spans = [];
  const rows = [];
  const cols = [];
  const alphas = [];
  let rowMin = Infinity;
  let rowMax = -Infinity;
  let colMin = Infinity;
  let colMax = -Infinity;

  for (let row = firstRow; row <= lastRow; row += 1) {
    const dy = row + 0.5 - centerY;
    const dySq = dy * dy;
    if (dySq >= outerSq) continue;

    const outerHalfX = Math.sqrt(outerSq - dySq);
    const colStart = Math.ceil(centerX - outerHalfX - 0.5);
    const colEnd = Math.floor(centerX + outerHalfX - 0.5);
    if (colStart > colEnd) continue;

    let solidStart = 1;
    let solidEnd = 0;
    if (dySq < innerSq) {
      const innerHalfX = Math.sqrt(innerSq - dySq);
      solidStart = Math.ceil(centerX - innerHalfX - 0.5);
      solidEnd = Math.floor(centerX + innerHalfX - 0.5);
    }
    const hasSolid = solidStart <= solidEnd;
    if (hasSolid) {
      spans.push(row, solidStart, solidEnd);
    }

    for (let col = colStart; col <= colEnd; col += 1) {
      if (hasSolid && col === solidStart) {
        col = solidEnd;
        continue;
      }
      const dx = col + 0.5 - centerX;
      const distSq = dx * dx + dySq;
      if (distSq >= outerSq) continue;

      rows.push(row);
      cols.push(col);
      alphas.push(opacity * Math.min(1, outer - Math.sqrt(distSq)));
    }

    rowMin = Math.min(rowMin, row);
    rowMax = Math.max(rowMax, row);
    colMin = Math.min(colMin, colStart);
    colMax = Math.max(colMax, colEnd);
  }

  return {
    opacity,
    spans: Int16Array.from(spans),
    rows: Int16Array.from(rows),
    cols: Int16Array.from(cols),
    offsets: Int32Array.from(rows, (row, i) => row * stride + cols[i]),
    alphas: Float32Array.from(alphas),
    rowMin,
    rowMax,
    colMin,
    colMax,
  };
}

// Source-over blends a run of pixels with one opacity.
export function blendSpan(buffer, start, end, opacity) {
  if (opacity === 1) {
    buffer.fill(1, start, end);
    return;
  }
  const invOpacity = 1 - opacity;
  for (let i = start; i < end; i += 1) {
    buffer[i] = buffer[i] * invOpacity + opacity;
  }
}

// Source-over blends a stamp, clipped to a pixel rect with exclusive right and
// bottom.
export function applyStamp(
  buffer,
  stride,
  stamp,
  baseRow,
  baseCol,
  left,
  top,
  right,
  bottom
) {
  const rowMin = baseRow + stamp.rowMin;
  const rowMax = baseRow + stamp.rowMax;
  const colMin = baseCol + stamp.colMin;
  const colMax = baseCol + stamp.colMax;
  if (rowMax < top || rowMin >= bottom || colMax < left || colMin >= right) {
    return;
  }

  const { opacity, spans, offsets, alphas } = stamp;

  if (
    rowMin >= top &&
    rowMax < bottom &&
    colMin >= left &&
    colMax < right
  ) {
    const base = baseRow * stride + baseCol;
    for (let i = 0; i < spans.length; i += 3) {
      const rowBase = base + spans[i] * stride;
      blendSpan(
        buffer,
        rowBase + spans[i + 1],
        rowBase + spans[i + 2] + 1,
        opacity
      );
    }
    for (let i = 0; i < offsets.length; i += 1) {
      const index = base + offsets[i];
      buffer[index] += (1 - buffer[index]) * alphas[i];
    }
    return;
  }

  for (let i = 0; i < spans.length; i += 3) {
    const row = baseRow + spans[i];
    if (row < top || row >= bottom) continue;
    blendSpan(
      buffer,
      row * stride + Math.max(left, baseCol + spans[i + 1]),
      row * stride + Math.min(right, baseCol + spans[i + 2] + 1),
      opacity
    );
  }

  const { rows, cols } = stamp;
  for (let i = 0; i < rows.length; i += 1) {
    const row = baseRow + rows[i];
    const col = baseCol + cols[i];
    if (row < top || row >= bottom || col < left || col >= right) continue;
    const index = row * stride + col;
    buffer[index] += (1 - buffer[index]) * alphas[i];
  }
}
