import { initInfoCard } from './components/info-card.js';
import { initSettingsPanel } from './components/settings-panel.js';
import { initTooltip } from './components/tooltip.js';
import { initViewControls } from './components/view-controls.js';
import { initPanZoom } from './input/pan-zoom.js';
import { createLayout } from './render/layout.js';
import { createRenderer } from './render/renderer.js';
import { readCanvasTheme, syncAccentTokens } from './render/theme.js';
import { createView } from './render/view.js';
import { defaultSettings } from './state/settings.js';
import { createStore } from './state/store.js';

const store = createStore(defaultSettings);

const canvas = document.querySelector('.spiral');
const infoRoot = document.querySelector('.info');
const settingsRoot = document.querySelector('.settings');
const viewControlsRoot = document.querySelector('.view-controls');
const tooltipRoot = document.querySelector('.tooltip');

const initialState = store.get();
syncAccentTokens(initialState.color, initialState.customColor);
let canvasTheme = readCanvasTheme();

const view = createView(initialState.size);
const layout = createLayout();
layout.buildMask(initialState.size, initialState.rotation);
layout.recolor(canvasTheme.accentRgb, initialState.circleScale);

const renderer = createRenderer(
  canvas,
  view,
  layout,
  () => store.get(),
  () => canvasTheme
);

initInfoCard(infoRoot, store);
initSettingsPanel(settingsRoot, store);

const tooltip = initTooltip(tooltipRoot, canvas, view, store, (cell) => {
  renderer.setHoveredCell(cell);
});

initViewControls(viewControlsRoot, view, () => {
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
  }
);

store.subscribe((state, prevState) => {
  const sizeChanged = state.size !== prevState.size;
  const rotationChanged = state.rotation !== prevState.rotation;
  const colorChanged =
    state.color !== prevState.color ||
    state.customColor !== prevState.customColor;

  if (colorChanged) {
    syncAccentTokens(state.color, state.customColor);
    canvasTheme = readCanvasTheme();
  }

  if (sizeChanged || rotationChanged) {
    layout.buildMask(state.size, state.rotation);
    layout.recolor(canvasTheme.accentRgb, state.circleScale);
  } else if (colorChanged || state.circleScale !== prevState.circleScale) {
    layout.recolor(canvasTheme.accentRgb, state.circleScale);
  }

  if (sizeChanged) {
    view.setSize(state.size);
  }

  tooltip.refresh();
  renderer.requestRender();
});

renderer.requestRender();
