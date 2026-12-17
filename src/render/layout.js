import { isPrime } from '../math/primes.js';
import { numberAt } from '../math/spiral.js';

export function createLayout() {
  let size = 0;
  let rotation = 'ccw';
  let startDirection = 'right';
  let mask = new Uint8Array(0);

  const bitmap = document.createElement('canvas');
  const bitmapCtx = bitmap.getContext('2d');
  let imageData = null;

  function buildMask(
    nextSize,
    nextRotation,
    nextStartDirection = 'right'
  ) {
    size = nextSize;
    rotation = nextRotation;
    startDirection = nextStartDirection;

    const total = size * size;
    if (mask.length !== total) {
      mask = new Uint8Array(total);
    }

    const half = (size - 1) / 2;
    let index = 0;

    for (let row = -half; row <= half; row += 1) {
      const y = -row;
      for (let col = -half; col <= half; col += 1) {
        const n = numberAt(col, y, rotation, startDirection);
        mask[index] = isPrime(n) ? 1 : 0;
        index += 1;
      }
    }

    bitmap.width = size;
    bitmap.height = size;
    imageData = bitmapCtx.createImageData(size, size);
  }

  function recolor(accentRgb, circleScale) {
    if (!imageData) return;

    const data = imageData.data;
    const total = mask.length;
    const alpha = Math.round(
      Math.min(1, (Math.PI / 4) * circleScale * circleScale) * 255
    );
    const { r, g, b } = accentRgb;

    for (let i = 0; i < total; i += 1) {
      const offset = i * 4;
      if (mask[i] === 1) {
        data[offset] = r;
        data[offset + 1] = g;
        data[offset + 2] = b;
        data[offset + 3] = alpha;
      } else {
        data[offset + 3] = 0;
      }
    }

    bitmapCtx.putImageData(imageData, 0, 0);
  }

  function getSize() {
    return size;
  }

  function getMask() {
    return mask;
  }

  function getBitmap() {
    return bitmap;
  }

  return {
    buildMask,
    recolor,
    getSize,
    getMask,
    getBitmap,
  };
}
