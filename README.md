# Ulam spiral

An interactive visualization of the Ulam spiral, built for exploring and creating mathematical artwork and wallpapers.

[See the visualization live](https://dimitri-tikhomirov.github.io/ulam-spiral/) (hosted on GitHub Pages).

At the center of the spiral is the number 1. The following numbers (2, 3, etc.) are written around it in a square spiral. The more divisors each number has, the larger its highlight. You can switch to highlighting only prime numbers by choosing the `Primes` mode.

## Features

There are many options in the UI for adjusting the spiral's layout and appearance. Beyond these, the major features of the app include:

- **Full support on phones**: Responsive design that adapts to small screens, supports one-finger panning and two-finger pinch-to-zoom, and lets you tap any cell to show detailed information about its number.
- **Installable and works offline**: You can install the app from your browser and then use it completely offline.
- **Creating wallpapers and artwork**: The image export option renders a lossless `.png` file at resolutions up to 9999x9999. It automatically hides the UI, grid lines, and numbers. You can enter non-square dimensions to save desktop or phone wallpapers. The spiral is automatically cropped evenly.
- **Shareable settings**: Exporting settings saves a `.json` file that can be imported later to restore the exact configuration.

## Keyboard controls

In addition to mouse and touch input, the app supports keyboard shortcuts:

- Arrow keys: Pan.
- `+`/`-`: Zoom in/out.
- `0`: Reset zoom.

## Dependencies and structure

The app is written in vanilla JavaScript and has no runtime dependencies. Vite and `vite-plugin-pwa` are used only at build time to bundle the code and generate the service worker that enables offline use.

Directories:

- `dist/` contains the bundled code deployed to GitHub Pages.
- `public/` contains the font and icons.
- `src/` contains the CSS and JavaScript code structured into files by components.
