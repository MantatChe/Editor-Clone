<!-- SPDX-License-Identifier: MIT -->

# Phase 22 / Slice 02 — Visual Regression Baselines

P22-S02 formalizes visual coverage as a first-class browser regression surface. The existing screenshot gate remains the source of pixel comparisons, while a companion regression inventory keeps every required visual family visible to CI review.

## Acceptance Contract

- The Playwright visual gate uses `toHaveScreenshot()` with stabilized caret/animation settings.
- The inventory covers toolbar, inline styles, lists, tables, images, media, comments, track changes, floating toolbar, math, details, and RTL-oriented content.
- Required baselines are checked in for the canonical Linux project and local Darwin runs may carry separate snapshots.
- Visual failures attach Playwright artifacts and must not be downgraded to DOM-only assertions when a pixel baseline exists.

## Baseline Policy

- Generate canonical Linux baselines with `tools/scripts/generate-linux-visual-baselines.sh`.
- Commit `*-chromium-linux.png` artifacts for new screenshot scenarios.
- Local `*-chromium-darwin.png` artifacts are useful during development but cannot replace Linux truth.
