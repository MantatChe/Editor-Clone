<!-- SPDX-License-Identifier: MIT -->

# I-006 — Miscellaneous small follow-ups

**Severity:** 🔧 small (each independent)
**Status:** open
**Discovered by:** Various per-package audits (see per-item).

## Items

Each line item below is independent and small enough to ship in one PR. None block other work.

### 6.1 `Locale.t` lacks pluralization and named placeholders

Discovered: `docs/audit/per-package/utils.md`.

Current: `%0`, `%1` positional placeholders only.
Missing: `{count}` named placeholders, `%0=zero|one|other` plural forms.
Impact: localization will eventually need both for any catalog with counts.

### 6.2 `priorities` does not expose numeric weights

Discovered: `docs/audit/per-package/utils.md`.

Third-party emitters cannot insert listeners between, e.g., `priorities.high` and `priorities.highest`. Either expose `priorityWeight` as part of the public API or add a numeric `priorities.between(a, b)` helper.

### 6.3 `Emitter.fire` allocates `EventInfo` per call

Discovered: `docs/audit/per-package/utils.md`.

Micro-optimization. On hot paths (model `change:data`), a small pool would reduce allocation pressure. Only worth doing if profiling shows it.

### 6.4 `core.Context` does not fire `destroy` event

Discovered: `docs/audit/per-package/core.md`.

`Context` fires `ready` once at the end of `create()` but no symmetric `destroy` event. Plugins observing context-shared services (e.g. cloud token broker) can't react to teardown.

### 6.5 `Editor.getData` / `setData` / `execute` are not guarded against `destroyed` state

Discovered: `docs/audit/per-package/core.md`.

`Editor._state` tracks `'constructed' | 'initializing' | 'ready' | 'destroyed'`. Public methods don't gate on it; calling `editor.getData()` after `destroy()` throws an unhelpful error from a nullified controller. Add explicit guards that throw `EditorCloneError('core:editor-destroyed')`.

### 6.6 `Template.if` binding has no tests

Discovered: `docs/audit/per-package/ui.md`.

`Template` DSL supports `bind.to` (covered) and `bind.if` (not covered). Add at least one test exercising `bind.if` with a transform.

### 6.7 Cross-package undo-grouping test for typing

Discovered: `docs/audit/per-package/typing.md`.

Consecutive `insertText` calls should batch into one undo step. The invariant lives in `undo` package's batch mechanism, but is not asserted with `typing` + `paragraph` + `undo` composed together. Add an integration test in `apps/e2e` or in a dedicated `tests/integration/` location.

### 6.8 `Intl.Segmenter` fallback in `typing/deleteutils.ts` is implicit

Discovered: `docs/audit/per-package/typing.md`.

When `Intl.Segmenter` is unavailable, deletion falls back to codepoint-by-codepoint. Surrogate-pair correctness is not explicitly tested. Add a JSDOM-mocked test that swaps `Intl.Segmenter` to `undefined` and asserts surrogate pairs still delete atomically.

### 6.9 `typing` package has runtime dep on `engine.debug`

Discovered: `docs/audit/per-package/typing.md`.

`Typing._handleBeforeInput` calls `debug.isInputProbesEnabled()` and `debug.inputProbe(…)`. Diagnostic instrumentation is intermixed with dispatch code, so consumers who want to drop diagnostics can't tree-shake `engine.debug` out.

Consider a debug-injection seam: `Typing.constructor(editor, opts?: { probe?: (name, data) => void })`.

## Suggested resolution

Pull what's free; defer the rest. None of these are blocking.

## Linked spec

_(none — micro-tasks)_
