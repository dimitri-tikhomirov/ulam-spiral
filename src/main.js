import { initInfoCard } from './components/info-card.js';
import { initSettingsPanel } from './components/settings-panel.js';
import { initTooltip } from './components/tooltip.js';
import { initPanZoom } from './input/pan-zoom.js';
import { createLayout } from './render/layout.js';
import { createRenderer } from './render/renderer.js';
import {
  readCanvasTheme,
  subscribeSystemTheme,
  syncAccentTokens,
  syncThemeToken,
} from './render/theme.js';
import { createView } from './render/view.js';
import { defaultSettings } from './state/settings.js';
import { createStore } from './state/store.js';

const store = createStore(defaultSettings);

const canvas = document.querySelector('.spiral');
const infoRoot = document.querySelector('.info');
const settingsRoot = document.querySelector('.settings');
const tooltipRoot = document.querySelector('.tooltip');

const initialState = store.get();
syncThemeToken(initialState.theme);
syncAccentTokens(initialState.color);
let canvasTheme = readCanvasTheme();

const view = createView(initialState.size);
const layout = createLayout();
layout.buildMask(
  initialState.size,
  initialState.rotation,
  initialState.startDirection,
  initialState.circleMode
);
layout.recolor(
  canvasTheme.accentRgb,
  initialState.opacity,
  initialState.circleSize
);

const renderer = createRenderer(
  canvas,
  view,
  layout,
  () => store.get(),
  () => canvasTheme
);

initInfoCard(infoRoot, store);

const tooltip = initTooltip(tooltipRoot, canvas, view, store, (cell) => {
  renderer.setHoveredCell(cell);
});

initSettingsPanel(settingsRoot, store, view, () => {
  renderer.requestRender();
  tooltip.refresh();
});

initPanZoom(
  canvas,
  view,
  () => {
    renderer.requestRender();
    tooltip.refresh();
  },
  (dragging) => {
    tooltip.setDragging(dragging);
  },
  (x, y) => {
    tooltip.handleTap(x, y);
  }
);

function refreshTheme(state) {
  syncThemeToken(state.theme);
  syncAccentTokens(state.color);
  canvasTheme = readCanvasTheme();
  layout.recolor(canvasTheme.accentRgb, state.opacity, state.circleSize);
  renderer.requestRender();
}

subscribeSystemTheme(() => {
  const state = store.get();
  if (state.theme !== 'system') return;
  refreshTheme(state);
});

store.subscribe((state, prevState) => {
  const sizeChanged = state.size !== prevState.size;
  const rotationChanged = state.rotation !== prevState.rotation;
  const startDirectionChanged =
    state.startDirection !== prevState.startDirection;
  const circleModeChanged = state.circleMode !== prevState.circleMode;
  const themeChanged = state.theme !== prevState.theme;
  const colorChanged = state.color !== prevState.color;
  const divisorStyleChanged =
    state.opacity !== prevState.opacity ||
    state.circleSize !== prevState.circleSize;

  if (themeChanged || colorChanged) {
    syncThemeToken(state.theme);
    syncAccentTokens(state.color);
    canvasTheme = readCanvasTheme();
  }

  if (
    sizeChanged ||
    rotationChanged ||
    startDirectionChanged ||
    circleModeChanged
  ) {
    layout.buildMask(
      state.size,
      state.rotation,
      state.startDirection,
      state.circleMode
    );
    layout.recolor(canvasTheme.accentRgb, state.opacity, state.circleSize);
  } else if (
    themeChanged ||
    colorChanged ||
    (divisorStyleChanged && state.circleMode === 'divisors')
  ) {
    layout.recolor(canvasTheme.accentRgb, state.opacity, state.circleSize);
  }

  if (sizeChanged) {
    view.setSize(state.size);
  }

  tooltip.refresh();
  renderer.requestRender();
});

renderer.requestRender();
