# Plan

## Overview

Ulam spiral. A visual math project.

## Layout

- A grid where each square represents a number.
- Make the grid fit the window (perhaps if the spiral is not very small). Do not leave unnecessary margin around the grid.
- A floating settings panel at the top right.
- A small floating card at the top left with the title and a little information: total numbers, total number of primes, prime density, largest prime.

## Appearance

- Mostly white-gray design, with a highlight color.
- The defaul highlight color is green-teal.
- Large colored circles inside prime number squares. At first, make circles touch the cell borders.
- Grid borders should be subtle to not distract from the patterns.

## Features

- We need to efficiently calculate prime numbers.
- Pan and zoom. No zoom buttons. But very briefly mention in the information panel to the user that they can pan and zoom. Perhaps don't mention the exact methods, because they might vary by device. Add a few standard ways to zoom, including the `+` and `-` keys.
- Numbers show in a popup when the user hovers over their squares. Also in the popup: prime or composite, number of divisors, prime factorization.

## Later features

Features we will implement later which might be useful to set up for in advance:

- Variable circle size. It might even be larger than the square (with overlapping circles).
- More settings.

## Settings

- **Size**: Add a draggable slider. Allow the side of 11-1001. Add a field next to the slider. Mention "side", so the user understands this. Changing the size resets and refits the view.
- **Rotation**: Since there are only two options, do not make this a dropdown.
- **Starting direction**: Right, top, left, down.
- **Show numbers**: A checkbox. Auto-hide the numbers when they get too small even if they are checked.
- **Show grid**: A checkbox to hide the grid lines completely.
- **Theme**: Follows system by default, but can be switched to light or dark.
- **Color**: Highlight color. A few predefined options: green (default), red, blue, yellow, purple, black (monochrome). Include a minimalist system color picker option.
- **Save settings**: To file.
- **Load settings**: From file.
- **Reset view**.
- **Reset settings**.
