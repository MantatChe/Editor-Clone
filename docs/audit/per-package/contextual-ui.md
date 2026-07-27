<!-- SPDX-License-Identifier: MIT -->

# Contextual UI — `floating-toolbar` / `contextual-toolbar` / `block-toolbar`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the three P22 contextual toolbar packages.

## Headline

| Package              |  Files |       LOC |  Tests | Auto | Real                                            |
| -------------------- | -----: | --------: | -----: | ---- | ----------------------------------------------- |
| `floating-toolbar`   |      7 |     1,110 |      8 | 🟧   | 🟧 ✅ (selection bubble; shared math extracted) |
| `contextual-toolbar` |      6 |     1,370 |      7 | 🟧   | **🟧** (widget registry hardcoded)              |
| `block-toolbar`      |      9 |     2,198 |      8 | 🟦   | **🟧** (richest UI; UPCAST hardcoding)          |
| **TOTAL**            | **22** | **4,678** | **23** |      |                                                 |

4,678 LOC across three packages that share ~60% identical mount/sync/container/lifecycle code. **`floating-toolbar` extracted collision-aware positioning into `positioning.ts`; the other two inline simpler math in their View classes.**

## Cross-package pattern: duplicated toolbar lifecycle

All three `*ToolbarUI` plugins implement the same skeleton:

```
config.define → keystroke focus shortcut → Escape handler
afterInit → _mount → ensurePositionedContainer(container)
listen: selection change, change:data, change:isComposing
listen: window resize + capture scroll
_scheduleSync → queueMicrotask → _syncNow → view.open/close
destroy → remove listeners, view.destroy
resolveEditableElement / resolveEditorUIElement / read*Config / normalizeOffset
```

Estimated duplicated boilerplate: **~350–450 LOC** across the trio. Only `floating-toolbar` factors positioning into a tested module (`positioning.ts`, 65 LOC with clamp/collision logic). `ContextualToolbarView.updatePosition` and `BlockToolbarView` duplicate a simpler top/bottom flip without viewport margin/clamp sophistication.

**Candidate I-048** — extract a shared `ToolbarHostPlugin` or `@editor-clone/ui` balloon anchor helper (distinct from I-002's missing `BalloonPanelView` — these toolbars exist but don't share a host).

## Per-package deep dive

### `floating-toolbar` (1,110 LOC, 8 tests, 🟧)

**Trigger:** Non-collapsed text selection that touches `$text` (`selectionTouchesText`). Closes on collapsed caret, IME composition, or when focus leaves editable (unless focus moved into toolbar).

**Anchor:** Native `document.getSelection().getRangeAt(0).getBoundingClientRect()` with editable-center fallback (1×1 px rect).

**Positioning:** `positionFloatingToolbar()` — viewport margin clamp, reserved-top (editable top edge), collision-aware top vs bottom placement, container scroll offset. **Best positioning in the batch.**

**Items:** Configurable list (default: bold, italic, link, `|`). Resolved via `componentFactory`.

**A11y:** `Alt+F10` focus keystroke; Escape returns focus to editable; toolbar `wrapAround: true`.

**Tests:** Cover config read, selection gating, open/close on selection change, positioning module geometry.

### `contextual-toolbar` (1,370 LOC, 7 tests, 🟧)

**Trigger:** Widget selected — image, table, mediaEmbed, math, details (hardcoded registry in `CONTEXTUAL_WIDGET_MODEL_NAMES`).

**Target resolution:** `findContextualToolbarTarget` checks:

1. `selection.getSelectedElement()` normalized (image caption → parent image; details child → details root).
2. Root-level widget selected via range spanning exactly one root child.
3. Closest contextual ancestor from caret position.

**Positioning:** Inline in `ContextualToolbarView.updatePosition` — center over widget rect, flip below if `top < 0`. No viewport margin clamp (unlike floating-toolbar).

**Items:** Per-widget default item lists; overridable via `config.items[widget]`. Execute handlers wire focus-return to widget DOM via `_domElement`.

**Private API use:** `_getRenderer()`, `_domElement` for focus return — same fragility cluster as ergonomics packages.

**Real gap (I-054):** Widget registry is a static constant — new block widgets (diagram, admonition) won't get contextual toolbars until the map is edited. No schema-driven discovery.

### `block-toolbar` (2,198 LOC, 8 tests, 🟦 → 🟧)

**Requires:** `BlockToolbarEditing` + `DragHandle` (handle gutter + block rail coexist).

**Trigger:** Current root block from selection (`findCurrentRootBlock`) OR pointer hover over block (`mousemove` at `priorities.low`).

**UI:** Rail with actions — select, duplicate, delete, move up/down, copy block link, heading type dropdown. Block link IDs via `BLOCK_LINK_ID_ATTRIBUTE` on `$block`.

**Block link conversion (I-055):** Upcast hardcodes `UPCAST_BLOCKS = ['p', 'h1'..'h6']` — same smell as I-019. Custom blocks with `data-editor-clone-block-id` won't round-trip.

**Positioning:** `_rectForBlock` with synthetic fallback rect when DOM layout is zero (estimates 34px × block index) — pragmatic for headless tests, fragile in real layout.

**Clipboard:** `copyLink` writes URL to clipboard async; stores link on `data-editor-clone-block-toolbar-last-link` for test determinism when clipboard API denied.

**Commands delegate to `block-selection`:** delete, move, select — good separation.

## Real gaps

| Gap                                       | Packages affected                 | Issue                  |
| ----------------------------------------- | --------------------------------- | ---------------------- |
| Duplicated mount/sync/container lifecycle | all three                         | I-048                  |
| Hardcoded widget model registry           | contextual-toolbar                | I-054                  |
| Hardcoded block-link upcast element list  | block-toolbar                     | I-055                  |
| Weaker positioning vs floating-toolbar    | contextual-toolbar, block-toolbar | _note_                 |
| Private `_domElement` / renderer bridges  | contextual-toolbar, block-toolbar | _note_ (I-049 cluster) |

## Sub-feature checklist

| Sub-feature                         | Package            | Status | Notes                              |
| ----------------------------------- | ------------------ | ------ | ---------------------------------- |
| Selection-anchored inline toolbar   | floating-toolbar   | ✅     | text range bubble                  |
| Collision-aware positioning         | floating-toolbar   | ✅     | `positioning.ts`                   |
| Widget contextual toolbar           | contextual-toolbar | ✅     | image, table, media, math, details |
| Auto-discover new widget types      | contextual-toolbar | ❌     | static registry                    |
| Current-block rail toolbar          | block-toolbar      | ✅     | hover + selection sync             |
| Block duplicate / delete / move     | block-toolbar      | ✅     | via block-selection commands       |
| Copy link to block                  | block-toolbar      | ✅     | block id attribute                 |
| Block link upcast for custom blocks | block-toolbar      | ❌     | p + h1–h6 only                     |
| Shared toolbar host primitive       | —                  | ❌     | each plugin reinvents mount/sync   |
| Touch-friendly contextual UI        | —                  | ❌     | mouse/keyboard oriented            |

## Verdict

- **`floating-toolbar`**: **🟧 ✅** — most polished of the trio; positioning extracted and tested.
- **`contextual-toolbar`**: **🟧** — works for registered widgets; registry maintenance debt. **I-054**.
- **`block-toolbar`**: **🟧** — feature-rich but largest LOC; block-link upcast hardcoding. **I-055**.

**Cross-cutting: I-048** for shared lifecycle duplication across all three. Reinforces the architectural direction flagged in I-002 (shared balloon/dialog primitives) but scoped to these three concrete packages.
