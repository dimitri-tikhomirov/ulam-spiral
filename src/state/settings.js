import {
  COLOR_PRESETS,
  DEFAULT_SIZE,
  MAX_SIZE,
  MIN_SIZE,
  ROTATIONS,
} from '../config.js';

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

export const defaultSettings = {
  size: DEFAULT_SIZE,
  rotation: 'ccw',
  showNumbers: true,
  color: 'teal',
  customColor: '#d9772b',
  circleScale: 1,
};

export function normalizeSize(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_SIZE;

  const clamped = Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(num)));
  const odd = 2 * Math.round((clamped - 1) / 2) + 1;
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, odd));
}

export function normalizeSettings(input) {
  if (!input || typeof input !== 'object') {
    return { ...defaultSettings };
  }

  const size =
    input.size === undefined ? defaultSettings.size : normalizeSize(input.size);

  const rotation = ROTATIONS.includes(input.rotation)
    ? input.rotation
    : defaultSettings.rotation;

  const showNumbers =
    typeof input.showNumbers === 'boolean'
      ? input.showNumbers
      : defaultSettings.showNumbers;

  const color =
    COLOR_PRESETS.includes(input.color) || input.color === 'custom'
      ? input.color
      : defaultSettings.color;

  const customColor =
    typeof input.customColor === 'string' && HEX_COLOR_RE.test(input.customColor)
      ? input.customColor.toLowerCase()
      : defaultSettings.customColor;

  const circleScale =
    typeof input.circleScale === 'number' &&
    Number.isFinite(input.circleScale) &&
    input.circleScale > 0
      ? input.circleScale
      : defaultSettings.circleScale;

  return {
    size,
    rotation,
    showNumbers,
    color,
    customColor,
    circleScale,
  };
}
