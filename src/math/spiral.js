// Coordinates (x, y) have (0, 0) at 1, x pointing right, y pointing up.
// Callers with screen grid coordinates (col, row) where row increases downward
// should pass x = col and y = -row.
export function numberAt(
  x,
  y,
  rotation = 'ccw',
  startDirection = 'right'
) {
  let rx = x;
  let ry = y;

  if (startDirection === 'top') {
    rx = y;
    ry = -x;
  } else if (startDirection === 'left') {
    rx = -x;
    ry = -y;
  } else if (startDirection === 'down') {
    rx = -y;
    ry = x;
  }

  const sy = rotation === 'cw' ? -ry : ry;
  const k = Math.max(Math.abs(rx), Math.abs(sy));

  if (k === 0) return 1;

  const prev = (2 * k - 1) * (2 * k - 1);

  if (rx === k && sy > -k) {
    return prev + (sy + k);
  }
  if (sy === k && rx < k) {
    return prev + 2 * k + (k - rx);
  }
  if (rx === -k && sy < k) {
    return prev + 4 * k + (k - sy);
  }
  return prev + 6 * k + (rx + k);
}
