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
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance({ r, g, b }) {
  return (
    0.2126 * linearChannel(r) +
    0.7152 * linearChannel(g) +
    0.0722 * linearChannel(b)
  );
}

export function contrastRatio(lumA, lumB) {
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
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

export function syncAccentTokens(color) {
  const rootStyle = document.documentElement.style;
  const accentValue = color.startsWith('#')
    ? color
    : `var(--color-highlight-${color})`;
  rootStyle.setProperty('--color-accent', accentValue);

  const computed = getComputedStyle(document.documentElement);
  const resolvedAccent = computed.getPropertyValue('--color-accent').trim();
  const luminance = relativeLuminance(parseCssColor(resolvedAccent));
  const darkLum = relativeLuminance(
    parseCssColor(computed.getPropertyValue('--color-on-accent-dark').trim())
  );
  const lightLum = relativeLuminance(
    parseCssColor(computed.getPropertyValue('--color-on-accent-light').trim())
  );

  const onAccentToken =
    contrastRatio(luminance, darkLum) > contrastRatio(luminance, lightLum)
      ? 'var(--color-on-accent-dark)'
      : 'var(--color-on-accent-light)';
  rootStyle.setProperty('--color-on-accent', onAccentToken);
}

export function readCanvasTheme() {
  const computed = getComputedStyle(document.documentElement);
  const get = (name) => computed.getPropertyValue(name).trim();

  const surfaceRgb = parseCssColor(get('--color-surface'));
  const textRgb = parseCssColor(get('--color-text'));
  const accentRgb = parseCssColor(get('--color-accent'));
  const onAccentRgb = parseCssColor(get('--color-on-accent'));

  return {
    bg: parseCssColor(get('--color-bg')).css,
    surface: surfaceRgb.css,
    surfaceRgb,
    gridLine: parseCssColor(get('--color-grid-line')).css,
    text: textRgb.css,
    textLuminance: relativeLuminance(textRgb),
    textMuted: parseCssColor(get('--color-text-muted')).css,
    accent: accentRgb.css,
    accentRgb,
    onAccent: onAccentRgb.css,
    onAccentLuminance: relativeLuminance(onAccentRgb),
    fontSans: get('--font-sans'),
  };
}
