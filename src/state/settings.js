import {
  CIRCLE_MODES,
  COLOR_PRESETS,
  DEFAULT_SIZE,
  MAX_SIZE,
  MIN_SIZE,
  ROTATIONS,
  START_DIRECTIONS,
  THEMES,
} from '../config.js';

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

export const defaultSettings = {
  size: DEFAULT_SIZE,
  rotation: 'ccw',
  startDirection: 'right',
  circleMode: 'divisors',
  showNumbers: true,
  showGrid: true,
  theme: 'dark',
  color: 'green',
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

  const startDirection = START_DIRECTIONS.includes(input.startDirection)
    ? input.startDirection
    : defaultSettings.startDirection;

  const circleMode = CIRCLE_MODES.includes(input.circleMode)
    ? input.circleMode
    : defaultSettings.circleMode;

  const showNumbers =
    typeof input.showNumbers === 'boolean'
      ? input.showNumbers
      : defaultSettings.showNumbers;

  const showGrid =
    typeof input.showGrid === 'boolean'
      ? input.showGrid
      : defaultSettings.showGrid;

  const theme = THEMES.includes(input.theme)
    ? input.theme
    : defaultSettings.theme;

  const rawColor = input.color === 'teal' ? 'green' : input.color;
  const color =
    COLOR_PRESETS.includes(rawColor) || rawColor === 'custom'
      ? rawColor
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
    startDirection,
    circleMode,
    showNumbers,
    showGrid,
    theme,
    color,
    customColor,
    circleScale,
  };
}

export function areDefaultSettings(state) {
  const keys = Object.keys(defaultSettings);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (!Object.is(state[key], defaultSettings[key])) {
      return false;
    }
  }
  return true;
}

export function serializeSettings(state) {
  return `${JSON.stringify(state, null, 2)}\n`;
}

export function parseSettings(text) {
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Settings file must contain a JSON object.');
  }
  return normalizeSettings(parsed);
}
