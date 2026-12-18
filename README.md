# SortingVisualizer.com

An interactive sorting visualizer built to make algorithms easier to understand through motion, color, and user control.

SortingVisualizer.com lets users explore how sorting algorithms behave in real time by adjusting array size, speed, and playback controls while watching the algorithm work step by step. The goal of this project is not just to show a final sorted result, but to help users understand *how* the algorithm gets there.

## Live Site

[SortingVisualizer.com](https://sortingvisualizer.com)

## Overview

This project was built as a hands-on way to strengthen my understanding of algorithms, front-end development, and interactive system design. Instead of learning sorting only from textbook examples or static diagrams, I wanted to create a tool that makes the process visual, dynamic, and easier to follow.

The visualizer focuses on clarity and user experience. Users can choose an algorithm, generate arrays, control playback speed, pause execution, step through the process, and observe how values move through comparisons and swaps.

## Features

- Interactive sorting visualization with real-time highlighting for active comparisons and sorted elements
- Theme-aware bar color legend (`Unsorted`, `Comparing`, `Sorted`) and live comparison and swap/write counters
- Six algorithms to choose from: Bubble Sort, Insertion Sort, Selection Sort, Merge Sort, Quick Sort, and Heap Sort
- Built-in theme switcher with 7 selectable light and dark themes (Arcade Pop default, Midnight Synth, Blueprint Studio, Matcha Paper, CRT Phosphor, Swiss Bauhaus, and Sunset Vapor), saved in `localStorage`
- Adjustable array size (5–150 elements) and animation speed (0–200 ms)
- Play, pause, randomize, and step-through execution controls
- Optional sound effects (lazy-loaded only when sound is enabled)
- Mobile-friendly layout that places the visualization above compact controls on smaller screens
- **"Can you sort faster?" Challenge mode** (`/challenge`): race any algorithm on the same array by dragging, tapping, or using the keyboard, with selectable bar counts, difficulty levels, shareable URL settings, and `localStorage` best times
- **Interactive About page** (`/about`): live mini-demos for each algorithm, a head-to-head operation race across input shapes (random, nearly sorted, reversed, few unique values), plus complexity summaries and a Big-O cheatsheet on the main visualizer
- Keyboard-accessible theme picker, visible focus outlines, and `prefers-reduced-motion` support

## Tech Stack

- **React** with **React Router**
- **TypeScript**
- **CSS** (with CSS custom properties for theming)
- **Vite** for development and builds
- **Vitest** for testing
- **Netlify** for hosting

## Why I Built It

I built this project to deepen my understanding of computer science fundamentals while also improving my front-end engineering skills.

This project helped me practice:

- translating algorithm logic into visual behavior
- managing UI state during live execution
- building reusable components
- improving debugging and performance
- designing an experience that is both educational and interactive

It also gave me a stronger appreciation for how important visualization can be when learning technical concepts.

## How It Works

At a high level, the app:

1. Generates an array of values
2. Renders each value as a visual bar
3. Runs the selected sorting algorithm
4. Animates comparisons, swaps, and sorted states
5. Updates the UI in real time based on user controls

The visualization is designed to make algorithm behavior easier to follow by clearly separating inactive elements from active comparisons and completed positions.

Each algorithm lives in `src/algorithms.ts` as a generator that yields steps (`compare`, `swap`, `overwrite`, `markSorted`). The UI never reads the algorithm's internal array. It only replays those steps on the bars, so the steps by themselves have to produce a correctly sorted result.

Themes are defined with CSS custom properties in `src/index.css` keyed by `[data-theme]` on `<html>`, backed by metadata and `localStorage` helpers in `src/themes.ts` and an inline script in `index.html` that restores the saved theme before first paint.

## Local Development

```bash
git clone https://github.com/ArtyomSimitian/sorting-visualizer.git
cd sorting-visualizer
npm install
npm run dev
```

Then open http://localhost:5173.

To build for production:

```bash
npm run build
npm run preview
```

## Testing

The test suite uses [Vitest](https://vitest.dev):

- **Algorithm tests (`src/algorithms.test.ts`):** Replay each algorithm's yielded steps the same way the visualizer does and check that the result is sorted, every bar ends up marked as sorted, and the input array is untouched. They cover edge cases (empty, single value, already sorted, reversed, duplicates), compare-step coalescing, and random arrays across the sizes the UI allows.
- **Theme tests (`src/themes.test.ts`):** Verify theme ID validation, `localStorage` persistence and fallback behavior, and applying `data-theme` and `<meta name="theme-color">`.
- **Challenge tests (`src/challenge.test.ts`):** Verify challenge array generation, drag/swap move helpers, algorithm race step replay, URL setting validation, and time/key formatting.
- **About page tests (`src/about.test.ts`):** Verify seeded input-shape generation, operation counting, head-to-head race rankings across input shapes, and count/duration formatting.

```bash
npm test           # run the test suite
npm run lint       # ESLint
npm run typecheck  # TypeScript
```

GitHub Actions runs lint, type checking, tests, and a production build on every push to `master` and on pull requests.
