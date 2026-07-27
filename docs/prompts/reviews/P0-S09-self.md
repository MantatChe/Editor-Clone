# P0-S09 — Core / Editor lifecycle self-audit

Date: 2026-06-05  
Scope: `@editor-clone/core` — `Editor`, `Plugin`, `PluginCollection`, `Command`, `CommandCollection`, `Config`, `EditingKeystrokeHandler`, `Context`, `ContextPlugin`, `ContextPluginCollection`, unit tests, `core.api.md`.

## Gate results

| Gate                           | Status | Notes                                                                      |
| ------------------------------ | ------ | -------------------------------------------------------------------------- |
| `pnpm typecheck`               | PASS   | 0 errors across workspace; no `as any` in shipping `packages/core/src/**`. |
| `pnpm test`                    | PASS   | 492 tests total — engine 413 (unchanged), core **+22 new**, utils 57.      |
| `pnpm test:ime`                | PASS   | 21 IME fixtures green (engine corpus unchanged).                           |
| `pnpm build`                   | PASS   | Core ESM 16.6 KB / CJS 16.9 KB / DTS 8.3 KB.                               |
| `pnpm ci:licenses`             | PASS   | No banned imports; no new runtime deps.                                    |
| `pnpm -w run ci:api-extractor` | PASS   | Initial `packages/core/etc/core.api.md` snapshot committed.                |

---

## Acceptance criteria mapping (`phase-0-walking-skeleton.md` §P0-S09)

| Spec criterion                                        | Status | Test citation                                                                                                                    |
| ----------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Trivial Editor subclass; `destroy()` cleans up        | PASS   | `editor.test.ts > init/destroy roundtrip`                                                                                        |
| Plugin `init` / `afterInit` / `destroy` ordering      | PASS   | `editor.test.ts > fires ready after plugins init and afterInit`; `plugincollection.test.ts > destroy runs in reverse init order` |
| `Plugin.requires` topological ordering + cycle error  | PASS   | `plugincollection.test.ts > orders dependencies`; `> detects circular requires`                                                  |
| Commands via `editor.execute` / `editor.commands.get` | PASS   | `command.test.ts > execute runs through editor.commands`; `commandcollection.test.ts`                                            |
| `EditingKeystrokeHandler` routes Ctrl+B → command     | PASS   | `editingkeystrokehandler.test.ts > dispatches a registered command`                                                              |
| Config deep-merge + frozen runtime view               | PASS   | `config.test.ts` (3 cases)                                                                                                       |
| Command `isEnabled` refresh on model change           | PASS   | `command.test.ts > refreshes isEnabled on model change:data`                                                                     |
| Command `forceDisabled` stacking                      | PASS   | `command.test.ts > forceDisabled stacks channels`                                                                                |
| Multi-editor `Context` plugin reuse                   | PASS   | `context.test.ts > initializes context plugins once and shares them`                                                             |
| Engine IME / controller regressions preserved         | PASS   | Full engine suite 413 green; `pnpm test:ime` 21 green.                                                                           |

---

## Four-angle self-audit

### Architecture

| Finding                                                                                                    | Severity         | Treatment                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Editor` wires `model` + `conversion` + `data` + `editing` but does not call `view.attachDomRoot()`        | EXPECTED         | Per §P0-S09 out-of-scope: DOM mounting lands in `ClassicEditor.create()` (P0-S12). `EditingController` is constructed and `init()` runs full downcast only.                               |
| No `static Editor.create()` on the abstract base                                                           | EXPECTED         | Architecture §4.5 mandates concrete subclasses provide `create()`. Tests use `TestEditor` subclass with protected `_bootstrap()`.                                                         |
| Command auto-refresh listens to `change:data` + `change:range` only, not `change:attribute:*` on selection | MAJOR (deferred) | Sufficient for P0-S09 tests. Selection-attribute-only mutations (e.g. collapsed Bold toggle) need `change:attribute:*` hooks — defer to **P0-S11** when `BoldEditing` registers commands. |
| `Context` holds plugins but editors do not auto-propagate context services into `PluginCollection`         | EXPECTED         | Bare multi-editor API per spec; collab wiring is Phase 14. Editors expose `context` reference only.                                                                                       |
| `PluginCollection.destroy()` is idempotent but does not support re-`init()` after destroy                  | NIT              | Matches destroy-once editor lifecycle; re-init not required by §P0-S09.                                                                                                                   |
| Duplicate plugin detection runs in `_resolveConstructors` before instantiation                             | FIXED            | Cycle in `requires` previously blew the stack in resolver; DFS visiting set added (mirrors topological sort).                                                                             |
| `core:command-not-found` / `core:plugin-circular-dependency` not in `utils` `ERROR_MAP`                    | NIT              | `EditorCloneError` falls back to message id; human-readable map entries can land in P0-S10 housekeeping.                                                                                     |

### Performance

| Finding                                                                                        | Severity   | Treatment                                                                                                        |
| ---------------------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------- |
| `_bindCommandRefresh` iterates every registered command on each `change:data` / `change:range` | ACCEPTABLE | O(#commands) per batch; command count is small in Phase 0. Documented in `Editor._bindCommandRefresh` call site. |
| `Config.get()` deep-clones + deep-freezes on every read                                        | ACCEPTABLE | Config reads are infrequent (bootstrap + integrator queries). Hot path is `get('plugins')` once per `create()`.  |
| Plugin dependency resolution performs DFS twice (`_resolveConstructors` + `_topologicalSort`)  | NIT        | Plugin cardinality ≪ 100; merge deferred unless profiling shows pain in P0-S12 integration.                      |
| `destroy()` awaits async plugin hooks sequentially per reverse order                           | ACCEPTABLE | Correct ordering semantics; parallel destroy would break teardown dependencies.                                  |

### A11y / IME

| Finding                                                                                                | Severity | Treatment                                                                                                                     |
| ------------------------------------------------------------------------------------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Core layer is headless — no DOM, no `contenteditable`                                                  | PASS     | UI-free editor construction verified in `editor.test.ts`.                                                                     |
| `EditingKeystrokeHandler` delegates to `KeystrokeHandler.press()` with `preventDefault` via `cancel()` | PASS     | `editingkeystrokehandler.test.ts`; respects disabled commands (no dispatch).                                                  |
| No `Editor.focus()` yet                                                                                | DEFERRED | Architecture §4.5 lists `focus()`; implementation needs mounted editable from P0-S12 `ClassicEditor`.                         |
| Keystrokes not auto-bound to view `KeyObserver`                                                        | EXPECTED | View observer → `keystrokes.press()` wiring is Typing/UI slice work (P0-S12). Handler API is ready.                           |
| Command refresh during IME composition not explicitly guarded                                          | NIT      | Inherited P0-S07/P0-S08 composition guard on _output_ path; command `refresh()` reading model is safe (committed model only). |

### IP / clean-room

| Finding                                                                  | Severity      | Treatment                                                                                                                                                                                  |
| ------------------------------------------------------------------------ | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Topological sort derived from DFS back-edge detection                    | PASS          | Cited [Topological sorting — DFS](https://en.wikipedia.org/wiki/Topological_sorting#Depth-first_search) in `plugincollection.ts` / `contextplugincollection.ts`. No ReferenceEditor source citations. |
| Uses `EditorCloneError`, not `Reference EditorError`                                | PASS          | All typed errors in core use `@editor-clone/utils` `EditorCloneError`.                                                                                                                           |
| No `data-editor-*` attributes introduced                                    | PASS          | Core has zero DOM surface.                                                                                                                                                                 |
| No new runtime dependencies                                              | PASS          | Depends only on workspace `@editor-clone/utils` + `@editor-clone/engine`.                                                                                                                        |
| `pnpm ci:similarity-check` not re-run locally (`ReferenceEditor_CORPUS_PATH` unset) | DEFERRED (CI) | Same posture as P0-S06–S08; core algorithms are standard graph sort + config merge, not Tier B.                                                                                            |
| `ContextPluginCollection` not exported publicly                          | NIT           | api-extractor `ae-forgotten-export` warning only; collection is accessed via `context.plugins`. Export can be added if integrators need typing in P0-S14.                                  |

---

## DEFERRED items (explicit)

| Item                                                    | Reason                                                |
| ------------------------------------------------------- | ----------------------------------------------------- |
| `Editor.focus()`, `EditorUI`, `static create()` on base | P0-S12 `ClassicEditor` slice                          |
| `change:attribute:*` → command refresh                  | P0-S11 `BoldEditing` (collapsed selection attributes) |
| View `KeyObserver` → `editor.keystrokes.press()` glue   | P0-S12 Typing + ClassicEditor                         |
| `core:*` entries in `utils` `ERROR_MAP`                 | Non-blocking; ids are stable fallback strings         |
| Export `ContextPluginCollection` type                   | Optional ergonomics; no functional gap                |

---

## One-line summary

**P0-S09 ships the headless editor façade — lifecycle, plugin/command collections, config, keystroke dispatch, and shared `Context` — with 22 new core tests atop the r2-clean engine stack; all six gates green.**
