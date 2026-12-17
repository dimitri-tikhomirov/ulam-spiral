// Coordinates (x, y) have (0, 0) at 1, x pointing right, y pointing up.
// For screen grid coordinates (col, row) centered at (0, 0) where row increases downward:
// ccw uses y = -row, cw uses y = row.
export function numberAt(x, y, rotation = 'ccw') {
  const sy = rotation === 'cw' ? -y : y;
  const k = Math.max(Math.abs(x), Math.abs(sy));

  if (k === 0) return 1;

  const prev = (2 * k - 1) * (2 * k - 1);

  if (x === k && sy > -k) {
    return prev + (sy + k);
  }
  if (sy === k && x < k) {
    return prev + 2 * k + (k - x);
  }
  if (x === -k && sy < k) {
    return prev + 4 * k + (k - sy);
  }
  return prev + 6 * k + (x + k);
}
