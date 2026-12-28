import {
  CIRCLE_MODES,
  COLOR_PRESETS,
  DEFAULT_SIZE,
  DIVISOR_CIRCLE_ALPHA,
  DIVISOR_RADIUS_UNIT,
  MAX_CIRCLE_SIZE,
  MAX_OPACITY,
  MAX_SIZE,
  MIN_CIRCLE_SIZE,
  MIN_OPACITY,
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
  opacity: DIVISOR_CIRCLE_ALPHA,
  circleSize: DIVISOR_RADIUS_UNIT,
};

function toFiniteNumber(value) {
  if (
    value === null ||
    typeof value === 'boolean' ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return NaN;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : NaN;
}

export function normalizeSize(value) {
  const num = toFiniteNumber(value);
  if (!Number.isFinite(num)) return DEFAULT_SIZE;

  const clamped = Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(num)));
  const odd = 2 * Math.round((clamped - 1) / 2) + 1;
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, odd));
}

export function normalizeOpacity(value) {
  const num = toFiniteNumber(value);
  if (!Number.isFinite(num)) return DIVISOR_CIRCLE_ALPHA;

  const clamped = Math.min(MAX_OPACITY, Math.max(MIN_OPACITY, num));
  return Math.round(clamped * 100) / 100;
}

export function normalizeCircleSize(value) {
  const num = toFiniteNumber(value);
  if (!Number.isFinite(num)) return DIVISOR_RADIUS_UNIT;

  const clamped = Math.min(MAX_CIRCLE_SIZE, Math.max(MIN_CIRCLE_SIZE, num));
  return Math.round(clamped * 1000) / 1000;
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

  let color = defaultSettings.color;
  if (typeof input.color === 'string') {
    if (COLOR_PRESETS.includes(input.color)) {
      color = input.color;
    } else if (HEX_COLOR_RE.test(input.color)) {
      color = input.color.toLowerCase();
    }
  }

  const opacity =
    input.opacity === undefined
      ? defaultSettings.opacity
      : normalizeOpacity(input.opacity);

  const circleSize =
    input.circleSize === undefined
      ? defaultSettings.circleSize
      : normalizeCircleSize(input.circleSize);

  return {
    size,
    rotation,
    startDirection,
    circleMode,
    showNumbers,
    showGrid,
    theme,
    color,
    opacity,
    circleSize,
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
