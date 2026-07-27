<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/core` — Per-file audit

_Generated: 2026-06-21 — manual deep-read by reviewer_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Do not cite from `specs/`.

## Headline

`docs/audit/spec-vs-implementation.md` density tier: **🟧** (1,369 src LOC, 45 tests, test:src 0.69). After deep-read: confirmed **🟧 — solid base with one architectural debt**. Editor lifecycle, plugin DAG resolution, command refresh, and Config sanitization are all real. The "Class A debt" is that the controller types (`DataController`, `EditingController`, `CompositionGuardError`) are reached out to from `@editor-clone/engine` rather than defined here — package boundary is slightly inverted compared with conventional layering.

## File-by-file inventory

| File                         | LOC | Purpose                                                                                                                                                                                                                                                                                                              |
| ---------------------------- | --: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                   |  39 | Public exports (Plugin/Command/Editor/Context/EditingKeystrokeHandler + locale + diagnostic types)                                                                                                                                                                                                                   |
| `editor.ts`                  | 215 | `Editor` abstract: model/conversion/data/editing controllers; lifecycle `constructed → initializing → ready → destroyed`; `_bootstrap` orders plugins.init → bindCommandRefresh → data.init → editing.init → plugins.afterInit; rollback on failure; **commands refresh coalesced to one microtask per model batch** |
| `plugin.ts`                  |  41 | `Plugin` abstract: `pluginName`, `requires`, `init`/`afterInit`/`destroy` hooks                                                                                                                                                                                                                                      |
| `plugincollection.ts`        | 134 | DAG resolver: DFS topological sort + cycle detection + duplicate-name guard; instantiation order = init order = reverse destroy order                                                                                                                                                                                |
| `command.ts`                 |  70 | `Command` abstract: `_checkEnabled`, `_getValue`, **`forceDisabled(id)`** stackable channel, `refresh()` recomputes observable state                                                                                                                                                                                 |
| `commandcollection.ts`       |  44 | Named registry; `execute()` refreshes then checks `isEnabled` before invoking                                                                                                                                                                                                                                        |
| `config.ts`                  | 197 | Deep-merge/deep-clone/deep-freeze; dotted-path get/set; **proto-pollution guards** (rejects `__proto__/constructor/prototype` keys); `freeze()` snapshot memoized                                                                                                                                                    |
| `editingkeystrokehandler.ts` |  55 | Extends `utils/KeystrokeHandler`; accepts callback OR `{commandName, args}` definition; bound commands respect `isEnabled`                                                                                                                                                                                           |
| `context.ts`                 |  42 | Shared `Context` for multi-editor services; mirrors `Editor` lifecycle for `ContextPlugin`                                                                                                                                                                                                                           |
| `contextplugin.ts`           |   — | (not deep-read) Plugin variant scoped to Context                                                                                                                                                                                                                                                                     |
| `contextplugincollection.ts` |   — | (not deep-read) Mirror of `PluginCollection` for Context                                                                                                                                                                                                                                                             |
| `locale/languageconfig.ts`   |   — | `DEFAULT_LOCALE_OPTIONS`, `normalizeLanguageConfig`, `languageDirectionFor`                                                                                                                                                                                                                                          |
| `locale/index.ts`            |   — | Re-export                                                                                                                                                                                                                                                                                                            |
| `error/diagnostics.ts`       |   — | Sanitization helpers for diagnostic payloads (used by `@editor-clone/diagnostics`)                                                                                                                                                                                                                                      |
| `error/index.ts`             |   — | Re-export                                                                                                                                                                                                                                                                                                            |

## What's real vs my checklist (`core` row in main audit)

| Sub-feature     | Status | Notes                                                                                                                       |
| --------------- | ------ | --------------------------------------------------------------------------------------------------------------------------- |
| Editor base     | ✅     | Abstract; concrete `ClassicEditor` extends in its own package                                                               |
| Plugin protocol | ✅     | `requires` for DAG; cycle / duplicate / missing-name diagnostics use `EditorCloneError` ids                                    |
| Command base    | ✅     | Observable; `forceDisabled` channel model is a ReferenceEditor-doctrine idiom and is implemented                                       |
| Keystrokes      | ✅     | `EditingKeystrokeHandler` with command bindings; IME-composition guard inherited from base                                  |
| Config          | ✅     | Deep-merge defaults + frozen runtime view + proto-pollution safety; **stronger than I expected** for a "foundation" package |

## Bonus / non-obvious correctness

- `_bindCommandRefresh()` listens to `change:data` / `change:range` / `change:attribute`, **coalesces to a single microtask** to avoid quadratic refresh storms during multi-step model batches.
- `_bootstrap` failure path calls `destroy()` to roll back partial state. This is the kind of detail that production editors often skip — present here.
- Config `assertSafeConfigKey` defends against `__proto__/constructor/prototype` keys; nested objects validated recursively. Solid hygiene.
- `CommandCollection.execute()` re-runs `command.refresh()` before checking `isEnabled` — covers the case where selection moved between the last refresh batch and the dispatch.

## Real gaps

1. **`controller` namespace is imported from `@editor-clone/engine`** rather than being defined in `core`. So `Editor.data: controller.DataController` and `Editor.editing: controller.EditingController` create a dependency cycle direction: typically `core` would own the abstraction and `engine` would implement; here `engine` owns both abstract + concrete. This bleeds engine knowledge into the editor's public type surface. Tracked as engine-policy debt; not breaking.
2. **No `EditorWithUI` / `EditorWithReadOnly` mixin** — `readOnly` config is reserved (line 64) but not enforced anywhere in `Editor`. Each command currently does its own check.
3. **No editor `setData`/`getData` lifecycle guards** — calling `getData()` on a destroyed editor would throw obscurely.
4. **`Context` does not expose lifecycle events** beyond a single `ready` fire — no `destroy` event, so plugins observing context-shared services can't react.

## Test coverage (45 cases)

| File                              |   Cases | Covers                                       |
| --------------------------------- | ------: | -------------------------------------------- |
| `editor.test.ts`                  | (mixed) | Lifecycle, plugin ordering, destroy rollback |
| `plugincollection.test.ts`        |         | DAG, cycles, duplicates, missing names       |
| `commandcollection.test.ts`       |         | execute / has / duplicate-add                |
| `command.test.ts`                 |         | refresh / forceDisabled channels / value     |
| `config.test.ts`                  |         | Deep-merge, freeze, proto-pollution rejects  |
| `editingkeystrokehandler.test.ts` |         | Both callback and command-definition forms   |
| `context.test.ts`                 |         | Context lifecycle                            |
| `locale.test.ts`                  |         | language config normalization                |
| `p0-s09-r2-regression.test.ts`    |         | Regression bundle                            |

Gap: no test for `_commandRefreshScheduled` microtask coalescing — invariant exists in code but isn't asserted.

## Verdict

**Solid 🟧.** No need to elevate to a P24 hardening slice. One ADR-worthy decision: re-home the controller types from `engine` to `core` (or carve out a `core-types` micro-package) so the dependency direction matches the conceptual layering.
