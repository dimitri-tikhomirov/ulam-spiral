# AGENTS.md

Interactive Ulam spiral viewer built with vanilla ES modules, HTML5 Canvas, and Vite (`vite.config.js` uses `base: './'`). No frameworks, TypeScript, test runner, linter, `localStorage`, or bundled fonts.

## Commands

- `npm run dev` — start Vite dev server
- `npm run build` — production bundle to `dist/` (note: `dist/` is gitignored)
- `npm run preview` — preview production build
- Quick math sanity check (no test suite exists): run ESM via `node --input-type=module -e "import { getStats } from './src/math/primes.js'; ..."`

## Architecture & invariants

- **Static markup + store wiring**: All panel, control, and tooltip DOM lives statically in `index.html`. `src/main.js` creates the store (`src/state/store.js`) from `defaultSettings` (`src/state/settings.js`) and wires component `init*` functions from `src/components/`. Dynamic DOM updates (e.g., `<sup>` exponents in `src/utils/format.js`) must use `textContent` / `createElement`, never `innerHTML`.
- **Settings vs. transient state**: Only serializable settings (`size`, `rotation`, `startDirection`, `showNumbers`, `showGrid`, `theme`, `color`, `customColor`, `circleScale`) belong in the store and go through `normalizeSettings` (`src/state/settings.js`, which also migrates `'teal'` to `'green'`). Pan/zoom/default-fit state lives in `src/render/view.js`; hover and tap-pinned tooltip state lives in `src/render/renderer.js` and `src/components/tooltip.js`; `.settings` collapsed state (`data-collapsed`, defaulting to collapsed at `<= 640px`) lives in `src/components/settings-panel.js`. Only changing `size` resets/refits the view.
- **Coordinate convention**: `numberAt(x, y, rotation, startDirection)` in `src/math/spiral.js` uses math coordinates where `y` points **up** (`(0, 0)` is `1`). Screen grid coordinates `(col, row)` have `row` pointing **down**, so callers must pass `y = -row`.
- **Prime sieve limit**: `src/math/primes.js` precomputes a `Uint16Array` smallest-prime-factor sieve up to `MAX_SIZE ** 2` (`1,002,001`). Raising `MAX_SIZE` in `src/config.js` so that the largest prime factor of any composite exceeds `65535` requires widening the array type.
- **CSS tokens drive canvas colors**: `src/styles/tokens.css` is the single source of truth; `src/render/theme.js` resolves `'system'` theme onto `html[data-theme]` (`syncThemeToken`), reads resolved tokens via `getComputedStyle` and a `1x1` scratch canvas, and picks `--color-on-accent` in `syncAccentTokens()` using a `0.3` relative luminance cutoff. Note `.swatch-custom` in `src/styles/controls.css` uses `::after` for its inner dot, so touch hit-area expansion uses `::before` and `<input>` `inset`.
- **Dual-mode on-demand rendering**: `src/render/renderer.js` renders only when `requestRender()` is called (no continuous `requestAnimationFrame` loop) and switches at `DETAIL_MIN_CELL` (`4` device px) between `src/render/draw-overview.js` (1-px-per-cell offscreen bitmap from `src/render/layout.js` with `π/4 * circleScale²` alpha) and `src/render/draw-detail.js` (1-device-px snapped grid lines, single-path circles, auto-sized numbers, hover/tap outline).
- **Input guards & tap threshold**: In `src/input/pan-zoom.js`, `+`/`-`/`0` shortcuts stay active on sliders/swatches and are ignored only inside text-entry inputs, arrow keys are ignored inside any form control, and `Ctrl`/`Meta`/`Alt` chords pass through to the browser. Non-mouse pointers wait for movement `> 6px` (`TAP_MAX_MOVE`) or multi-touch before entering drag mode so clean single taps route to `tooltip.handleTap()`.
- **User notes**: `plan.md` contains the user's own design notes; preserve it and include any user edits when committing.
