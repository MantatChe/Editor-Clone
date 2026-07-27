<!-- SPDX-License-Identifier: MIT -->

# I-009 · `MobileSelectionObserver` and `TouchObserver` are dead exports

|               |                                                                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Severity      | 🟧 medium (mobile platform parity)                                                                                                                            |
| Status        | open                                                                                                                                                          |
| Discovered by | `docs/audit/per-package/engine-view.md`                                                                                                                       |
| Affects       | `@editor-clone/engine` (`view/observer/mobileselectionobserver.ts`, `view/observer/touchobserver.ts`), `@editor-clone/classic-editor`, `@editor-clone/headless-editor` |
| Linked spec   | _none yet_                                                                                                                                                    |

## Observation

`packages/engine/src/view/observer/` contains two mobile-platform-specific observers:

- `MobileSelectionObserver` — selection debouncing tuned for iOS Safari and Android Chrome quirks
- `TouchObserver` — touch event relay

Both:

- Are exported from `view/index.ts` and listed in the engine public namespace
- Have unit tests that exercise their construction and basic event dispatch
- Are **NOT wired** in `ClassicEditor` or `HeadlessEditor` bootstrap. The observers actually registered are: `KeyObserver`, `InputObserver`, `CompositionObserver`, `FocusObserver`, `SelectionObserver`, `MouseObserver`.

So in production:

- iOS Safari users get the desktop `SelectionObserver`, which has known quirks under iOS's "tap-to-position-caret" gesture
- Android Chrome users get the same, with no touch-specific selection debouncing
- Touch events on tablet devices don't reach any plugin via a clean observer surface

The code exists but never runs.

## Why it matters

Mobile parity for a rich-text editor is non-negotiable for any consumer product. The current state means:

- **iOS caret-positioning regressions** that don't reproduce on macOS desktop will be uninvestigatable without instrumentation
- **Touch-vs-mouse semantics** (e.g. long-press for selection vs. drag-to-select) are conflated under `MouseObserver`
- The presence of the observers in the API surface implies they work — a downstream consumer reading `view/index.ts` exports would reasonably assume mobile is supported

This is also the kind of gap that doesn't surface until someone runs the editor on a real iPad and tries to select text. By then, the architectural cost of retrofitting touch handling is high.

## Audit-side suggestions

1. **Register both observers in `ClassicEditor` and `HeadlessEditor` bootstrap**, behind an `env`-based gate. The existing `env/capabilities.ts` could grow a `supportsTouchEvents()` and `isMobileEngine()` probe.
2. **Decide ownership**: should `MobileSelectionObserver` REPLACE `SelectionObserver` on mobile, or layer on top? Read the existing code to understand intent — the audit doc says it's tested for "instantiation only", implying the integration semantics are not yet pinned down.
3. **Wire `TouchObserver`'s events into the view document bus** so plugins can listen to `touchstart` / `touchend` / `touchmove` without needing direct DOM access.
4. **Add E2E test for "tap to position caret"** on a simulated mobile viewport. This is the simplest behavior whose breakage indicates the mobile observer isn't engaged.

## Out of scope

- Whether to ship a separate `MobileEditor` build (with different default observers) vs. always register on touch-capable devices. That's a packaging decision.
- Designing the touch gesture vocabulary (long-press, swipe-to-select). The observer should just relay; gesture interpretation lives in feature packages.

## Promotion path

Most natural home: a slice under `specs/phase-<N>/mobile-input-wiring.md`. Pairs naturally with whatever phase adds the missing editor types (`InlineEditor` / `BalloonEditor`) since mobile typically uses inline/balloon UI.

Minor cleanup that could fold into I-006 instead of being its own slice:

- Dead `Renderer._tryReuseDomTextSlot` — flagged by subagent as unused code
- `Renderer` assumes single `_domRoot` but `ViewDocument.roots` is a `Map` — mismatch suggests multi-root rendering is structurally not yet supported even though `ViewDocument` advertises it
