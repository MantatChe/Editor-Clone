# P0-S10 — UI foundation self-audit

Date: 2026-06-05  
Scope: `@editor-clone/ui` — `View`, `Template`, `IconView`, `ButtonView`, `ToggleButtonView`, `ToolbarView`, `ViewCollection`, `ComponentFactory`, `EditorUI`, `EditorUIView`, unit tests, `ui.api.md`.

## Gate results

| Gate                           | Status | Notes                                                                                                |
| ------------------------------ | ------ | ---------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`               | PASS   | 0 errors across workspace; no `as any` in shipping `packages/ui/src/**`.                             |
| `pnpm test`                    | PASS   | 507 tests total — engine 413 (unchanged), core 22 (unchanged), utils 57 (unchanged), ui **+15 new**. |
| `pnpm test:ime`                | PASS   | 21 IME fixtures green (engine corpus unchanged).                                                     |
| `pnpm build`                   | PASS   | UI ESM 25.6 KB / CJS 25.8 KB / DTS 6.8 KB.                                                           |
| `pnpm ci:licenses`             | PASS   | No new runtime deps.                                                                                 |
| `pnpm -w run ci:api-extractor` | PASS   | Initial `packages/ui/etc/ui.api.md` snapshot committed.                                              |

---

## Acceptance criteria mapping (`phase-0-walking-skeleton.md` §P0-S10)

| Spec criterion                                                     | Status   | Test citation                                                                                                             |
| ------------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| ButtonView renders and emits `execute` on click                    | PASS     | `buttonview.test.ts > fires execute on click when enabled`                                                                |
| ToggleButtonView `isOn` binds to `aria-pressed` + `.ck-button--on` | PASS     | `togglebuttonview.test.ts > toggles isOn and aria-pressed on click`                                                       |
| ToolbarView renders multiple items with separators                 | PASS     | `toolbarview.test.ts > renders items and separators`                                                                      |
| ComponentFactory `add` / `create`                                  | PASS     | `componentfactory.test.ts > registers and creates components by name`                                                     |
| Template observable bindings (text/attr/event)                     | PASS     | `template.test.ts` (3 cases)                                                                                              |
| Toolbar arrow-key roving tabindex                                  | PASS     | `toolbarview.test.ts > cycles focus with arrow keys`                                                                      |
| IconView SVG a11y-safe output                                      | PASS     | `iconview.test.ts` (2 cases)                                                                                              |
| View idempotent render + destroy guard                             | PASS     | `view.test.ts` (2 cases)                                                                                                  |
| Theme `@editor-clone/theme-lark` tokens                               | DEFERRED | Out of parent-agent scope list; lands with ClassicEditor demo (P0-S12).                                                   |
| BalloonPanelView + `@floating-ui/dom`                              | DEFERRED | Not in parent-agent scope list; `@floating-ui/dom` remains whitelisted for a follow-up slice.                             |
| TooltipManager singleton hover UI                                  | DEFERRED | Buttons expose `aria-describedby` + `data-editor-clone-tooltip-text`; positioned hover manager deferred to P0-S12 UI wiring. |

---

## Four-angle self-audit

### Architecture

| Finding                                                                                  | Severity   | Treatment                                                                                                           |
| ---------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------- |
| `EditorUI` is abstract with no concrete `ClassicEditorUI` subclass                       | EXPECTED   | Per §P0-S10 out-of-scope; `ClassicEditorUIView` lands P0-S12.                                                       |
| `EditorUIView.editable` / `toolbar` are nullable placeholders                            | EXPECTED   | Subclasses populate layout in P0-S12.                                                                               |
| `ComponentFactory` callback receives `Locale` (architecture §5.3) not bare `() => View`  | ACCEPTABLE | Matches architecture; parent prompt's shorthand factory signature normalized to locale-aware API.                   |
| `View.registerChild` reparents DOM but does not auto-append into parent template slots   | EXPECTED   | `ButtonView` manually mounts `IconView` into `.ck-button__icon`; composite views own slot wiring.                   |
| `Template.render()` is not idempotent at Template level (only View.render guards)        | NIT        | Views hold one Template instance; re-render path goes through View.destroy → new View. Documented in `View.render`. |
| Class-attribute array bindings initially overwrote prior tokens on single-binding update | FIXED      | `_classBindings` map recomputes full `className` on any token change (`template.ts`).                               |
| No `editor.ui` property on `Editor` yet                                                  | DEFERRED   | `EditorUI` bridge exists; `Editor` gains `ui` accessor when `ClassicEditor` mounts in P0-S12.                       |

### Performance

| Finding                                                     | Severity   | Treatment                                                                         |
| ----------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------- |
| Template binds one `change:*` listener per bound property   | ACCEPTABLE | Typical views have <10 bindings; listener count is O(bindings), not O(DOM nodes). |
| `ToolbarView` overflow uses `ResizeObserver` when available | PASS       | Falls back to showing all items when API missing (spec edge case).                |
| `_syncDomState` on ButtonView runs on 8 property changes    | ACCEPTABLE | Batches a11y attrs in one pass; hot path is click/execute, not per-keystroke.     |
| SVG sanitization parses on every `content` change           | ACCEPTABLE | Icons are small static strings set once per toolbar build.                        |

### A11y / IME

| Finding                                                                                   | Severity | Treatment                                                                                               |
| ----------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------- |
| Buttons expose accessible name via `aria-label` (icon-only) or visible label (`withText`) | PASS     | `buttonview.test.ts`; WCAG non-text-content pattern cited in `buttonview.ts`.                           |
| Decorative icons use `aria-hidden="true"` + `focusable="false"` on `<svg>`                | PASS     | `iconview.test.ts > renders sanitized inline SVG with aria-hidden`.                                     |
| Tooltip target linked via `aria-describedby` pointing to in-button `#id` tooltip span     | PASS     | `buttonview.test.ts > links tooltip via aria-describedby`.                                              |
| Toolbar uses `role="toolbar"` + `aria-orientation="horizontal"`                           | PASS     | `toolbarview.test.ts > renders items and separators`.                                                   |
| Arrow Left/Right/Home/End roving `tabindex` per ARIA APG toolbar pattern                  | PASS     | `toolbarview.test.ts > cycles focus with arrow keys`; cited APG in `toolbarview.ts`.                    |
| Separators use `role="separator"`                                                         | PASS     | Vertical separator in toolbar rebuild.                                                                  |
| Toggle buttons expose `aria-pressed` when `isToggleable`                                  | PASS     | `togglebuttonview.test.ts`.                                                                             |
| Disabled buttons use native `disabled` attribute (not `aria-disabled` only)               | PASS     | `buttonview.test.ts > does not fire execute when disabled`.                                             |
| No live `TooltipManager` / `AriaLiveAnnouncer` yet                                        | DEFERRED | Architecture §5.5 lists announcer; UI package exports hooks (`data-editor-clone-tooltip-text`) for P0-S12. |
| IME composition not applicable to chrome UI widgets in this slice                         | PASS     | Engine IME corpus unchanged (21 green).                                                                 |

### IP / clean-room

| Finding                                                                                 | Severity      | Treatment                                                                                |
| --------------------------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------- |
| No `data-editor-*` attributes — only `data-editor-clone-*`                                    | PASS          | Grep-verified across `packages/ui/src/**`.                                               |
| Uses `EditorCloneError`, not `Reference EditorError`                                               | PASS          | `view.ts`, `iconview.ts`, `componentfactory.ts`.                                         |
| No ReferenceEditor / cksource references                                                           | PASS          | Class prefix `.ck-*` is CSS convention from architecture §5.4, not ReferenceEditor source citation. |
| Template DSL derived from architecture §5.1 object-tree description + HTML DOM Standard | PASS          | Spec citations in `template.ts` / `view.ts`.                                             |
| SVG allowlist sanitizer independently specified (no external editor source)             | PASS          | Explicit tag/attr sets in `iconview.ts`; rejects `<script>`, external `href`.            |
| No new runtime dependencies                                                             | PASS          | Depends only on workspace `@editor-clone/utils` + `@editor-clone/core`.                        |
| `pnpm ci:similarity-check` not re-run locally (`ReferenceEditor_CORPUS_PATH` unset)                | DEFERRED (CI) | UI files are not Tier B; standard 15% tier applies in CI.                                |

---

## Explicit deferrals (parent-agent scope)

| Item                                                         | Reason                                                                                             |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `@editor-clone/theme-lark` CSS tokens + base `.ck-*` styles     | Parent task scope listed core TS modules only; theme package empty.                                |
| `BalloonPanelView` + `@floating-ui/dom` positioning          | Parent task scope omitted; dep pre-whitelisted for later slice.                                    |
| `TooltipManager` singleton (hover/focus positioned tooltips) | Buttons wire `aria-describedby` + `data-editor-clone-tooltip-text`; manager lands with ClassicEditor. |
| `AriaLiveAnnouncer` on `EditorUI`                            | Listed in architecture §5.5 but omitted from parent scope; P0-S12 integration.                     |
| Concrete `ClassicEditorUIView` / `editor.ui` accessor        | P0-S12 per walking-skeleton out-of-scope.                                                          |
| `ui:*` entries in `utils` `ERROR_MAP`                        | NIT housekeeping; errors fall back to message id today.                                            |

---

## One-line summary

**P0-S10 ships the UI foundation (`View`/`Template`/`ButtonView`/`ToggleButtonView`/`ToolbarView`/`ComponentFactory`/`EditorUI`) with 15 tests and a locked `ui.api.md`; theme-lark, BalloonPanelView, and TooltipManager are deferred to P0-S12.**
