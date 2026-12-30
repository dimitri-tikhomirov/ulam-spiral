# Ulam spiral

An interactive [Ulam spiral](https://en.wikipedia.org/wiki/Ulam_spiral) viewer for exploring prime numbers and divisor patterns, built for smooth exploration and creating clean mathematical artwork and wallpapers.

**[Open the live app](https://YOUR-USERNAME.github.io/ulam-spiral/)** *(hosted via GitHub Pages from `dist/`)*

## What it does

In an Ulam spiral, positive integers are arranged in a square spiral starting with `1` at the center. Highlighting primes—or scaling circles by how many divisors each number has—reveals striking diagonal lines and geometric structure.

While you can tweak the spiral layout, colors, and themes directly in the UI, a few things are worth noting upfront:

- **Built for wallpapers and artwork:** The image export renders a clean `.png` file (`ulam-spiral.png`, up to `9999 × 9999` px) with the UI, grid lines, and numbers automatically hidden. Non-square dimensions are center-cropped symmetrically so you can export directly at desktop or phone wallpaper aspect ratios.
- **Works on phones and tablets:** The interface adapts to small screens, supports smooth one-finger panning and two-finger pinch-to-zoom, and lets you tap any cell to pin its number, divisor count, and prime factorization (tap it again or tap outside to dismiss).
- **Installable and works offline:** Packaged as a Progressive Web App (PWA) with bundled fonts and icons. You can install it to your home screen or desktop from the browser and use it completely offline once loaded.
- **Shareable settings:** Exporting settings saves a `.json` file (`ulam-spiral-settings.json`) that you can import later to restore or share an exact configuration. Everything stays in memory with no `localStorage` or tracking.

## Controls

Besides dragging and scrolling with a mouse or using touch gestures, the canvas supports keyboard shortcuts:

- **Pan:** Arrow keys (`←` `→` `↑` `↓`) when focus is not inside a form control
- **Zoom in / out:** `+` (or `=`) and `-`
- **Reset view:** `0`
- **Inspect a number:** Hover with a mouse or tap on touchscreens (when zoomed in enough to see individual cells)

## Tech stack and structure

The app has **zero runtime dependencies**—it is written in vanilla JavaScript (ES modules), HTML5 Canvas, and CSS. [Vite](https://vite.dev/) and `vite-plugin-pwa` are used only at build time to bundle assets and generate the offline service worker.

- `index.html` — static markup for the canvas, info card, settings panel, and tooltip
- `src/math/` — spiral coordinate math and precomputed prime/divisor tables
- `src/render/` — dual-mode Canvas renderer (supersampled overview when zoomed out, crisp vector/raster rendering when zoomed in, plus offscreen PNG export)
- `src/components/` — UI controls, responsive settings panel, and number-inspection tooltip
- `src/input/` — mouse, multi-touch pinch, and keyboard navigation
- `src/state/` — reactive state store and `.json` settings validation
- `src/styles/` — CSS design tokens, light/dark themes, and responsive layout
- `public/` — bundled `Source Sans 3` font and app/PWA icons
- `dist/` — prebuilt production bundle ready for static hosting (such as GitHub Pages)

## Running locally

```bash
npm install
npm run dev      # start the development server
npm run build    # rebuild dist/ for production
npm run preview  # preview the production build (includes service worker on localhost)
```
