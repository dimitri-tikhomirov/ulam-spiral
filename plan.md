# Plan

## Overview

Ulam spiral. A visual math project.

## Layout

- A grid where each square represents a number.
- Make the grid fit the window (perhaps if the spiral is not very small). Do not leave unnecessary margin around the grid.
- A floating settings panel at the top right.
- A small floating card at the top left with the title and a little information: total numbers, total number of primes, prime density, largest prime.

## General UI design

- A clean, minimalist design.
- Dense spacing for the larger layout, but reasonable spacing inside elements for usability.
- Small border radius.
- Mostly white-gray design, with a highlight color.
- The defaul highlight color is green-teal.
- Pick good colors for use in web design. They should not be overly saturated, they should work well for highlighting, etc. If there are multiple colors, choose good complementary colors.
- Minimal animations and transitions. The ones used should be subtle, fast, and snappy.
- Do not bundle fonts for now, but specify a good font stack with fonts for various platforms. Start with good commonly installed custom fonts, then good modern system fonts, then fallbacks.
- For long text, prefer larger line height.

## Appearance

- Large colored circles inside prime number squares. For now, make circles touch the cell borders.
- Grid borders should be subtle to not distract from the patterns.

## Features

- We need to efficiently calculate prime numbers.
- Pan and zoom. No zoom buttons. But very briefly mention in the information panel to the user that they can pan and zoom. Perhaps don't mention the exact methods, because they might vary by device. Add a few standard ways to zoom, including the `+` and `-` keys.
- Numbers show in a popup when the user hovers over their squares. Also in the popup: prime or composite, number of divisors, prime factorization.

## Later features

Features we will implement later which might be useful to set up for from the start:

- Variable circle size. It might even be larger than the square (with overlapping circles).
- A responsive design that works on phones too.
- More settings.
- Saving and loading settings from file.

## Settings

- **Size**: Add a draggable slider. Allow the side of 11-1001. Add a field next to the slider. Mention "side", so the user understands this. Changing the size resets and refits the view.
- **Rotation**: Since there are only two options, do not make this a dropdown.
- **Starting direction**: Right, top, left, down.
- **Show numbers**: A checkbox. Auto-hide the numbers when they get too small even if they are checked.
- **Theme**: Follows system by default, but can be switched to light or dark.
- **Color**: Highlight color. A few predefined options: green (default), red, blue, yellow, purple, black (monochrome). Include a minimalist system color picker option.
- **Reset view**.
- **Reset settings**.

## Technologies

- Minimal dependencies in general. But some dependencies might be fine if they make a lot of sense.
- A web app running in the browser.
- A well-structed, multi-file project. Split code by components for readability and maintainability.
- Standard JavaScript and not TypeScript.
- Use Vite for a dev server and to bundle for production.
- No localStorage for settings for now.
- No tests for now.
