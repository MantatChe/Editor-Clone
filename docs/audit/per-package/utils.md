<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/utils` — Per-file audit

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`.

## Headline

Density tier: **🟩** (932 src LOC, 67 tests, test:src 0.99). After deep-read: confirmed **🟩 dense**. This is the foundation layer; near-zero spec-vs-implementation gap.

## File-by-file inventory

| File                  | LOC | Purpose                                                                                                                                                                                                                                 |
| --------------------- | --: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`            |  17 | Public surface (Emitter / Observable / Locale / KeystrokeHandler / FocusTracker / FocusCycler / EditorCloneError / priorities / uid / toMap / toArray / delay / parseKeystroke / getEnvKeystroke)                                          |
| `emitter.ts`          | 200 | Listener priority insertion sort; once-listener compaction; `listenTo` / `stopListening` with external-listener bookkeeping; `delegate(events, to)` with **per-call path-cycle protection** and 32-hop safety ceiling                   |
| `observable.ts`       | 160 | Bindings stored in `WeakMap<Observable, Map>` to keep state off the public class; **propagation tokens** prevent binding cycles; `decorate(method)` rewrites instance method to fire an event first and short-circuit on `info.stopped` |
| `keystrokehandler.ts` | 109 | Priority-ordered bindings; **mac `Cmd ↔ Ctrl` remap** with `Ctrl!` opt-out; `isComposing / keyCode === 229` IME short-circuit                                                                                                           |
| `keyboard.ts`         | 107 | `parseKeystroke`, `keystrokeFromKeyboardEvent`, `getEnvKeystroke`, `isMacOs`; sorted code arrays for stable bucket keys                                                                                                                 |
| `focustracker.ts`     |  84 | Tracks elements; `focusin / focusout` capturing listeners; **`relatedTarget` heuristic** keeps `isFocused=true` when focus moves between tracked descendants                                                                            |
| `focuscycler.ts`      |  92 | ARIA APG roving-tabindex helper; `wrapAround` config; skips disconnected elements with bounded attempts                                                                                                                                 |
| `locale.ts`           |  37 | `%N` placeholder substitution; ltr/rtl per `uiLanguage` / `contentLanguage`                                                                                                                                                             |
| `editorerror.ts`         |  16 | Thin wrapper with `ERROR_MAP` lookup + context payload                                                                                                                                                                                  |
| `errormap.ts`         |   — | Centralised error-id → message map                                                                                                                                                                                                      |
| `priorities.ts`       |   — | `highest/high/normal/low/lowest` strings + numeric weights                                                                                                                                                                              |
| `mix.ts`              |   — | Mixin without overwriting existing prototype keys                                                                                                                                                                                       |
| `uid.ts`              |   — | 11-char id                                                                                                                                                                                                                              |
| `tomap.ts`            |   — | Map/null normalization                                                                                                                                                                                                                  |
| `toarray.ts`          |   — | Iterable/primitive normalization                                                                                                                                                                                                        |
| `delay.ts`            |   — | `setTimeout` promise                                                                                                                                                                                                                    |

## Sub-feature checklist

All 10 sub-features in the main audit's `utils` row (Observable, Emitter+priorities+delegation, Locale, FocusTracker, FocusCycler, KeystrokeHandler, EditorCloneError, priorities, uid, mix/toArray/toMap/delay) are **implemented with real semantics**, no skeleton spots.

## Bonus / non-obvious correctness

- `Observable` keeps `_bindings / _properties / _propagationTokens / _decorated` in module-level `WeakMap`s — neat trick to keep them off api-extractor's public surface.
- `Emitter._forwardDelegations` uses a fresh `EventInfo._createDelegated` per hop, but shares the same `_state` reference so `stop()` propagates across hops.
- `KeystrokeHandler.press` tries **three lookup keys** in order: with-remap, no-remap, mac-Cmd→Ctrl alias. This is what makes `Cmd+B` on macOS fire a binding registered as `Ctrl+B`.
- `FocusTracker._handleBlur` checks `event.relatedTarget` against the tracked set to avoid spurious blur events when focus moves between two tracked siblings (e.g. toolbar buttons).

## Real gaps

Very small list:

1. `Emitter.fire()` always allocates a new `EventInfo` object — a microbench-level optimization could pool them for hot paths (model `change:data`).
2. `Locale.t` doesn't support pluralization (`%0=zero|one|other`) or named placeholders (`{count}`).
3. `priorities` doesn't expose numeric weights publicly — third-party emitters can't insert between `high` and `highest`.

None of these are correctness bugs.

## Test coverage (67 cases)

- `emitter.test.ts` — priority order, stop, once compaction, delegation, cycle, stopDelegating filters
- `observable.test.ts` — set/bind/decorate
- `coverage.test.ts` — explicit coverage-gap test file (24 cases) for `info.off` from outer listener, multi-hop delegation, propagation deduplication, weakmap cleanup on unbind, etc.
- `keystrokehandler.test.ts` — Ctrl!, isComposing/229 short-circuit, mac Cmd→Ctrl alias, priority, Linux non-alias
- `keyboard.test.ts` — parse, getEnvKeystroke, isMacOs, encode modifiers, function keys
- `helpers.test.ts` — uid / toMap / toArray / delay / Locale / mix / FocusTracker / FocusCycler / getEnvKeystroke
- `focuscycler.test.ts` — focus-outside-collection lookup

Coverage is unusually thorough. The `coverage.test.ts` pattern (explicit "fill the holes" test file) is a useful idiom that should propagate.

## Verdict

**🟩.** No action needed.
