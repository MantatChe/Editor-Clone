# P3-S04 §4A Self-Review — List marker styles

Date: 2026-06-11  
Scope: `@editor-clone/list-properties`, `@editor-clone/list`, browser list-style smoke coverage.  
Status: **late/backfilled §4A** for the already-implemented P3-S04 tree. This file is written after `docs/prompts/reviews/P3-S04-r2.md`; it records the writer-side self-review that was missing from the review folder, and it checks the post-r2-fixed implementation rather than replacing the adversarial review.

## Slice summary

P3-S04 adds a per-list `listStyle` attribute and a `listStyle` toolbar dropdown for marker styles:

- bulleted marker styles: `disc`, `circle`, `square`
- numbered marker styles: `decimal`, `lower-roman`, `upper-roman`, `lower-latin`, `upper-latin`
- `default` removes the model attribute
- data/editing downcast writes `style="list-style-type:<value>"` on `ul` / `ol`
- upcast preserves supported `list-style-type` declarations and common `type` hints

## Acceptance mapping

| Requirement                                          | Status | Evidence                                                                                                                                                                             |
| ---------------------------------------------------- | -----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `listStyle` allowed on `list` elements only          |   PASS | `packages/list-properties/src/liststyleediting.ts` extends `LIST_MODEL` schema; package test covers schema extension.                                                                |
| `default` clears marker style                        |   PASS | `packages/list-properties/tests/liststyleediting.test.ts` command test applies `square`, then clears through `DEFAULT_LIST_STYLE_VALUE`.                                             |
| supported marker styles normalized from config/input |   PASS | `packages/list-properties/src/liststyleconfig.ts` normalizes values through fixed bulleted/numbered style sets and drops invalid options.                                            |
| data/editing downcast emits `list-style-type`        |   PASS | `packages/list-properties/src/liststyleconversion.ts`; round-trip unit test asserts serialized `<ul style="list-style-type:square">` and `<ol style="list-style-type:lower-roman">`. |
| upcast preserves CSS and `type` marker hints         |   PASS | unit tests cover CSS `list-style-type`, `<ol type="I">`, and `<ul type="circle">`.                                                                                                   |
| toolbar item is disabled outside applicable lists    |   PASS | command `_checkEnabled()` depends on selected non-todo list containers; todo-list unit/browser coverage keeps checkbox-backed lists disabled.                                        |
| browser surface applies/removes list marker styles   |   PASS | `apps/e2e/tests/p0-smoke.spec.ts` includes `List style dropdown applies marker styles to selected lists`.                                                                            |

## §4A Self-Review Pass

### Bloat check

- PASS for the shipped P3-S04 package size: the feature is split into config, conversion, command, editing, UI, and dropdown view modules; each module has one narrow responsibility.
- WATCH item: r2 F2 correctly identified duplicated list upcast normalization in `liststyleediting.ts`. It is not expanded further in this pass. The duplication is contained inside the styled-list upcast path and should be extracted/decorated in a follow-up list conversion refactor, not silently copied into future list-property slices.

### Restructure check

- PASS for semantic boundary after r2 F1: `ListStyleCommand` now derives the actual selected list type and applies a marker style only if it is compatible with that list container.
- PASS for todo-list separation: checkbox-backed lists are excluded from `getSelectedLists()` and todo-list upcast is left to the checkbox-list feature when `class="todo-list"` is present.
- DEFER: the list-style upcast helper still reconstructs list items instead of decorating the base list conversion result. That is an internal structure debt, already tracked by P3-S04-r2 F2, but not a blocker for the marker-style behavior now covered.

### Speed check

- PASS: command execution iterates selected list blocks/containers only and performs constant-time style-set membership checks.
- PASS: dropdown option construction happens at component creation/config read time, not on keystroke.
- PASS: downcast only runs when the `listStyle` attribute changes; typing and selection hot paths are not touched.

### Allocation check

- PASS: selected-list collection uses one `Set` and one array per explicit command/refresh, which is acceptable for toolbar action-time work.
- PASS: conversion helpers split/merge the element `style` string only while upcasting/downcasting affected list elements.
- WATCH: duplicated upcast normalization allocates wrapper arrays for styled list input. This is data-load/paste-time work, not typing hot path, but it reinforces the r2 F2 extraction recommendation.

### Correctness / safety check

- PASS: incompatible style/list pairs are ignored (`ul + decimal`, `ol + square`) and now have direct regression coverage.
- PASS: mixed and stale state cannot make the dropdown report an incompatible current value because `_getValue()` filters through the same compatibility check.
- PASS: default clearing still works for both numbered and bulleted lists because clearing bypasses compatibility filtering.
- PASS: invalid config/input values are normalized to `null` and never written as model attributes.
- PASS: no the reference editor vendor imports, no Reference Editor docs/source references, and new package source carries MIT SPDX headers.

## Challenge against §4B / r2

| r2 finding                                                                                         | Self-review position                                                                     |                                                                                                                                 Current status |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------: |
| F1 — numbered marker styles could be applied to bulleted lists and bullet styles to numbered lists | Agree; this was a real correctness blocker.                                              | FIXED in `ListStyleCommand` with style/list compatibility checks; covered by `ignores marker styles that do not match the selected list type`. |
| F2 — styled-list upcast duplicates base list normalization logic                                   | Agree as structural debt, but not a P3-S04 behavior blocker after the compatibility fix. |                                            DEFERRED as a follow-up refactor; do not duplicate the helper again in future list-property slices. |

## Re-run after §4A self-review

| Gate                                                 |                 Status | Tail / note                                                                                                                                                                                    |
| ---------------------------------------------------- | ---------------------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @editor-clone/list-properties typecheck` |                   PASS | `tsc --noEmit` completed with exit 0.                                                                                                                                                          |
| `pnpm --filter @editor-clone/list-properties test`      |                   PASS | `Test Files 1 passed (1); Tests 8 passed (8)`.                                                                                                                                                 |
| `pnpm --filter @editor-clone/list test`                 |                   PASS | `Test Files 1 passed (1); Tests 10 passed (10)`; guards base list conversion/list command behavior adjacent to P3-S04.                                                                         |
| `pnpm test:browser`                                  |                   PASS | Chromium smoke gate: `42 passed`; includes the P3-S04 list-style dropdown browser test and todo-list disabled-state coverage.                                                                  |
| `pnpm ci:licenses`                                   |                   PASS | License gate: no violations, banned imports, or suspicious markers.                                                                                                                            |
| `pnpm ci:api-extractor`                              |                   PASS | API Extractor gate passed; `@editor-clone/list-properties` API report was already up to date. The run also exposed stale P2 API report snapshots, which are committed separately as gate hygiene. |
| `pnpm test:fixtures`                                 |                    N/A | P3-S04 has no standalone fixture runner; list-style round-trips are covered in package tests and browser smoke.                                                                                |
| `pnpm test:schema-regression`                        |                    N/A | P3-S04 schema change is local to `LIST_MODEL` attribute allowance and is covered by the package schema test.                                                                                   |
| `pnpm test:regression`                               |                    N/A | Browser smoke is the relevant cross-package regression gate for this UI-facing list-style slice.                                                                                               |
| `pnpm test:ime`                                      |                    N/A | P3-S04 does not touch input/composition/typing.                                                                                                                                                |
| `pnpm ci:similarity-check`                           |                    N/A | No Reference Editor/source corpus mounted locally in this turn; clean-room check is limited to source/import/comment/license scans plus direct code review.                                            |
| Net LOC delta for this backfill commit               | +89 docs LOC / +1 file | Docs-only backfill; no runtime code/test changes in this commit.                                                                                                                               |
| Perf delta                                           |                   none | No runtime code changed by this backfill.                                                                                                                                                      |

## Follow-up recommendation

Before adding P3-S05/P3-S06 list-property variants, extract or decorate the shared list upcast normalization path so styled lists, start/reversed lists, and future legal/multilevel lists cannot drift from the base `@editor-clone/list` upcast semantics.
