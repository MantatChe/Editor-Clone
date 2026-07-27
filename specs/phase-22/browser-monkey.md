<!-- SPDX-License-Identifier: MIT -->

# Phase 22 / Slice 03 — Browser Monkey / Property Fuzz Runner

P22-S03 adds deterministic random-action coverage for editor interactions that are too combinatorial for hand-written smoke tests.

## Acceptance Contract

- `apps/e2e/tests/p-monkey.spec.ts` and `apps/e2e/tests/virtual-user-*.spec.ts` perform browser-level action sequences combining typing, selection movement, paste, toolbar commands, undo/redo, tables, widgets, IME, semantic trace replay, and coverage quotas.
- `apps/e2e/tests/selection-regression.spec.ts` pins one keyboard-path regression per known selection/typing bug.
- Run locally: `pnpm test:virtual-user` (Playwright, workers=1). CI Gate 7c runs `pnpm test:p22-monkey` (headless vitest monkey + browser virtual-user gate).
- `tests/fuzz/editor-monkey.test.ts` uses `fast-check` against the headless/model/data surface.
- Invariants assert no console errors, parseable serialized HTML, stable JSON export, and a valid selection/root after every generated sequence.
- Seeds are deterministic by default and configurable for local stress runs.

## Non-goals

- Monkey tests do not replace slice-specific assertions.
- Flakes caused by infrastructure must be isolated with focused repros, not hidden by reducing action coverage.
