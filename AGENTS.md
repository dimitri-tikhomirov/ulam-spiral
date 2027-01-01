# AGENTS.md

Interactive Ulam spiral viewer: vanilla ES modules, Canvas 2D, Vite. No framework, TypeScript, tests, linter, or `localStorage`.

## Commands and deployment

- `npm run dev` (port 5173) and `npm run preview` (port 4173). Stick to these two ports: the user's firewall allows only them.
- **Run `npm run build` before every commit and commit `dist/`.** CI (`.github/workflows/static.yml`) never builds; a push to `main` deploys the committed `dist/` to GitHub Pages as is.
- `src/math/` and `src/state/` have no DOM dependencies, so check them in Node: `node --input-type=module -e "import { getStats } from './src/math/primes.js'; console.log(getStats(317))"`. Everything in `src/render/` needs a browser.
- The service worker (`autoUpdate`) runs only in builds over HTTPS or `localhost`. After a deploy, the first load may still show the old version.

## Wiring

- All panel, control, and tooltip markup is static in `index.html`. `src/main.js` creates the store and passes it to the `init*` functions in `src/components/`. Build dynamic DOM with `textContent`/`createElement`, never `innerHTML`.
- The store holds only serializable settings. Pan/zoom lives in `src/render/view.js` and export dimensions in `export-control.js`. Only a `size` change refits the view.
- Adding a setting touches: `src/config.js` limits, `defaultSettings` and `normalizeSettings()` in `src/state/settings.js`, markup in `index.html` (slider attributes duplicate the config limits), a component, and, if it affects drawing, `makeFrameKey()` in `draw-detail.js`. Missing the last one leaves stale frames on screen.
- Sizes are always odd (`normalizeSize()`); the rendering math relies on it.
- Slider handlers update their UI immediately but coalesce `store.set()` in `requestAnimationFrame`.
- `numberAt(x, y, …)` uses math coordinates with `y` **up**; screen rows go down, so pass `y = -row`.
- `src/math/primes.js` precomputes `Uint16Array` tables up to `MAX_SIZE ** 2`. Check for overflow before raising `MAX_SIZE`.

## Rendering (`src/render/`)

Rendering is on demand through `requestRender()`; there is no continuous loop. Performance, especially the first zoom on a phone, and crisp output both matter to the user: no blurry previews.

- Modes switch on cell size in **device** pixels (`scale * dpr`), with thresholds in `src/config.js`:
  - Below 4: `draw-overview.js` scales down a supersampled bitmap from `layout.js`.
  - 4 and up: `draw-detail.js` draws at native resolution. In `divisors` mode it uses the CPU raster (`detail-raster.js`) for small cells and canvas paths above that. The cutoff depends on circle size (`shouldUseDetailRaster()`) and was measured, so re-measure before changing it.
- The CPU raster does not track which numbers circles cover (`coverCounts`, used for text contrast), so it must stay disabled while numbers are visible.
- `layout.js` bitmap holds opacity only; `draw-overview.js` tints it by compositing. Keep color out of it, so color and theme changes stay cheap.
- Size changes redraw only a border band of that bitmap. `rasterizeRegion()` must clip circles to both the region and the spiral bounds to match a full redraw exactly. Set `drawnSize = 0` to force a full redraw.
- `circle-stamp.js` stamps embed the buffer stride; discard them when the buffer width changes.
- Panning shifts a copy of the main canvas and redraws only the exposed strips, so nothing transient may be drawn on it. The hover ring uses the separate `.spiral-overlay` canvas.
- `warm-up.js` draws hidden tiles in idle time so the first zoom does not stutter.
- PNG export reuses these paths with `dpr = 1` and grid/numbers off, tiling the CPU raster to limit its buffer size. Check export when changing them.

### Measuring performance

- Run browser measurements strictly one at a time; parallel `evaluate` calls on one tab corrupt each other. Keep each call short, since long ones can time out.
- Compare JS time as well as frame intervals (the display may run at 60 or 120 Hz), and test a fresh page load separately from repeated zooms.
- Emulate a phone with a 412×915 iframe and `devicePixelRatio` overridden to 2.625 before the app loads. The default view then starts at about 3.4 px cells, just below the detail threshold.
- After a drawing change, compare pixels against the previous version, which can be imported as a temporary module from the dev server.

## Theme, font, and icons

- `src/styles/tokens.css` is the source of truth for canvas colors too: `theme.js` reads computed tokens, so call `readCanvasTheme()` again after changing them.
- Dark tokens live only under `:root[data-theme='dark']`; JS resolves `system` to `dark` or `light`.
- Reference the font as `/source-sans-3.woff2` in both the `index.html` preload and `src/styles/base.css`. Otherwise Vite's `base: './'` rewrites them differently and the font downloads twice.
- In `vite.config.js`, keep `includeManifestIcons: false` and `webmanifest` out of `globPatterns`, or precache entries are duplicated.
- In `index.html`, keep the PNG favicon before the SVG one so browsers prefer the SVG.
- If `public/favicon.svg` changes, regenerate all five PNGs. `favicon-48x48`, `icon-192`, and `icon-512` are transparent rounded tiles; `apple-touch-icon` (dots scaled 0.80) and `icon-maskable-512` (0.64) are opaque full-bleed `#21242c`.

## UI gotchas

- Mobile settings panel: `settings.css` styles `.settings:not([data-ready])` as collapsed to avoid a layout shift. In `settings-panel.js`, set `data-ready` only after the initial `setCollapsed()`.
- `.field-hint` sets `display: block`, which defeats `[hidden]`; keep the `.settings-error[hidden]` rule.
- `.segmented-option:has(:checked)` uses `--color-text`, not the accent, to keep contrast with custom colors.
- `.swatch-custom` uses `::after` for its dot, so its touch area is expanded on the `<input>` instead.
- Tooltip: pointer capture keeps `event.target === canvas` when a drag ends over a panel, hence the `elementFromPoint()` check. `showCell()` positions before unhiding to avoid a flash at the old position.
- `pan-zoom.js`: touch must move more than 6 px to become a drag, so taps reach the tooltip. Pinch state re-anchors when going from 3 fingers to 2. `+`/`-`/`0` work while a slider is focused; arrow keys do not pan then.
