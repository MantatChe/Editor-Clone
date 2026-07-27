<!-- SPDX-License-Identifier: MIT -->

# I-008 · Mutation drift detected but never recovered

|               |                                                                               |
| ------------- | ----------------------------------------------------------------------------- |
| Severity      | 🚨 critical (correctness foot-gun under real-world conditions)                |
| Status        | open                                                                          |
| Discovered by | `docs/audit/per-package/engine-view.md`                                       |
| Affects       | `@editor-clone/engine` (`view/observer/mutationobserver.ts`, `view/document.ts`) |
| Linked spec   | _none yet_                                                                    |

## Observation

`packages/engine/src/view/observer/mutationobserver.ts` is the view layer's drift detector. It subscribes to the DOM `MutationObserver` API, watches the editable root, and filters out renderer-self-mutations (via the `_isRendererOutput` flag). When it sees an inbound mutation that didn't come from us, it fires a `mutation` event on the `ViewDocument`.

The problem: **nothing in the repository subscribes to that event.** Grep across `packages/` shows zero handler registrations for `viewDocument.on('mutation', …)`. The mutation is detected, then dropped into the void.

This means any out-of-band edit to the editable DOM — typical real-world examples include:

- **Browser spell-check** rewriting a misspelled word in place
- **Browser autofill / form-fill extensions**
- **Translation extensions** (Google Translate, DeepL Reader)
- **Accessibility tools** that inject content
- **`document.execCommand`** still being called by legacy host code
- **`contenteditable` quirks** that result in browser-inserted nodes (e.g. Firefox sometimes inserts `<br>` tags during enter handling)

…silently desyncs view from DOM with no recovery path. The next time the renderer flushes, it writes against a stale view tree; the next typed character can end up in the wrong place, or worse, get dropped because the view position doesn't map to anything in the DOM anymore.

`Renderer.forceRender()` exists and would recover from this, but it's not wired to `mutation` events. The detect-only state means the symptoms are subtle: editor "feels off" for one keystroke, then often self-heals because the next operation happens to overwrite the affected region.

## Why it matters

Real users have browser extensions installed. The first time the editor ships into a context where the user uses spell-check or has a translation extension active, this will surface as flaky-input bug reports that are extremely hard to reproduce in dev.

`Renderer` is otherwise extraordinarily well-engineered (see `engine-view.md` headline: 🟩 verdict). Mutation drift recovery is the single discontinuity that drops the layer from "production-ready" to "production-ready except when other tools touch the DOM".

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Wire `viewDocument.on('mutation', …)` somewhere appropriate** — most natural home is `EditingController`, since that's the layer that owns the long-lived view↔DOM binding.
2. **Recovery strategy** — call `Renderer.forceRender()` against the current model. This re-derives the view tree from the model and overwrites the drifted DOM. Simple, correct, but visually destructive (any in-progress IME composition gets lost).
3. **Composition guard** — never trigger recovery during `isComposing`. Defer until `compositionend`. This is the same pattern `EditingController.forceRender` already uses for explicit forced renders.
4. **Diagnostic hook** — call `inputProbe('view:mutation-drift', …)` with a snapshot of the unexpected mutation. Investigating "why did the editor reset itself" is impossible without this trail.
5. **Suppression window for known patterns** — some browser extensions inject UI overlays into the editable root (translation pill buttons). The recovery loop should not engage on attribute-only changes to the editable root itself; only content/structural drift in descendants.
6. **Test under spell-check simulation** — happy-dom doesn't simulate spell-check, but a unit test can manually trigger a DOM mutation and assert the recovery fires and converges.

## Out of scope

- Detecting WHICH extension caused the drift — that's a black hole.
- Suppressing browser spell-check at the editable level (`spellcheck="false"`) — that's a host-config concern, not an engine fix. The engine should still recover regardless.
- Re-applying the drifted change as a model edit — that would require diffing DOM→view→model, which is a much larger project. "Throw away the drift, re-render from model" is the right v1 semantics.

## Promotion path

Most natural home: a slice under `specs/phase-<N>/view-mutation-drift-recovery.md`. Should land before any beta release where users have browser extensions installed.
