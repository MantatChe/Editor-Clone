<!-- SPDX-License-Identifier: MIT -->

# A11y + framework adapters — 5 packages

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of `@editor-clone/accessibility`, `@editor-clone/json-data`, `@editor-clone/react`, `@editor-clone/vue`, and `@editor-clone/diagnostics`.

## Headline

| Package         |  Files |       LOC |  Tests | Auto | Real                                                                |
| --------------- | -----: | --------: | -----: | ---- | ------------------------------------------------------------------- |
| `accessibility` |      4 |       490 |      4 | 🟦   | **🟧** (audit/matrix tooling — no runtime editor plugin)            |
| `json-data`     |      3 |       139 |      2 | 🟦   | **🟧** ↑ (versioned envelope works; migration story absent)         |
| `react`         |      7 |       748 |      3 | 🟦   | **🟧** ↑ (mount/destroy + hooks solid; uncontrolled-only data flow) |
| `vue`           |      7 |       949 |      3 | 🟦   | **🟧** ↑ (parity with React on surface; duplicate/orphan modules)   |
| `diagnostics`   |      6 |       569 |      5 | 🟦   | **🟧** ↑ (plugin recorder works; dead alternate recorder file)      |
| **TOTAL**       | **27** | **2,895** | **17** |      |                                                                     |

These five packages sit at the boundary between the editor core and host applications: accessibility verification, alternate persistence, framework wrappers, and dev-time bug-report capture. All pass package gates; none is skeleton-only, but four of five are intentionally narrow in product scope.

## Per-package deep dive

### `accessibility` (490 LOC, 4 tests, 🟧)

**Role:** P20-S06 **deterministic audit helpers** — not an editor plugin that wires live ARIA into the running product.

**Exports split across two modules:**

1. **`audit.ts`** — DOM-walking accessibility audit:
   - `auditEditorAccessibility(root, options)` scans controls (`button`, `input`, `select`, `[role="button"]`, etc.), dialogs (`[role="dialog"]`), and toolbars (`[role="toolbar"]`).
   - Checks: missing accessible names (`control-name-missing`, `dialog-name-missing`, `toolbar-name-missing`), missing `aria-orientation` on toolbars (warning), roving tabindex invariants via `auditToolbarRovingTabindex`.
   - `getAccessibleName` resolves `aria-label` → `aria-labelledby` → `<label for>` → `title` → visible text (recursive, skips `aria-hidden` subtrees).
   - `isHiddenFromAudit` treats `[hidden]`, `aria-hidden="true"`, and computed `display:none` / `visibility:hidden` as excluded unless `includeHidden: true`.
   - `assertAccessibilityAuditPass` throws a multi-line summary — useful in browser/e2e gates.

2. **`keyboardmatrix.ts`** — frozen **`P20_KEYBOARD_MATRIX`** (8 surfaces): editor-toolbar, floating-toolbar, block-toolbar, contextual-toolbar, command-palette, dialogs-and-forms, editable-content. Each entry documents phase/slice, shortcut chord, expected focus, exit behavior, and notes. Utilities: `keyboardMatrixForSurface`, `formatKeyboardMatrixMarkdown`.

**What is concrete vs placeholder:**

| Concern                         | Status                                                   |
| ------------------------------- | -------------------------------------------------------- |
| Keyboard navigation spec        | ✅ Concrete — matrix is data, not stubs                  |
| ARIA role assignment at runtime | ❌ Out of scope — no plugin mutates the live DOM         |
| Screen-reader announcements     | ❌ No live-region / announcement bridge                  |
| Automated audit in CI           | ✅ Concrete — 4 vitest cases with synthetic DOM fixtures |

**Tests:** labelled toolbar passes; broken roving tabindex fails; matrix covers all 8 surfaces; markdown formatter stable.

**Verdict:** Best-in-class **for what it claims to be** (post-hoc audit + keyboard contract documentation). It is **not** a runtime Accessibility plugin. Integrators expecting automatic `aria-live` feedback or focus-trap management inside the editor must implement that elsewhere.

### `json-data` (139 LOC, 2 tests, 🟧)

**Role:** Versioned JSON document interchange separate from HTML.

**Envelope:**

```ts
{ format: 'editor-clone-document', formatVersion: 1, document: DocumentSnapshot }
```

**API surface (`jsondata.ts`):**

- `documentToJson(document)` — wraps `document.toSnapshot()`.
- `documentFromJson(input)` — validates then `model.Document.fromSnapshot`.
- `validateJsonDocument(input)` — non-throwing `{ ok, data } | { ok: false, reason, code, details, error }`.
- `assertJsonDocument(input)` — throws on bad shape; re-snapshots through engine to normalize.

**Validation layers:**

1. Record shape + exact `format` / `formatVersion` match.
2. Engine snapshot validation on `document` (e.g. rejects poisoned `__proto__` keys — tested).

**Round-trip:** HeadlessEditor test exports JSON without HTML tags, imports back, snapshots equal.

**Gaps:** Only `formatVersion: 1` — no migration registry, no partial import, no streaming. Schema preservation is delegated entirely to engine snapshot rules; this package adds the envelope only.

### `react` (748 LOC, 3 tests, 🟧)

**Two adapter tiers:**

1. **Simple host (`reactadapter.ts`):**
   - `useEditorCloneEditor` — `useEffect` mounts `HeadlessEditor.create({ editableElement, initialData, config, ariaLabel })`, subscribes `change:data` → `onChange`, tears down on unmount with race guard (`active` flag).
   - `useEditorCloneCommand` — listens `change:isEnabled` / `change:value`.
   - `EditorCloneReactEditor` — `forwardRef` to editable host; `as` prop for element type; merges forwarded ref with internal editable ref.

2. **Rich headless surface (`headlesseditoreditable.tsx`, `hooks.ts`, `context.tsx`):**
   - `HeadlessEditorEditable` — imperative handle `{ editor, editableElement, destroy() }`; children render **beside** editable (React never owns editor DOM children); subscribes content/selection/command events via headless-editor pub/sub API.
   - Context: `HeadlessEditorProvider`, `useHeadlessEditorInstance`.
   - Hooks: `useHeadlessEditorContent`, `useHeadlessSelectionState`, `useHeadlessCommandState`, `snapshotSelection`.

**Lifecycle:** Mount creates editor; unmount destroys; async create cancellation handled. **Ref forwarding:** ✅ on both components.

**Controlled component:** ❌ Only `initialData` at mount — no `value`/`data` prop sync after mount; external `setData` works on instance but not declarative two-way binding.

**SSR:** Not addressed — all APIs assume browser DOM (`useEffect`, `createRoot` tests only).

**Tests:** `reactadapter.test.ts` (2) — basic mount/unmount + command hook; `react-adapter.test.tsx` (1) — HeadlessEditorEditable + context hooks, no toolbar leakage.

### `vue` (949 LOC, 3 tests, 🟧)

**Public API (`index.ts`) re-exports only from `vueadapter.ts`** — but the package contains **parallel implementations**:

| Module                      | Exported? | Notes                                                                 |
| --------------------------- | --------- | --------------------------------------------------------------------- |
| `vueadapter.ts`             | ✅        | `EditorCloneVueEditor`, `HeadlessEditorEditable`, composables inline     |
| `headlesseditoreditable.ts` | ❌        | Richer: `expose`, default slots, `provideHeadlessEditor`, cancel race |
| `composables.ts`            | ❌        | Context-aware hooks mirroring React `hooks.ts`                        |
| `context.ts`                | ❌        | `HeadlessEditorProvider`, injection key                               |

**Behavior parity with React (exported path):**

- `useEditorCloneEditor` — `onMounted` / `onBeforeUnmount` lifecycle (no mid-mount prop change re-init unlike React's dependency array on `initialData`).
- `EditorCloneVueEditor` — `defineComponent` + `h(props.tag)`.
- Command composable returns Vue refs (`exists`, `isEnabled`, `value`).

**HeadlessEditorEditable (exported from vueadapter):** simpler than orphan `headlesseditoreditable.ts` — no slot for sibling UI, no context provider for composables.

**Tests:** `vueadapter.test.ts` (2) + `vue-adapter.test.ts` (1) — same coverage shape as React.

**Architecture debt:** Orphan modules are ~300 LOC of near-duplicate logic; the richer Vue editable is unreachable from the public entry. Filing **I-057**.

### `diagnostics` (569 LOC, 5 tests, 🟧)

**Active path (`diagnostics.ts` + plugin export):**

- `Diagnostics` plugin (`afterInit`) — when `config.diagnostics.enabled !== false`, installs `DiagnosticsRecorder`.
- Recorder **monkey-patches `editor.execute`** to log commands + catch/rethrow errors; listens `model.change:data` for operation summaries.
- Bounded ring buffer (`maxEntries`, default 50).
- `createBugReport()` → versioned `editor-clone-diagnostics-report` JSON with selection snapshot, recent entries, optional `documentText` (opt-in).
- Error sanitization strips HTML from messages, caps length, optional stack (`includeErrorStack`).

**Uses public-ish engine APIs:** `model.operation.rangeToJSON`, `ChangeDataPayload`, `editor.getData()` — no deep private imports in the active file.

**Dead code:** `diagnosticsrecorder.ts` defines a **second** `DiagnosticsRecorder` using `@editor-clone/core` sanitizers (`sanitizeDiagnosticOperation`, `serializeDiagnosticError`) with a different report schema (`schemaVersion: 1`, `reportId`, async command tracking). **Never imported** — grep shows zero references. Filing **I-058**.

**Tests:** command + model-change recording; sanitized errors; bounded buffer; opt-in document text; disabled mode skips patch.

## Real gaps

### Cross-cutting (adapters)

1. **No controlled-component contract** — React and Vue expose `initialData` + `onChange` but not `value`/`data` props that re-sync external state. CMS integrations need manual `editor.setData()` or remount keys.
2. **No SSR/hydration guidance** — adapters assume client-only mount.
3. **Vue/React feature parity asymmetry** — React exports context + split hooks; Vue keeps equivalent code in unexported files.

### `accessibility`

1. Runtime screen-reader announcements and focus management are **not implemented** — by README design, but worth flagging for product backlog.
2. Audit does not run axe-core or color-contrast — intentional P20 choice.
3. No integration test wiring matrix entries to live editor surfaces (matrix is documentation data).

### `json-data`

1. Single format version — upgrading snapshots requires engine-level migration, not json-data helpers.
2. Two tests for 139 LOC — adequate for current surface but thin for validation edge cases (wrong format string, array root, etc.).

### `diagnostics`

1. Dead `diagnosticsrecorder.ts` — maintenance hazard (two divergent report shapes).
2. No conversion-layer or view-layer logging — model/command only.
3. No perf markers or model-tree inspector UI (recorder is JSON export, not visual inspector).

## Sub-feature checklist

| Sub-feature                        | Package       | Status | Notes                                        |
| ---------------------------------- | ------------- | ------ | -------------------------------------------- |
| Keyboard matrix documentation      | accessibility | ✅     | 8 surfaces, markdown export                  |
| DOM accessibility audit            | accessibility | ✅     | Names, dialogs, roving tabindex              |
| Runtime ARIA / live regions        | accessibility | ❌     | Audit-only package                           |
| JSON document export               | json-data     | ✅     | Versioned envelope                           |
| JSON document import + validation  | json-data     | ✅     | Engine snapshot gate                         |
| React mount / unmount lifecycle    | react         | ✅     | Race-safe teardown                           |
| React ref forwarding               | react         | ✅     | EditorCloneReactEditor + HeadlessEditorEditable |
| React context + headless hooks     | react         | ✅     | HeadlessEditorEditable tier                  |
| Vue mount / unmount lifecycle      | vue           | ✅     | onBeforeUnmount destroy                      |
| Vue composable command state       | vue           | ✅     | Ref-based API                                |
| Vue context provider (exported)    | vue           | ❌     | Exists in orphan `context.ts`                |
| Controlled data prop               | react / vue   | ❌     | initialData only                             |
| SSR                                | react / vue   | ❌     | Not supported                                |
| Command + model-change diagnostics | diagnostics   | ✅     | Plugin + recorder                            |
| Bug report JSON export             | diagnostics   | ✅     | Opt-in document text                         |
| Visual model inspector             | diagnostics   | ❌     | JSON only                                    |

## Verdict

- **`accessibility`:** **🟧** — Solid audit/matrix tooling; not a runtime a11y plugin. Appropriate for P20 gates.
- **`json-data`:** **🟧** — Minimal but correct v1 envelope; engine owns schema semantics.
- **`react`:** **🟧** — Production-usable headless wrapper with two API tiers; missing controlled mode.
- **`vue`:** **🟧** — Surface parity with React tests, but internal duplication and unexported richer modules (**I-057**).
- **`diagnostics`:** **🟧** — Working dev plugin; dead alternate recorder (**I-058**).

**Issues filed: I-057 (vue adapter duplication), I-058 (diagnostics dead recorder).** Controlled-component and runtime a11y gaps are product scope, not filed as defects yet.
