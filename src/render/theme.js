const scratchCanvas = document.createElement('canvas');
scratchCanvas.width = 1;
scratchCanvas.height = 1;
const scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true });

function parseCssColor(cssColor) {
  scratchCtx.clearRect(0, 0, 1, 1);
  scratchCtx.fillStyle = cssColor;
  scratchCtx.fillRect(0, 0, 1, 1);
  const data = scratchCtx.getImageData(0, 0, 1, 1).data;
  return {
    r: data[0],
    g: data[1],
    b: data[2],
    css: `rgb(${data[0]} ${data[1]} ${data[2]})`,
  };
}

function linearChannel(channel) {
  const s = channel / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance({ r, g, b }) {
  return (
    0.2126 * linearChannel(r) +
    0.7152 * linearChannel(g) +
    0.0722 * linearChannel(b)
  );
}

const darkMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

export function syncThemeToken(theme) {
  const effectiveTheme =
    theme === 'system' ? (darkMediaQuery.matches ? 'dark' : 'light') : theme;
  document.documentElement.dataset.theme = effectiveTheme;
}

export function subscribeSystemTheme(listener) {
  darkMediaQuery.addEventListener('change', listener);
  return () => {
    darkMediaQuery.removeEventListener('change', listener);
  };
}

export function syncAccentTokens(color, customColor) {
  const rootStyle = document.documentElement.style;
  const accentValue =
    color === 'custom' ? customColor : `var(--color-highlight-${color})`;
  rootStyle.setProperty('--color-accent', accentValue);

  const computed = getComputedStyle(document.documentElement);
  const resolvedAccent = computed.getPropertyValue('--color-accent').trim();
  const rgb = parseCssColor(resolvedAccent);
  const luminance = relativeLuminance(rgb);

  const onAccentToken =
    luminance > 0.3
      ? 'var(--color-on-accent-dark)'
      : 'var(--color-on-accent-light)';
  rootStyle.setProperty('--color-on-accent', onAccentToken);
}

export function readCanvasTheme() {
  const computed = getComputedStyle(document.documentElement);
  const get = (name) => computed.getPropertyValue(name).trim();

  const accentRgb = parseCssColor(get('--color-accent'));

  return {
    bg: parseCssColor(get('--color-bg')).css,
    surface: parseCssColor(get('--color-surface')).css,
    gridLine: parseCssColor(get('--color-grid-line')).css,
    text: parseCssColor(get('--color-text')).css,
    textMuted: parseCssColor(get('--color-text-muted')).css,
    accent: accentRgb.css,
    accentRgb,
    onAccent: parseCssColor(get('--color-on-accent')).css,
    fontSans: get('--font-sans'),
  };
}
