# Phase 0 — Walking Skeleton (full slice prompts)

**Version**: 1.0.0
**Status**: Ready to execute. Each slice's "The Prompt" section can be copy-pasted into an AI agent verbatim.

**Goal of this phase**: Build the minimum end-to-end editor that exercises every architectural layer. After Phase 0 completes, the editor can render a paragraph, accept typed text, toggle Bold via a toolbar button, and round-trip through HTML I/O. The "shape" of every later feature is locked in.

**Estimated effort**: 4-6 weeks (1 senior engineer with AI assist) or 8-12 weeks (1 engineer solo).

**Slice gates (every slice must pass)** — run all of these before claiming completion; `test:browser` passes or cleanly skips when Chromium is not installed:

```bash
pnpm typecheck
pnpm test
pnpm test:ime
pnpm test:fixtures
pnpm test:regression
pnpm build
pnpm ci:licenses
pnpm -w run ci:api-extractor
pnpm test:browser        # Gate 7 — browser smoke (P0-S12+)
```

---

## Slice index (14 slices)

- [P0-S01 — Monorepo & toolchain bootstrap](#p0-s01)
- [P0-S02 — `@editor-clone/utils` foundation](#p0-s02)
- [P0-S03 — `@editor-clone/engine` Model layer skeleton](#p0-s03)
- [P0-S04 — `@editor-clone/engine` Operation algebra (lock the wire format)](#p0-s04)
- [P0-S04b — `@editor-clone/engine` Minimum-viable OT transform matrix (6 core cells; freeze `transform()` signature) ⭐ NEW](#p0-s04b)
- [P0-S05 — `@editor-clone/engine` Differ + History](#p0-s05)
- [P0-S06 — `@editor-clone/engine` View layer + DomConverter + Renderer + Composition/Touch/MobileSelection observers (mandatory)](#p0-s06)
- [P0-S07 — `@editor-clone/engine` Conversion (upcast + downcast)](#p0-s07)
- [P0-S08 — `@editor-clone/engine` DataController + EditingController + HtmlDataProcessor](#p0-s08)
- [P0-S09 — `@editor-clone/core` (Editor + Plugin + Command)](#p0-s09)
- [P0-S10 — `@editor-clone/ui` (View + Template + Button + Toolbar + ComponentFactory)](#p0-s10)
- [P0-S11 — `@editor-clone/paragraph` + `@editor-clone/basic-styles` (Bold)](#p0-s11)
- [P0-S12 — Typing + Undo + ClassicEditor + first integration demo + two-`EditorState` merge demo + IME corpus](#p0-s12)

---

<a id="p0-s01"></a>

## Slice P0-S01: Monorepo & toolchain bootstrap

### Pre-conditions

- [ ] `docs/legal/LICENSE-POLICY.md` exists and is read
- [ ] `docs/architecture/Editor-Clone-Architecture.md` exists and is read
- [ ] `docs/prompts/PROMPT-MANUAL.md` exists and is read

### Goals

1. Stand up the pnpm + Turborepo workspace with TypeScript 5 strict, Vitest, Playwright (Apache-2.0), Changesets, and the two compliance gates already wired in CI.
2. Establish the package skeleton (empty `packages/utils/`, `packages/core/`, `packages/engine/`, `packages/ui/`) with consistent `package.json`, `tsconfig.json`, `tsup.config.ts`, and `vitest.config.ts`.

### Files this slice MAY create or modify

- Root: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `.prettierrc`, `.editorconfig`, `.gitignore`, `.gitattributes`, `.changeset/config.json`, `.npmrc`
- `tools/check-whitelist.mjs`, `tools/parse-jscpd-report.mjs`, `tools/render-compliance-banner.mjs`
- `.github/workflows/compliance.yml`, `.github/workflows/test.yml`, `.github/workflows/release.yml`, `.github/pull_request_template.md`
- `packages/utils/package.json` and skeleton files; same for `core`, `engine`, `ui` (each contains an `src/index.ts` exporting nothing yet, plus tsconfig, tsup config, vitest config)
- `eslint.config.js` (flat config) and a custom rule `tools/eslint-rules/no-internal-imports.cjs`
- `apps/playground/` Vite project with an empty `index.html`

### Files this slice MUST NOT touch

- Anything outside the paths above.

### New dependencies this slice MAY add

- devDependencies only, all already in `LICENSE-POLICY.md` §4.5 / §4.6
- `typescript@^5.4`, `tsup@^8`, `vite@^5`, `turbo@^2`, `vitest@^2`, `@vitest/coverage-v8@^2`, `playwright@^1.47`, `@playwright/test@^1.47`, `happy-dom@^15`, `@changesets/cli@^2`, `@microsoft/api-extractor@^7`, `eslint@^9`, `@typescript-eslint/parser@^8`, `@typescript-eslint/eslint-plugin@^8`, `prettier@^3`, `jscpd@^4`, `license-checker-rseidelsohn@^6`

### Acceptance Criteria

1. `pnpm install` succeeds from a clean clone
2. `pnpm typecheck` passes (no errors; all `index.ts` empty)
3. `pnpm test` runs and passes zero tests (no failures)
4. `pnpm ci:licenses` runs and passes (no banned licenses)
5. `pnpm ci:similarity-check` runs (warns about no corpus, exits 0)
6. `pnpm build` produces empty but valid `dist/` for each package
7. The GitHub Actions workflows lint cleanly with `actionlint`
8. Running `git log` shows one well-formed Conventional Commit message
9. Every new file (except generated `dist/` and `pnpm-lock.yaml`) starts with `// SPDX-License-Identifier: MIT` or its YAML/JSON equivalent (in JSON files it's an optional sibling key `"license": "MIT"` already in package.json)

### The Prompt

> {COMPLIANCE PREAMBLE — paste the full text from `docs/prompts/PROMPT-MANUAL.md` §5.1 here}
>
> You are a senior TypeScript engineer setting up a brand-new monorepo for a clean-room rich-text editor project.
>
> **Slice goal**: Bootstrap the workspace per `docs/architecture/Editor-Clone-Architecture.md` Chapter 2 and Chapter 9, and wire the two compliance gates from `docs/legal/LICENSE-POLICY.md` Sections 6.1 and 6.2.
>
> **Architectural constraints**:
>
> - pnpm workspaces, Turborepo, TypeScript 5.4+ with strict + `verbatimModuleSyntax` + `moduleResolution: "bundler"` + `noUncheckedIndexedAccess`.
> - Each package has identical structure (see Ch. 9.1); use a generator script or a per-package template you create at `tools/create-package.mjs`.
> - Four initial packages (all empty stubs): `@editor-clone/utils`, `@editor-clone/core`, `@editor-clone/engine`, `@editor-clone/ui`.
> - The ESLint custom rule `no-internal-imports` enforces the dependency graph from Ch. 2.3 (parse `tools/dependency-rules.json`).
> - Every `package.json` has `"license": "MIT"`, `"publishConfig": { "access": "public", "provenance": true }`.
> - Every TS source file starts with `// SPDX-License-Identifier: MIT`.
> - `pnpm ci:licenses` shells out to `license-checker-rseidelsohn` with the exact flags from `LICENSE-POLICY.md` §6.1.
> - `pnpm ci:similarity-check` invokes the script from §6.2; if `ReferenceEditor_CORPUS_PATH` env var is unset, exit 0 with a warning.
> - The `tools/check-whitelist.mjs` script parses `docs/legal/LICENSE-POLICY.md`'s Section 4 tables (using a YAML mirror file you create at `docs/legal/ALLOWED-DEPENDENCIES.yaml` to make parsing trivial) and verifies every direct + transitive dep is whitelisted.
>
> **Edge cases / requirements**:
>
> - Node engine: `>=22.0.0` in every package.json.
> - Use `packageManager` field in root package.json: `"packageManager": "pnpm@9.x"`.
> - `.gitattributes` configures `* text=auto eol=lf`.
> - `apps/playground/` is a Vite project pointing at `src/main.ts` that simply renders "Hello, Editor Clone" — used to verify the dev pipeline works.
> - GitHub Actions workflow caches pnpm store and the `node_modules` for speed.
>
> **Out of scope**:
>
> - No real engine code; all packages stay empty.
> - No actual editor feature.
> - No demo of an editor — just a "hello" page.
>
> **Validation**:
> Run these and paste their literal output before claiming completion:
>
> 1. `pnpm install`
> 2. `pnpm typecheck`
> 3. `pnpm test`
> 4. `pnpm ci:licenses`
> 5. `pnpm ci:similarity-check`
> 6. `pnpm build`
> 7. `pnpm --filter @editor-clone-app/playground dev` (start, then immediately ^C; just verify it starts without error)
> 8. `npx -y actionlint .github/workflows/*.yml`

### Verification Commands (full gate set per PROMPT-MANUAL.md §4 + §7.1; stubbed scripts that pre-date their real infra exit 0)

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm test:fixtures              # Gate 4 (stub at P0-S01)
pnpm test:schema-regression     # Gate 3 (stub at P0-S01)
pnpm test:regression            # Gate 5 (stub at P0-S01)
pnpm test:ime                   # Gate 6 (stub at P0-S01; real from P0-S06)
pnpm ci:licenses                # Gate 1
pnpm ci:similarity-check        # Gate 2
pnpm ci:api-extractor           # Public API lock
pnpm test:browser               # Gate 7 — browser smoke (pass or skip if Chromium missing)
pnpm build
npx -y actionlint .github/workflows/*.yml
```

---

<a id="p0-s02"></a>

## Slice P0-S02: `@editor-clone/utils` foundation

### Pre-conditions

- [ ] P0-S01 merged

### Goals

1. Implement the cross-cutting utility primitives that the entire codebase depends on: `Emitter`, `Observable`, `Locale`, `KeystrokeHandler`, `FocusTracker`, `FocusCycler`, `mix`, `priorities`, `Reference EditorError` (renamed `EditorCloneError`), and minimal helpers (`uid`, `toMap`, `toArray`, `delay`, `parseKeystroke`, `getEnvKeystroke`).
2. 100% unit test coverage for this package.

### Files this slice MAY create or modify

- `packages/utils/src/emitter.ts`, `observable.ts`, `locale.ts`, `keystrokehandler.ts`, `focustracker.ts`, `focuscycler.ts`, `mix.ts`, `priorities.ts`, `editorerror.ts`, `uid.ts`, `tomap.ts`, `toarray.ts`, `delay.ts`, `keyboard.ts`, `index.ts`
- `packages/utils/tests/**/*.test.ts`
- `packages/utils/api-extractor.json`, `packages/utils/etc/utils.api.md` (generated initial snapshot)

### Files this slice MUST NOT touch

- Any file outside `packages/utils/`
- The root toolchain files

### New dependencies this slice MAY add

- Runtime: `lodash-es@^4` (only the few helpers we genuinely need: `cloneDeepWith` for `Observable`'s internal copy), `fast-deep-equal@^3`
- All are in `LICENSE-POLICY.md` §4.1.

### Spec reference

`specs/phase-0/utils.md` — Author this spec before prompting. Spec includes API signatures, behavior of each helper, and edge cases (e.g., `Emitter.fire()` propagation order, `Observable` two-way binding semantics, `KeystrokeHandler` Cmd-vs-Ctrl mapping per OS).

### Acceptance Criteria

1. `pnpm typecheck --filter @editor-clone/utils` passes
2. `pnpm test --filter @editor-clone/utils` — 100% statement coverage, all green
3. `pnpm build --filter @editor-clone/utils` produces ESM + CJS + `.d.ts`
4. `pnpm ci:api-extractor` writes `etc/utils.api.md`; commit it
5. `pnpm ci:licenses` passes
6. The package's `index.ts` re-exports every public symbol named in the spec; no private symbols leak

### The Prompt

> {COMPLIANCE PREAMBLE}
>
> You are implementing the `@editor-clone/utils` package, the foundation for the entire Editor Clone codebase. Read `docs/architecture/Editor-Clone-Architecture.md` Chapter 2 (esp. §2.4) and Chapter 5 (esp. §5.5 for FocusTracker context). Read `specs/phase-0/utils.md`.
>
> **What to build**:
>
> 1. `Emitter` — event emitter with `on`, `off`, `once`, `listenTo`, `stopListening`, `fire`, `delegate`, `stopDelegating`. Events have a `name` (string, supports namespaces with `:`), a `source`, and a `path` of delegators. Listeners may be assigned a priority (`priorities` module: `highest`, `high`, `normal`, `low`, `lowest`). Listeners receive a `stop()` callback to halt propagation.
> 2. `Observable` — extends Emitter. Adds `set(name, value)` / `set(properties)`, `bind(name).to(other, otherName, transform?)`, `unbind(...names)`, `decorate(methodName)` (wraps a method so `fire(methodName)` runs before/after), and `_isChange:<name>` event. Properties are reactive.
> 3. `mix(target, mixin)` — copies mixin's prototype properties to `target.prototype` without overwriting.
> 4. `Locale` — holds a `uiLanguage`, `contentLanguage`, `uiLanguageDirection` (`ltr|rtl`), and provides `t(messageOrTemplate, values?)` which interpolates `%0`, `%1`, ... into the template. Translations are loaded from a `TranslationsMap` passed to the constructor; missing translations fall back to the source string.
> 5. `KeystrokeHandler` — tracks key combinations. `set('Ctrl+B', callback, options?)`. On macOS, `Ctrl` automatically maps to `Cmd` unless the binding uses `Ctrl!` (the exclamation suppresses remapping). Supports `press(domEvent)` which decides whether a callback fires and whether to `preventDefault`.
> 6. `FocusTracker` — Observable. `add(element)`, `remove(element)`, observable `isFocused` and `focusedElement`. Subscribes to focus/blur capture-phase events.
> 7. `FocusCycler` — manages cyclic Tab navigation across a set of focusable elements provided by a `FocusableViews` collection.
> 8. `EditorCloneError` (named distinctly from Reference Editor's error to avoid any naming overlap, despite the namespace prefix) — extends `Error`, takes `(messageId: string, context?: object)`. Messages are looked up in a manually-curated map in `errormap.ts`; if missing, fall back to the messageId itself. Production builds may opt to strip messages for size.
> 9. Helpers: `uid()` (collision-resistant 11-char string), `toMap(input)` (accepts Map, object, or iterable of [k,v]), `toArray(input)` (accepts iterable or single item), `delay(ms): Promise<void>`, `parseKeystroke(string): number[]`, `getEnvKeystroke(string): string` (returns the macOS-translated form for display).
>
> **Constraints**:
>
> - All types are public except for clearly internal helpers (prefix with `_`).
> - No DOM access except where unavoidable (FocusTracker); use `happy-dom` for tests of DOM-touching code.
> - No external dependencies beyond `lodash-es` (for `cloneDeepWith` in Observable property copy) and `fast-deep-equal`.
> - Every file: `// SPDX-License-Identifier: MIT` header.
> - `index.ts` re-exports every public type.
>
> **Edge cases**:
>
> - Emitter: removing a listener during `fire` must not throw and must skip that listener in the current fire only.
> - Observable: binding cycles (`a.bind(...).to(b, ...)` and `b.bind(...).to(a, ...)`) must not infinite-loop; the propagation mechanism deduplicates by source.
> - KeystrokeHandler: pressing a non-bound key must not `preventDefault`.
> - FocusTracker: an element that's removed from DOM must be cleaned up.
>
> **Out of scope**: No editor logic; this is pure foundation.
>
> **Validation**: Run and paste output:
>
> ```bash
> pnpm typecheck --filter @editor-clone/utils
> pnpm test --filter @editor-clone/utils --coverage
> pnpm build --filter @editor-clone/utils
> pnpm ci:licenses
> pnpm ci:api-extractor
> ```

### Verification Commands (full gate set per PROMPT-MANUAL.md §4 + §7.1)

```bash
pnpm typecheck --filter @editor-clone/utils
pnpm test --filter @editor-clone/utils --coverage
pnpm test:fixtures              # Gate 4 (stub at this stage)
pnpm test:schema-regression     # Gate 3 (stub at this stage)
pnpm test:regression            # Gate 5 (stub at this stage)
pnpm test:ime                   # Gate 6 (stub at this stage)
pnpm ci:licenses                # Gate 1
pnpm ci:similarity-check        # Gate 2
pnpm ci:api-extractor           # Public API lock
pnpm test:browser               # Gate 7 — browser smoke (P0-S12+; pass or skip)
pnpm build --filter @editor-clone/utils
```

---

<a id="p0-s03"></a>

## Slice P0-S03: `@editor-clone/engine` Model layer skeleton

### Pre-conditions

- [ ] P0-S01, P0-S02 merged

### Goals

1. Implement the Model layer: `Node`, `Element`, `Text`, `TextProxy`, `RootElement`, `Position`, `Range`, `LiveRange`, `Document`, `DocumentFragment`, `Selection`, `DocumentSelection`, `Marker`, `MarkerCollection`, `Schema`, `Writer`.
2. Document mutations only happen through `Document.change(callback)` → `Writer` → Operations. Operations themselves are introduced in P0-S04; here, `Writer` calls stub Operations and the actual mutation goes through `Element._insertChild` / `_removeChildren` etc.

### Files this slice MAY create or modify

- `packages/engine/src/model/node.ts`, `element.ts`, `text.ts`, `textproxy.ts`, `rootelement.ts`, `position.ts`, `range.ts`, `liverange.ts`, `document.ts`, `documentfragment.ts`, `selection.ts`, `documentselection.ts`, `marker.ts`, `markercollection.ts`, `schema.ts`, `writer.ts`
- `packages/engine/src/model/index.ts` and the package's top-level `index.ts` (re-export the model namespace)
- `packages/engine/tests/model/**/*.test.ts`
- `packages/engine/etc/engine.api.md` (generated)

### Files this slice MUST NOT touch

- Any file outside `packages/engine/src/model/` (and its tests)
- `packages/utils/`
- `packages/core/`, `packages/ui/`

### New dependencies this slice MAY add

- None; depends only on `@editor-clone/utils`.

### Spec reference

`specs/phase-0/model.md` — Detailed API signatures, invariants, and 30+ I/O examples.

### Acceptance Criteria

1. `pnpm typecheck --filter @editor-clone/engine` passes
2. `pnpm test --filter @editor-clone/engine` — coverage > 95%, all green
3. Property test: random sequences of Writer mutations produce a Document whose JSON serialization round-trips via `Document.toJSON()` / `Document.fromJSON()`
4. `pnpm ci:licenses`, `pnpm ci:similarity-check`, `pnpm ci:api-extractor` all pass
5. `index.ts` of `@editor-clone/engine` exports the model namespace: `export * as model from './model/index.ts'`

### The Prompt

> {COMPLIANCE PREAMBLE}
>
> You are implementing the Model layer of the editing engine. Read `docs/architecture/Editor-Clone-Architecture.md` Chapter 3 in full (especially §3.2 and §3.3, but defer the actual Operation implementations to slice P0-S04). Read `specs/phase-0/model.md`.
>
> **What to build** (refer to architecture Ch. 3.2.1 for type sketches):
>
> 1. `Node` (abstract) — common base for `Element` and `Text`. Holds parent pointer, lazy index, attribute map. Methods: `getAttribute`, `hasAttribute`, `getAttributes`, `getPath()` (path of offsets from root), `getCommonAncestor(other)`, `isAttached()` (is in the document tree, not detached).
> 2. `Text` — immutable. `data: string`. Splitting (for inline attribute changes) happens via OPERATIONS, not by mutating `Text.data`. Provide `Text._clone()` for ops.
> 3. `TextProxy` — a view over a substring of a Text node, with `textNode`, `offsetInText`, `data`, `offsetSize`. Acts like a `Text` for most read APIs.
> 4. `Element` — has `name: string`, internal `_children: Node[]`, `_attrs: Map<string, unknown>`. Mutation methods are underscore-prefixed (internal): `_insertChild(index, items)`, `_removeChildren(index, howMany)`. Read APIs: `childCount`, `getChild`, `getChildIndex`, `getChildren()`, `getChildAtOffset()`, `offsetToIndex`, `maxOffset`, `isEmpty`.
> 5. `RootElement extends Element` — has `rootName: string`. The Document holds a Map of roots.
> 6. `DocumentFragment` — like RootElement but not attached to a Document. Used as the model representation of clipboard content.
> 7. `Position` — `root: RootElement | DocumentFragment`, `path: readonly number[]`, `stickiness: 'toNone' | 'toNext' | 'toPrevious'`. Methods: `isEqual`, `isBefore`, `isAfter`, `isTouching`, `getShiftedBy`, `getLastMatchingPosition`, `compareWith`, `parent`, `nodeBefore`, `nodeAfter`, `textNode`, `offset`, `index`.
> 8. `Range` — `start: Position`, `end: Position`. Methods: `isCollapsed`, `isFlat`, `containsRange`, `containsPosition`, `getIntersection`, `getMinimalFlatRanges`, `getWalker(opts?)`. Range walking yields `{type: 'elementStart'|'elementEnd'|'text', item, previousPosition, nextPosition, length}`.
> 9. `LiveRange extends Range` — emits `change:range` when transformed by a document change. Auto-detaches when its parent becomes detached.
> 10. `Document` — owns roots, selection, markers, version (starts at 0), schema, history (stub). Methods: `createRoot(rootName, elementName='$root')`, `getRoot(name)`, `getRootNames()`, `change(callback)`, `enqueueChange(callback)`, `registerPostFixer(callback)`, `toJSON()`.
> 11. `Selection` — owns one or more LiveRanges. Methods: `getFirstPosition`, `getLastPosition`, `setTo(args)`, `setFocus(position)`, `containsEntireContent(element?)`, `getSelectedElement()`, `getSelectedBlocks()`, attribute APIs (`getAttribute`, `setAttribute` via writer, `getAttributes`).
> 12. `DocumentSelection extends Selection` — special instance attached to Document; its ranges transform with each Operation automatically; supports "gravity" override (used by Italic/Bold when cursor is at attribute boundary).
> 13. `Marker` — wraps a LiveRange with a name, `affectsData`, `managedUsingOperations`. Belongs to a MarkerCollection.
> 14. `MarkerCollection` — emits `update:<name>` events. `get(name)`, `getAll()`, `has(name)`, `_set(name, range, ...)`, `_remove(name)`.
> 15. `Schema` — `register(name, definition)`, `extend(name, definition)`, `getDefinition(elementOrName)`, `getDefinitions()`, `isRegistered(name)`, `isBlock`, `isInline`, `isLimit`, `isObject`, `isSelectable`, `isContent`, `checkChild(parentOrPath, child)`, `checkAttribute(contextOrItem, attributeName)`, `addChildCheck(callback)`, `addAttributeCheck(callback)`, `getLimitElement(rangeOrPos)`, `getValidRanges(rangesIn, attributeName)`. Built-in "$" definitions: `$root`, `$container`, `$block`, `$blockObject`, `$inlineObject`, `$text`, `$marker`, `$clipboardHolder`, `$documentFragment`.
> 16. `Writer` — exposed only inside `Document.change` callbacks. Methods: `createElement`, `createText`, `cloneElement`, `insertElement`, `insertText`, `append`, `appendText`, `insert`, `move`, `remove`, `rename`, `setAttribute`, `removeAttribute`, `clearAttributes`, `setSelection`, `setSelectionFocus`, `setSelectionAttribute`, `removeSelectionAttribute`, `overrideSelectionGravity`, `restoreSelectionGravity`, `addMarker`, `updateMarker`, `removeMarker`, `setMarkerProperty`, `createPositionAt`, `createPositionAfter`, `createPositionBefore`, `createRange`, `createRangeIn`, `createRangeOn`, `split`, `merge`.
>
> NOTE: Writer methods that need operations (insert/move/remove/setAttribute/rename/split/merge) should call STUB functions named `enqueueOperation(opSpec)` that for now just perform the mutation directly. Slice P0-S04 will replace these stubs with real Operation classes.
>
> **Constraints**:
>
> - The `change()` callback is synchronous. If the callback itself calls `change()`, it joins the current batch.
> - Post-fixers run after the user callback returns; they may call writer methods. Post-fixer order: registration order. Loop until no post-fixer reports a change.
> - All mutating APIs go through Writer; no other class exposes mutation.
> - Selection auto-updates: when a range start/end becomes invalid (parent removed), it transforms to the nearest valid position.
> - Schema check failures in development mode: `throw new EditorCloneError(...)`. In production (NODE_ENV=production): log and no-op.
>
> **Out of scope**:
>
> - Real Operation classes (P0-S04)
> - Differ (P0-S05)
> - View / DOM (P0-S06+)
>
> **Validation**:
>
> ```bash
> pnpm typecheck --filter @editor-clone/engine
> pnpm test --filter @editor-clone/engine --coverage
> pnpm build --filter @editor-clone/engine
> pnpm ci:licenses
> pnpm ci:similarity-check
> pnpm ci:api-extractor
> ```

### Verification Commands (full gate set per PROMPT-MANUAL.md §4 + §7.1)

```bash
pnpm typecheck --filter @editor-clone/engine
pnpm test --filter @editor-clone/engine --coverage
pnpm test:fixtures              # Gate 4 (stub at this stage)
pnpm test:schema-regression     # Gate 3 (stub at this stage)
pnpm test:regression            # Gate 5 (stub at this stage)
pnpm test:ime                   # Gate 6 (stub at this stage; real from P0-S06)
pnpm ci:licenses                # Gate 1
pnpm ci:similarity-check        # Gate 2
pnpm ci:api-extractor           # Public API lock
pnpm test:browser               # Gate 7 — browser smoke (P0-S12+; pass or skip)
pnpm build --filter @editor-clone/engine
```

---

<a id="p0-s04"></a>

## Slice P0-S04: `@editor-clone/engine` Operation algebra

### Pre-conditions

- [ ] P0-S03 merged

### Goals

1. Replace the Writer's `enqueueOperation` stubs with real, executable, OT-ready Operation classes.
2. Implement the 11 Operation classes (Insert, Remove, Reinsert, Move, Attribute, Rename, Split, Merge, Marker, RootAttribute, NoOperation) and `DetachOperation`.
3. Implement `Operation.getReversed()` for every type (foundation for undo).
4. Lay the foundation (NOT the full matrix) for `transform(a, b, ctx)` — implement it as a placeholder that handles only the "no conflict" cases. The full 121-cell OT matrix is Phase 13 work.

### Files this slice MAY create or modify

- `packages/engine/src/model/operation/operation.ts` (abstract base)
- `packages/engine/src/model/operation/{insert,remove,reinsert,move,attribute,rename,split,merge,marker,rootattribute,detach,nooperation}operation.ts`
- `packages/engine/src/model/operation/transform.ts` (placeholder with no-conflict pass-through)
- `packages/engine/src/model/operation/operationfactory.ts`
- `packages/engine/src/model/writer.ts` (modify: replace stub calls with operation construction + execution)
- `packages/engine/tests/model/operation/**/*.test.ts`
- `packages/engine/etc/engine.api.md` (regenerated)

### Files this slice MUST NOT touch

- Any file outside `packages/engine/`
- `packages/engine/src/view/`, `packages/engine/src/conversion/`, `packages/engine/src/controller/` (do not exist yet anyway)

### New dependencies this slice MAY add

- None.

### Spec reference

`specs/phase-0/operations.md` — Includes a table of every operation's pre/post conditions, the JSON serialization shape, and `getReversed` for each.

### Acceptance Criteria

1. All P0-S03 tests still pass (Writer's behavior is identical from outside)
2. New tests cover every operation type's `_execute`, `getReversed`, and `clone`
3. Property test: a random sequence of operations applied then reversed (in reverse order) returns the document to its original JSON
4. Operations serialize and deserialize losslessly via `Operation.toJSON()` / `OperationFactory.fromJSON()`
5. `pnpm ci:similarity-check` reports < 5% similarity (the operation algebra is well-documented in academic literature; we must derive it from there, NOT from ReferenceEditor)

### The Prompt

> {COMPLIANCE PREAMBLE}
>
> You are implementing the Operation algebra of the editing engine. Read `docs/architecture/Editor-Clone-Architecture.md` §3.3 and §3.4. Read `specs/phase-0/operations.md`.
>
> **IMPORTANT IP NOTE**: Operation-based editing and OT are well-studied in academic literature dating back to Ellis & Gibbs (1989) and the Jupiter system. Your sources for this slice are the architecture doc and the cited papers, NOT any existing implementation. If you recognize an operation signature from another editor's source, derive it independently from the spec.
>
> **What to build** (every Operation class extends `Operation` abstract):
>
> 1. `Operation` (abstract): `baseVersion`, `type: string` (readonly), `isDocumentOperation: boolean`, `_execute(): void`, `getReversed(): Operation`, `clone(): Operation`, `toJSON(): SerializedOperation`. Static `fromJSON(json, doc): Operation` dispatches by `type`.
> 2. `InsertOperation`: `position: Position`, `nodes: NodeList | Element[] | Text[]`, `shouldReceiveAttributes: boolean`. `_execute` inserts nodes at position. `getReversed` returns a `RemoveOperation` for the inserted range.
> 3. `RemoveOperation`: `sourcePosition: Position`, `howMany: number`, `targetPosition: Position` (always points into the document's `$graveyard` root). `_execute` performs a Move from source to graveyard. `getReversed` returns a `ReinsertOperation`.
> 4. `ReinsertOperation extends MoveOperation`: same shape as Move but with `type: 'reinsert'`. Used to restore from graveyard.
> 5. `MoveOperation`: `sourcePosition`, `howMany`, `targetPosition`. `_execute` removes from source and inserts at target. `getReversed` returns the inverse move.
> 6. `AttributeOperation`: `range: Range`, `key: string`, `oldValue: unknown`, `newValue: unknown`. `_execute` walks the range and sets/unsets the attribute on each node. `getReversed` swaps `oldValue` and `newValue`.
> 7. `RenameOperation`: `position: Position` (points before the element to rename), `oldName: string`, `newName: string`. `_execute` swaps the name. `getReversed` swaps.
> 8. `SplitOperation`: `splitPosition: Position`, `howMany` (children to move to the new element), `insertionPosition: Position` (where the new sibling appears), `graveyardPosition?: Position` (only set when reverting a merge; references the graveyard element to reinsert). `_execute` splits the element. `getReversed` returns a `MergeOperation`.
> 9. `MergeOperation`: `sourcePosition: Position` (start of the second element), `howMany`, `targetPosition: Position` (end of the first), `deletionPosition: Position` (where the now-empty source element will live until removal — typically just the same position), `graveyardPosition: Position` (where to send the emptied element). `_execute` performs the merge. `getReversed` returns a `SplitOperation`.
> 10. `MarkerOperation`: `name: string`, `oldRange: Range | null`, `newRange: Range | null`, `affectsData: boolean`, `markers: MarkerCollection` (a runtime reference, not serialized). `_execute` updates the marker. `getReversed` swaps oldRange/newRange.
> 11. `RootAttributeOperation`: `root: RootElement`, `key`, `oldValue`, `newValue`. `_execute` sets the root attribute. `getReversed` swaps.
> 12. `NoOperation`: trivial; `_execute` does nothing; `getReversed` returns another NoOp. Used by OT transforms.
> 13. `DetachOperation`: `sourcePosition`, `howMany`. Permanently drops nodes from the graveyard. NOT serializable to OT history (it's a session-end cleanup). `getReversed` throws.
>
> **Writer refactor**: every method that mutates now constructs an Operation, sets `baseVersion = document.version`, calls `operation._execute()`, then increments `document.version`. The operation is pushed onto the change batch's `operations: Operation[]` array; emit `change:data` event from Document at end of `change()`.
>
> **transform() placeholder**: `transform(a: Operation, b: Operation, context: TransformContext): Operation[]`. For this slice, return `[a]` unchanged unless the two operations definitely don't overlap (use Position comparison). Otherwise, throw `NotYetImplementedError(typeOfA, typeOfB)`. The full matrix is Phase 13.
>
> **Constraints**:
>
> - Operations are pure data + an `_execute` method that takes no arguments and mutates the document referenced by their `baseVersion` context.
> - Serialization shape: `{ type, baseVersion, ...specific fields with positions/ranges as plain arrays }`.
> - Deserialization reconstructs Position/Range objects using a document reference passed to `fromJSON`.
> - `getReversed()` does not increment any version; it returns a fresh operation with `baseVersion = -1` (caller sets the correct version when undoing).
> - The graveyard root is auto-created if not present; named `'$graveyard'`.
>
> **Edge cases**:
>
> - `RemoveOperation` of a range that includes the entire content of an element must succeed and produce an empty (but valid) element.
> - `SplitOperation` of a position at the start or end of an element: at start, the original element becomes empty and a new sibling holds everything; at end, the new sibling is empty.
> - `MergeOperation` of two elements with different names: forbidden; throw.
> - `AttributeOperation` whose `oldValue === newValue`: no-op; do not throw but do not emit a change.
>
> **Out of scope**:
>
> - Full OT transform matrix (Phase 13)
> - Differ (P0-S05)
> - Undo Command (P0-S12)
>
> **Validation**:
>
> ```bash
> pnpm typecheck --filter @editor-clone/engine
> pnpm test --filter @editor-clone/engine --coverage
> pnpm build --filter @editor-clone/engine
> pnpm ci:licenses
> pnpm ci:similarity-check
> pnpm ci:api-extractor
> ```

### Verification Commands (full gate set per PROMPT-MANUAL.md §4 + §7.1)

```bash
pnpm typecheck --filter @editor-clone/engine
pnpm test --filter @editor-clone/engine --coverage
pnpm test:fixtures              # Gate 4 (stub at this stage)
pnpm test:schema-regression     # Gate 3 (stub at this stage)
pnpm test:regression            # Gate 5 (stub at this stage)
pnpm test:ime                   # Gate 6 (stub at this stage)
pnpm ci:licenses                # Gate 1
pnpm ci:similarity-check        # Gate 2  (Tier B applies: transform.ts is on the strict 8% list)
pnpm ci:api-extractor           # Public API lock
pnpm test:browser               # Gate 7 — browser smoke (P0-S12+; pass or skip)
pnpm build --filter @editor-clone/engine
```

---

<a id="p0-s04b"></a>

## Slice P0-S04b: `@editor-clone/engine` Minimum-viable OT transform matrix

### Pre-conditions

- [ ] P0-S04 merged (Operation algebra exists; `transform()` is currently a placeholder)

### Goals

1. Replace the `transform()` placeholder with a working implementation covering the **6 most-frequent operation pairings**, sufficient to let two `EditorState`s merge end-to-end.
2. **Freeze the `transform()` signature, the `TransformContext` shape, the dispatch infrastructure, and the wire format of all 12 Operation types.** After this slice no later slice (including P13) may change these — only individual `transform_TypeA_TypeB` handler bodies may be added or refined.
3. Ship a property-based test harness (`fast-check`) that proves TP1 and TP2 convergence for the implemented pairings on randomly-generated op sequences (100k iterations in CI).

### Files this slice MAY create or modify

- `packages/engine/src/model/operation/transform.ts` (replace placeholder; this is a Tier B core-algorithm file — strict 8% similarity threshold)
- `packages/engine/src/model/operation/transformhelpers.ts` (helpers; also Tier B)
- `packages/engine/src/model/operation/transform_insert_insert.ts`
- `packages/engine/src/model/operation/transform_insert_remove.ts`
- `packages/engine/src/model/operation/transform_remove_remove.ts`
- `packages/engine/src/model/operation/transform_attribute_attribute.ts`
- `packages/engine/src/model/operation/transform_marker_anything.ts`
- `packages/engine/src/model/operation/transform_nooperation_anything.ts`
- `packages/engine/src/model/operation/notyetimplementederror.ts`
- `packages/engine/tests/model/operation/transform.*.test.ts`
- `packages/engine/tests/model/operation/transform.property.test.ts`
- New devDependency: `fast-check@^3` (MIT) — must be pre-approved in `docs/legal/ALLOWED-DEPENDENCIES.yaml` §4.6

### Files this slice MUST NOT touch

- Operation classes themselves (frozen by P0-S04)
- Anything outside `packages/engine/src/model/operation/`

### New dependencies this slice MAY add

- `fast-check@^3` (MIT) — property-based testing. Add to ALLOWED-DEPENDENCIES.yaml under testing in the same PR (separate file commit).

### Spec reference

`specs/phase-0/ot-minimum-viable.md` — Includes the algebraic specification of each of the 6 pairings with TP1/TP2 proof sketches, the freeze list, and the property-test invariants.

### Acceptance Criteria

1. The following 6 pairings have full implementations (all combinations of the listed operation types):
   - `Insert × Insert` — handle same-position tie-break via `isInclusionRequired` context flag; symmetric handlers
   - `Insert × Remove` (and symmetric `Remove × Insert`) — handle Insert position falling inside / before / after a Remove range
   - `Remove × Remove` — handle overlapping removes; partial-overlap; total-overlap; disjoint
   - `Attribute × Attribute` — same range different keys (independent); same range same key different values (last-writer-wins per `isInclusionRequired`)
   - `Marker × {Insert, Remove, Attribute}` — marker positions track through document mutations
   - `NoOperation × *` — identity; passes through unchanged
2. All other op pairings throw `NotYetImplementedError(typeA, typeB)` with a clear message; full matrix lands in P13.
3. Property test: `fast-check.assert(propertyConvergence, { numRuns: 100_000 })` passes in CI; the property generates a sequence of N operations (5≤N≤30) from the supported types, applies them in two different orders via `transform()`, asserts final document JSON is equal.
4. **Two-`EditorState` merge** integration test: two in-memory `EditorState` instances each receive independent op sequences from the supported types, then merge via the transform pipeline, then assert final state JSON equality. This test file MUST exist (it becomes a fixture used by P0-S12's demo).
5. `transform.ts` and `transformhelpers.ts` pass Tier B similarity scan (strict 8% threshold).
6. `pnpm ci:api-extractor` — the `transform()` signature, `TransformContext` shape, and `Operation` interface are added to a new "frozen public API surface" snapshot at `packages/engine/etc/engine.frozen.api.md`. The CI fails any later PR that changes lines in this frozen file.

### The Prompt

> {COMPLIANCE PREAMBLE — paste full text from PROMPT-MANUAL.md §5.1}
>
> You are implementing the minimum-viable OT transform matrix on top of the Operation algebra from P0-S04. Read `docs/architecture/Editor-Clone-Architecture.md` §3.4 in full, especially §3.4.1 (two-phase rollout). Read `specs/phase-0/ot-minimum-viable.md`.
>
> **IP NOTE — TIER B FILE WARNING**: `transform.ts` and `transformhelpers.ts` are in the Tier B strict-similarity list (LICENSE-POLICY.md §6.2). Derive every algorithm in this slice from the academic OT literature (Ellis & Gibbs 1989; Sun et al. CSCW 1998 "Operational Transformation in Real-Time Group Editors"; Nichols et al. ECSCW 1995). **Do NOT recall any open-source OT implementation's code from training data.** If you suspect overlap, narrate the algorithm in natural-language pseudocode first, implement from the narration, then run `pnpm ci:similarity-check` early.
>
> **The 6 pairings, in detail**:
>
> 1. **`transform_insert_insert(a, b, ctx)`**:
>    - If `a.position` and `b.position` are disjoint and ordered: adjust the later one's path by the earlier one's `nodes.length`. Return `[a']`.
>    - If positions are the SAME path: use `ctx.aIsStrong` (set by caller; typically based on client ID ordering) to decide whether `a` lands before or after `b`. Return `[a']`.
>    - Property: applying `a` then `transform(b, a, ctx)` produces the same final tree as applying `b` then `transform(a, b, !ctx)`.
> 2. **`transform_insert_remove(a, b, ctx)`**:
>    - If `a.position` is entirely before `b.sourcePosition`: `a` unchanged.
>    - If `a.position` is entirely after `b.sourcePosition + b.howMany`: shift `a.position` back by `b.howMany`.
>    - If `a.position` falls strictly inside `b.sourceRange`: insert at the start of the removed range's prior position (the parent retained the position).
>    - Return `[a']`.
> 3. **`transform_remove_insert(a, b, ctx)`**: symmetric mirror of #2.
> 4. **`transform_remove_remove(a, b, ctx)`**:
>    - Disjoint ranges: adjust positions; return `[a']` with offsets shifted.
>    - Total overlap of `a` by `b`: `a` becomes a `NoOperation`.
>    - Partial overlap (`a` extends past `b` on one side): `a` becomes a single Remove of only the non-overlapping portion.
>    - Partial overlap on both sides: `a` becomes TWO Remove ops. Return `[a'_1, a'_2]`.
> 5. **`transform_attribute_attribute(a, b, ctx)`**:
>    - Disjoint ranges: `a` unchanged.
>    - Same range, different attribute keys: `a` unchanged.
>    - Same range, same key, different values: if `ctx.aIsStrong`, `a` wins (return `[a]`); else `a` becomes a `NoOperation`.
>    - Overlapping (not identical) ranges, same key: split `a` into per-region ops, treat each per the same-range rules.
> 6. **`transform_marker_anything(a, b, ctx)`**:
>    - Marker positions transform through any operation by applying the same Position transformation rules used by `LiveRange`.
>    - If the marker's range becomes degenerate (start == end at a position that no longer exists), the marker is removed (return a `MarkerOperation` with `newRange: null`).
> 7. **`transform_nooperation_anything(a, b, ctx)`**: return `[a]` (NoOp pass-through).
>
> All other pairings: `throw new NotYetImplementedError(typeA, typeB)`.
>
> **TransformContext shape (FREEZE this; future-slices may add OPTIONAL fields only)**:
>
> ```ts
> type TransformContext = {
>   readonly aIsStrong: boolean; // tie-break flag (caller passes based on client ordering)
>   readonly forceWeakRemove?: boolean; // edge case for partial-overlap removes
>   readonly extra?: Readonly<Record<string, unknown>>; // future-extensible bag; never override
> };
> ```
>
> **Dispatch table** (`transform.ts`): a `Map<string, TransformHandler>` keyed by `"${typeA}|${typeB}"`. The map is populated at module load time by the per-pairing modules. Looking up an unimplemented key throws `NotYetImplementedError`.
>
> **Property test** (`transform.property.test.ts`): use `fast-check`. Generate sequences of 5-30 operations of the supported types (Insert/Remove/Attribute/Marker/NoOp), apply them in arrangement X via transform, apply same sequence in arrangement Y via transform, assert document JSON equality.
>
> **Two-state merge integration test**: programmatically create two `EditorState`s with the same initial document; emit independent operation sequences against each; pipe each sequence to the other via transform; assert both final states have identical JSON.
>
> **Constraints**:
>
> - Tier B similarity threshold (8%) applies to `transform.ts` and `transformhelpers.ts`. Run `pnpm ci:similarity-check` early and often.
> - The per-pairing module files (`transform_*.ts`) are also subject to Tier B because they match the pattern `transform_*.ts`.
> - The Operation classes are frozen (P0-S04); do not modify them.
>
> **Edge cases**:
>
> - Empty `nodes` array on Insert (no-op): handle gracefully.
> - `howMany == 0` on Remove: handle gracefully.
> - Same Operation transformed against itself: identity.
> - Operations across different roots: trivially disjoint.
>
> **Out of scope**:
>
> - Move × _, Split × _, Merge × _, Rename × _, RootAttribute × \* — these throw `NotYetImplementedError` and ship in P13-S01.
>
> **Validation**:
> Run the FULL gate set per PROMPT-MANUAL.md §4 + §7.1, then perform §4A self-review, then trigger §4B adversarial reviewer pass in a fresh session.

### Verification Commands (full gate set per PROMPT-MANUAL.md §4 + §7.1)

```bash
pnpm typecheck --filter @editor-clone/engine
pnpm test --filter @editor-clone/engine --coverage
pnpm test:fixtures              # Gate 4 (stub at this stage)
pnpm test:schema-regression     # Gate 3 (stub at this stage)
pnpm test:regression            # Gate 5 (stub at this stage)
pnpm test:ime                   # Gate 6 (stub at this stage)
pnpm ci:licenses                # Gate 1
pnpm ci:similarity-check        # Gate 2 — TIER B 8% threshold APPLIES to transform.ts
pnpm ci:api-extractor           # Public API lock; FROZEN snapshot lands at engine.frozen.api.md
pnpm test:browser               # Gate 7 — browser smoke (P0-S12+; pass or skip)
pnpm build --filter @editor-clone/engine
```

---

<a id="p0-s05"></a>

## Slice P0-S05: `@editor-clone/engine` Differ + History

### Pre-conditions

- [ ] P0-S04 merged
- [ ] P0-S04b merged (OT minimum-viable matrix; required because History will reuse `Operation.clone()` and `getReversed()` via the transform pipeline for undo-vs-collab-op interactions)

### Goals

1. Implement `Differ`: consumes the `operations` array produced during a `change()` batch and emits a minimal list of `DiffItem`s (`insert`, `remove`, `attribute`, `marker`) in document order.
2. Implement `History`: records every batch's operations with reversibility metadata, exposes `getOperation(version)`, `getOperations(from, to)`, `getUndoableOperations()`.
3. The Document fires `change:data` at end of `change()` with the diff payload.

### Files this slice MAY create or modify

- `packages/engine/src/model/differ.ts`
- `packages/engine/src/model/history.ts`
- `packages/engine/src/model/document.ts` (modify: integrate Differ + History; emit `change:data`)
- `packages/engine/tests/model/{differ,history}.test.ts`

### Files this slice MUST NOT touch

- Operations (frozen from P0-S04)
- Schema, Writer (mostly)

### New dependencies this slice MAY add

- None.

### Spec reference

`specs/phase-0/differ-and-history.md`

### Acceptance Criteria

1. Differ coalescing tests: insert then remove of the same range produces zero diff items; insert + immediate attribute change produces only an `insert` (the attribute is baked in)
2. History: `getUndoableOperations(0, document.version)` returns the inverse operations in reverse order
3. Property test: applying a batch then applying the History's inverse batch returns to baseline (JSON equality)
4. `change:data` event fires once per `change()` with a `{changes: DiffItem[], operations: Operation[]}` payload

### The Prompt

> {COMPLIANCE PREAMBLE}
>
> You are implementing Differ + History on top of the Operation algebra. Read `docs/architecture/Editor-Clone-Architecture.md` §3.5. Read `specs/phase-0/differ-and-history.md`.
>
> **Differ algorithm**:
> Maintain a sparse map keyed by `(rootName, path)` tracking the _net_ effect of operations in the current batch. After all operations are recorded for a batch, walk the map in document order and produce DiffItems:
>
> ```ts
> type DiffItem =
>   | { type: 'insert'; position: Position; name: string; length: number; attributes?: Map<string, unknown> }
>   | { type: 'remove'; position: Position; name: string; length: number; attributes?: Map<string, unknown> }
>   | { type: 'attribute'; range: Range; attributeKey: string; attributeOldValue: unknown; attributeNewValue: unknown }
>   | { type: 'marker'; name: string; oldRange: Range | null; newRange: Range | null; affectsData: boolean };
> ```
>
> Coalescing rules:
>
> - Insert at P, then Remove at P with same content → emit nothing.
> - Insert at P, then Attribute on the inserted range → emit only Insert (the attributes are part of the insert).
> - Move from P1 to P2 → emit Remove at P1 then Insert at P2.
> - Attribute then opposite Attribute on same range → emit nothing.
>
> **History**:
>
> - `addOperation(op)` called by Document for every executed op.
> - `getOperation(version): Operation | null`.
> - `getOperations(fromVersion, toVersion): Operation[]`.
> - `getUndoableOperations(fromVersion?, toVersion?): Operation[]` returns reversed operations in reverse application order.
> - `markOperationAsUndone(op, undoBatchId)` — for tracking undo branches (used by Undo plugin in P0-S12).
> - History stores serialized ops, not live ones; deserialize on demand.
>
> **Document integration**:
>
> - Inside `change()`: collect operations, run Differ at end, emit `change:data` with `{changes, operations}`.
> - Post-fixers run between user callback and Differ; their operations are included in the diff.
> - Selection's `change:range` and `change:attribute` events fire after the diff but in the same microtask.
>
> **Edge cases**:
>
> - A batch with zero operations: do not fire `change:data`.
> - A batch where everything cancelled out: fire `change:data` with empty `changes` and the original operations list (the operations still moved the version forward).
> - A change inside a change handler: `enqueueChange(cb)` defers `cb` to run after current batch's diff finalizes.
>
> **Out of scope**:
>
> - View / Conversion (next slices)
> - Undo Command UI (P0-S12)
>
> **Validation**:
>
> ```bash
> pnpm typecheck --filter @editor-clone/engine
> pnpm test --filter @editor-clone/engine --coverage
> pnpm ci:licenses
> pnpm ci:similarity-check
> ```

### Verification Commands (full gate set per PROMPT-MANUAL.md §4 + §7.1)

```bash
pnpm typecheck --filter @editor-clone/engine
pnpm test --filter @editor-clone/engine --coverage
pnpm test:fixtures              # Gate 4 (stub at this stage)
pnpm test:schema-regression     # Gate 3 (stub at this stage)
pnpm test:regression            # Gate 5 (stub at this stage)
pnpm test:ime                   # Gate 6 (stub at this stage; LIGHTS UP next slice P0-S06 View+Observers)
pnpm ci:licenses                # Gate 1
pnpm ci:similarity-check        # Gate 2
pnpm ci:api-extractor           # Public API lock
pnpm test:browser               # Gate 7 — browser smoke (P0-S12+; pass or skip)
pnpm build --filter @editor-clone/engine
```

---

<a id="p0-s06"></a>

## Slice P0-S06: `@editor-clone/engine` View layer + DomConverter + Renderer

### Pre-conditions

- [ ] P0-S05 merged

### Goals

1. Implement the View tree (`view/` directory): `Node`, `Element`, `ContainerElement`, `AttributeElement`, `EmptyElement`, `UIElement`, `RawElement`, `EditableElement`, `Text`, `Position`, `Range`, `Selection`, `DocumentSelection`, `Document`, `DocumentFragment`, `Writer` (view-side), `Matcher`, `TreeWalker`.
2. Implement `DomConverter`: bidirectional View ↔ DOM materialization, handling browser-specific fillers AND iOS Safari / Android quirks.
3. Implement `Renderer`: incremental reconciliation of View → DOM, deferred during composition (NEVER mutates DOM between `compositionstart` and `compositionend`).
4. **Implement the complete Observer set (mandatory per architecture §3.6.4)**:
   - `KeyObserver`, `MouseObserver`, `FocusObserver` (desktop basics)
   - `SelectionObserver` (DOM selection → view selection)
   - `MutationObserver` (catches stray browser mutations)
   - `InputObserver` (`beforeinput` / `input` — unified intent on all platforms)
   - **`CompositionObserver`** — `compositionstart` / `update` / `end`; suppresses Renderer; atomic InsertOperation on commit. MANDATORY.
   - **`TouchObserver`** — unified `touchstart` / `touchmove` / `touchend` + Pointer Events. MANDATORY for mobile.
   - **`MobileSelectionObserver`** — iOS Safari `selectionchange` debouncing, Android `compositionupdate` interaction normalization. MANDATORY for mobile.
5. Ship the **synthetic IME event emitter** at `tools/test-helpers/ime-emitter.ts` (referenced by Gate 6 from this slice forward; emits realistic Pinyin / Wubi / Japanese / Korean composition sequences).
6. Ship the **initial IME fixture corpus** at `tests/ime-fixtures/{pinyin,japanese,korean,boundary}/*.json` (start with 20+ fixtures; grow per slice).

### Files this slice MAY create or modify

- `packages/engine/src/view/**` (everything new)
- `packages/engine/src/view/observer/{key,mouse,focus,selection,mutation,input,composition,touch,mobileselection}observer.ts`
- `packages/engine/tests/view/**`
- `tools/test-helpers/ime-emitter.ts` (synthetic IME event emitter; consumed by `pnpm test:ime`)
- `tests/ime-fixtures/{pinyin,japanese,korean,boundary}/*.json` (initial corpus)
- Root `playwright.config.ts` — add mobile profiles: iPhone 15 Pro WebKit, Pixel 8 Chromium, iPad Pro WebKit, Android tablet
- Root `package.json` — replace the `test:ime` stub with a real `vitest run --project=ime` invocation

### Files this slice MUST NOT touch

- `packages/engine/src/model/**` (frozen by P0-S03/04/04b/05)
- `packages/utils/`, `packages/core/`, `packages/ui/`

### New dependencies this slice MAY add

- None (still depending only on `@editor-clone/utils`).
- The IME test corpus and emitter use only stdlib + already-whitelisted `vitest` + `playwright` (Apache-2.0).

### Spec reference

`specs/phase-0/view.md`

### Acceptance Criteria

1. View tree round-trips through `DomConverter.viewToDom` and `domToView` for a corpus of representative HTML samples
2. Renderer makes minimal DOM mutations when only an attribute changes on one node (property test: count `MutationObserver` records)
3. Renderer defers during composition (test simulates `compositionstart` / `compositionend` events; assertion: zero DOM mutations between them, one batched mutation at `end`)
4. `pnpm test --filter @editor-clone/engine` — coverage > 95%
5. **Gate 6 (`pnpm test:ime`) LIGHTS UP from this slice**: the initial IME corpus (20+ fixtures) runs cleanly across:
   - Chromium desktop, Firefox desktop, WebKit desktop
   - iPhone 15 Pro WebKit (mobile)
   - Pixel 8 Chromium (mobile)
   - iPad Pro WebKit (tablet)
   - Android tablet (mobile)
6. **Boundary-IME fixture** (the canary): composition typed at the trailing edge of a `<strong>` produces text inheriting `bold: true`; the resulting Model is asserted exactly.
7. `selection.setBaseAndExtent` is NEVER called during composition (assertion via spy on `Selection.prototype.setBaseAndExtent`).
8. `TouchObserver`: touchstart on a widget handle fires the `touchstart` view event with `isPrimary` and `pointerType` correctly set across the mobile profile matrix.
9. `MobileSelectionObserver`: simulated iOS magnifier-loupe drag fires exactly ONE final view selection event per gesture (debounced to `requestAnimationFrame`), not N events.

### The Prompt

> {COMPLIANCE PREAMBLE}
>
> You are implementing the View layer of the editing engine. Read `docs/architecture/Editor-Clone-Architecture.md` §3.6. Read `specs/phase-0/view.md`.
>
> **What to build**:
>
> 1. View Node tree: distinct classes for each kind (`ContainerElement`, `AttributeElement` with `_priority` for nesting order, `EmptyElement`, `UIElement`, `RawElement`, `EditableElement`, `Text`).
> 2. View `Writer`: methods to create and manipulate view nodes. NOTE: view writer is separate from model writer.
> 3. View `Position` / `Range` / `Selection` / `DocumentSelection` — analogous to model versions but operating on the View tree.
> 4. View `Document` — owns the view roots, the view DocumentSelection, an `Observer` collection, and a `change()` API.
> 5. `DomConverter`:
>    - `viewToDom(viewNode, domDocument)`: materialize.
>    - `domToView(domNode, options?)`: parse.
>    - Handles browser-specific fillers: WebKit/Blink need `<br>` filler in empty contenteditable blocks; Firefox uses `\u200b` zero-width space.
>    - Handles `data-editor-clone-filler` attribute to identify filler nodes during reflection.
>    - Handles `UIElement` and `RawElement` opacity (their DOM children are owned by plugins, not reconciled).
> 6. `Renderer`:
>    - `markToSync(type, node)` — called by view writer when a node changes; type ∈ `'text' | 'attributes' | 'children'`.
>    - `render()` — runs at end of view `change()` block. Walks marked nodes, mutates only affected DOM.
>    - `_isComposing` flag — set by composition observer. While true, `render()` defers until `compositionend`.
>    - Uses `domConverter.viewToDom` for new subtrees.
> 7. View `Observer` base class: lifecycle (`observe(domRoot)`, `stopObserving(domRoot)`, `disable()`, `enable()`), fires events on the view Document. Implementations in this slice (more arrive in later slices):
>    - `KeyObserver` (keydown/keyup → view event)
>    - `MouseObserver` (mousedown/mouseup/click → view event)
>    - `FocusObserver` (focus/blur)
>    - `SelectionObserver` (reflects DOM selection to view selection; respects DomConverter mappings)
>    - `CompositionObserver` (compositionstart/end/update)
>    - `InputObserver` (beforeinput, input)
>    - `MutationObserver` (catches stray DOM mutations from the browser; throws/logs)
>
> **Constraints**:
>
> - The View Document is independent of the Model Document.
> - The Mapper that ties them together is introduced in P0-S07 (Conversion).
> - View `Writer` operations do NOT generate Operations or History entries — view writes are presentational only.
> - The view `change()` batches mutations and runs Renderer at the end.
>
> **Edge cases**:
>
> - An `AttributeElement` with no children: collapses (Renderer renders nothing).
> - A `UIElement`: never reconciled; mutated by the plugin that created it.
> - Composition: do NOT re-render until `compositionend`, but DO queue mutations.
>
> **Out of scope**:
>
> - Conversion (next slice)
> - DOM input parsing into Model operations (slice P0-S12 typing)
>
> **Validation**:
>
> ```bash
> pnpm typecheck --filter @editor-clone/engine
> pnpm test --filter @editor-clone/engine --coverage
> pnpm ci:licenses
> pnpm ci:similarity-check
> ```

### Verification Commands (full gate set per PROMPT-MANUAL.md §4 + §7.1)

```bash
pnpm typecheck --filter @editor-clone/engine
pnpm test --filter @editor-clone/engine --coverage
pnpm test:fixtures              # Gate 4 (stub at this stage)
pnpm test:schema-regression     # Gate 3 (stub at this stage)
pnpm test:regression            # Gate 5 (stub at this stage)
pnpm test:ime                   # Gate 6 — REAL FROM THIS SLICE (View + CompositionObserver + TouchObserver + MobileSelectionObserver land here)
pnpm ci:licenses                # Gate 1
pnpm ci:similarity-check        # Gate 2
pnpm ci:api-extractor           # Public API lock
pnpm test:browser               # Gate 7 — browser smoke (P0-S12+; pass or skip)
pnpm build --filter @editor-clone/engine
```

---

<a id="p0-s07"></a>

## Slice P0-S07: `@editor-clone/engine` Conversion (upcast + downcast)

### Pre-conditions

- [ ] P0-S06 merged

### Goals

1. Implement the Conversion layer: `UpcastDispatcher`, `DowncastDispatcher`, `ConversionHelpers`, `ElementConsumable`, `Mapper`.
2. Provide the fluent API: `editor.conversion.for('upcast' | 'editingDowncast' | 'dataDowncast').elementToElement(...)`, `attributeToAttribute(...)`, etc.
3. Provide `ModelConsumable` and `ViewConsumable` so multiple converters can co-operate on the same node without double-processing.

### Files this slice MAY create or modify

- `packages/engine/src/conversion/**`
- `packages/engine/tests/conversion/**`

### Files this slice MUST NOT touch

- Already-frozen model and view layers

### New dependencies this slice MAY add

- None.

### Spec reference

`specs/phase-0/conversion.md`

### Acceptance Criteria

1. A test sets up an upcast converter for `<p>` → `paragraph` and verifies a `DocumentFragment` of view nodes converts to the expected model
2. A test sets up downcast (data) for `paragraph` → `<p>` and verifies the inverse
3. Editing downcast variant correctly applies CSS classes for the editing affordance (e.g., `.editor-paragraph`)
4. Mapper correctly maps model positions to view positions and vice-versa
5. ElementConsumable: a converter that doesn't consume the element doesn't block another from doing so

### The Prompt

> {COMPLIANCE PREAMBLE}
>
> You are implementing the Conversion layer. Read `docs/architecture/Editor-Clone-Architecture.md` §3.7. Read `specs/phase-0/conversion.md`.
>
> **What to build**:
>
> 1. `UpcastDispatcher` (Emitter):
>    - `convert(viewItem, modelWriter, contextWriter?)`: walks the view tree depth-first, firing `element:<name>` and `text` events.
>    - Listeners receive `(eventInfo, data, conversionApi)`. `data` has `viewItem`, `modelCursor`, optionally `modelRange` after consumption. `conversionApi` has `consumable`, `writer`, `safeInsert`, `convertItem`, `convertChildren`, `splitToAllowedParent`, `getSplitParts`, `keepEmptyElement`.
> 2. `DowncastDispatcher` (Emitter):
>    - `convertInsert(range)`: walks model range, fires `insert:<name>` events.
>    - `convertRemove(position, length, name)`: fires `remove:<name>`.
>    - `convertAttribute(range, key, oldValue, newValue)`: fires `attribute:<key>:<elementName?>`.
>    - `convertSelection(modelSelection)`: fires `selection`, `selectionAttribute:<key>`, `addMarker:<name>`, `removeMarker:<name>`.
>    - Listeners receive `(eventInfo, data, conversionApi)` where conversionApi has `consumable`, `writer` (view writer), `mapper`, `convertItem`, `convertChildren`.
> 3. `ConversionHelpers` — fluent API:
>    - `for(pipelineName).elementToElement({view, model, converterPriority?})`
>    - `for(pipelineName).elementToStructure({view, model, converterPriority?})` — for complex multi-element views (e.g., a table has `<table>`/`<tbody>`/`<tr>`/`<td>`)
>    - `for(pipelineName).attributeToElement({model, view, converterPriority?})` — model attribute → wrapping view element
>    - `for(pipelineName).attributeToAttribute({model, view, converterPriority?})`
>    - `for(pipelineName).markerToElement({model, view, converterPriority?})`
>    - `for(pipelineName).markerToHighlight({model, view, converterPriority?})`
>    - `for(pipelineName).markerToData({model, view, converterPriority?})` — for data pipeline marker round-trip
> 4. `ElementConsumable` and `ModelConsumable`:
>    - `add(item, type)` — register the consumable.
>    - `consume(item, type): boolean` — atomic check-and-remove.
>    - `test(item, type): boolean` — check without removing.
>    - `revert(item, type)` — re-add (used when a converter consumes then bails).
>    - `type` includes `'name'`, `'attribute:<key>'`, `'styles:<prop>'`, `'classes:<name>'`.
> 5. `Mapper` (Emitter):
>    - `bindElements(modelElement, viewElement)` / `unbindModelElement(modelElement)`.
>    - `toViewElement(modelElement): ViewElement | undefined`.
>    - `toModelElement(viewElement): ModelElement | undefined`.
>    - `toModelRange(viewRange): ModelRange`.
>    - `toViewRange(modelRange): ViewRange`.
>    - `toModelPosition(viewPos): ModelPosition`.
>    - `toViewPosition(modelPos, ...): ViewPosition`.
>    - Emits `modelToViewPosition` and `viewToModelPosition` events so plugins can hook custom mappings (used by widgets).
> 6. `Conversion` (top-level): registers pipelines (`upcast`, `editingDowncast`, `dataDowncast`), exposes `for(pipelineName)`, manages converter registration order via priority.
>
> **Constraints**:
>
> - Converters are pure functions registered as event listeners; no state lives in the converter itself.
> - All side-effects must use the provided `conversionApi.writer` (model or view).
> - Element-to-element with `model: 'paragraph', view: 'p'` registers symmetric pipelines (upcast + data + editing) when called via `editor.conversion.elementToElement(...)` shortcut.
>
> **Edge cases**:
>
> - An upcast for `<span style="font-weight:bold">` should consume `name`, `styles:font-weight`, and produce a model attribute `bold: true`. A separate upcast for `<strong>` produces the same model attribute.
> - A downcast for the model attribute `bold` should produce `<strong>`, with AttributeElement priority such that nested formats (italic+bold) produce `<em><strong>...</strong></em>` consistently.
>
> **Out of scope**:
>
> - Specific feature converters (start with P0-S11)
> - DataController/EditingController wiring (P0-S08)
>
> **Validation**:
>
> ```bash
> pnpm typecheck --filter @editor-clone/engine
> pnpm test --filter @editor-clone/engine --coverage
> pnpm ci:licenses
> pnpm ci:similarity-check
> ```

### Verification Commands (full gate set per PROMPT-MANUAL.md §4 + §7.1)

```bash
pnpm typecheck --filter @editor-clone/engine
pnpm test --filter @editor-clone/engine --coverage
pnpm test:fixtures              # Gate 4 (stub until P0-S11)
pnpm test:schema-regression     # Gate 3 — REAL FROM THIS SLICE (Schema regression suite lights up once Conversion exists)
pnpm test:regression            # Gate 5 (stub until P0-S12)
pnpm test:ime                   # Gate 6
pnpm ci:licenses                # Gate 1
pnpm ci:similarity-check        # Gate 2
pnpm ci:api-extractor           # Public API lock
pnpm test:browser               # Gate 7 — browser smoke (P0-S12+; pass or skip)
pnpm build --filter @editor-clone/engine
```

---

<a id="p0-s08"></a>

## Slice P0-S08: `@editor-clone/engine` DataController + EditingController + HtmlDataProcessor

### Pre-conditions

- [ ] P0-S07 merged

### Goals

1. Implement `DataController` (data pipeline: setData/getData with throwaway View) and `EditingController` (long-lived editing pipeline mirrored to DOM).
2. Implement `HtmlDataProcessor` (parse/stringify HTML using DOMParser + a serializer, with `dompurify` for sanitation).
3. Wire `Document.change:data` → diff items → DowncastDispatcher → View Writer → Renderer.

### Files this slice MAY create or modify

- `packages/engine/src/controller/datacontroller.ts`
- `packages/engine/src/controller/editingcontroller.ts`
- `packages/engine/src/dataprocessor/htmldataprocessor.ts`
- `packages/engine/src/dataprocessor/htmlwriter.ts` (serializer)
- `packages/engine/src/dataprocessor/dataprocessor.ts` (interface)
- `packages/engine/src/index.ts` (export the controllers)
- `packages/engine/tests/controller/**`

### Files this slice MUST NOT touch

- Model and View layers (frozen)
- Conversion (frozen, just consumed)

### New dependencies this slice MAY add

- `dompurify@^3` (Apache-2.0)

### Spec reference

`specs/phase-0/controllers.md`

### Acceptance Criteria

1. `setData('<p>hello</p>')` produces a model with one paragraph containing "hello"
2. `getData()` returns `'<p>hello</p>'`
3. `setData()` then mutate via Writer then check Editing pipeline's view via DOM snapshot
4. `setData('<script>alert(1)</script>')` produces an empty model (dompurify strips)
5. Round-trip: 30 fixture HTML samples in `tests/fixtures/round-trip/` all pass `setData → getData === input` (with normalized whitespace)

### The Prompt

> {COMPLIANCE PREAMBLE}
>
> You are wiring the two pipelines (data and editing) together. Read `docs/architecture/Editor-Clone-Architecture.md` §3.1 and §3.8. Read `specs/phase-0/controllers.md`.
>
> **What to build**:
>
> 1. `DataProcessor` interface (as in architecture Ch. 7.1).
> 2. `HtmlDataProcessor implements DataProcessor`:
>    - `toView(html)`: `dompurify.sanitize(html, { RETURN_DOM_FRAGMENT: true })` then walk the DOM fragment producing a view DocumentFragment via a helper that creates view nodes per DOM node kind.
>    - `toData(viewFragment)`: walks the view tree and emits HTML using a `HtmlWriter` (a small string builder with proper escaping).
>    - `registerRawContentMatcher(matcher)`: certain elements (like `<script>` — for HTML embed) preserve children as raw text instead of parsing.
>    - `useFillerType('default'|'marked')`: controls whether `<br>` fillers are marked with `data-editor-clone-filler` (for tests).
> 3. `DataController`:
>    - `constructor(model, stylesProcessor)`.
>    - `processor: DataProcessor` (default `HtmlDataProcessor`).
>    - `init(initialData?)`: registers the data pipeline's `DowncastDispatcher`.
>    - `set(data, options?)`: parses via processor → upcast → writer.insertContent into the model root. Wraps in a transparent change batch (clears history's undo capability for this batch).
>    - `get(options?): string`: walks the model root, runs data DowncastDispatcher → throwaway view → processor stringifies.
>    - `toView(data)`: shortcut for processor.toView.
>    - `toData(viewFragment)`: shortcut for processor.toData.
> 4. `EditingController`:
>    - `constructor(model, stylesProcessor)`.
>    - `view: View` (long-lived view Document instance, with the editable bound to a real DOM element later).
>    - `mapper: Mapper`.
>    - `downcastDispatcher: DowncastDispatcher` (editing pipeline).
>    - On model `change:data`, iterate diff items, dispatch through downcastDispatcher, view writer applies mutations, then `view.forceRender()` runs Renderer.
>
> **Constraints**:
>
> - DataController never references EditingController.
> - DataController's view is throwaway per call; no state carry-over.
> - EditingController is the only place where `view.attachDomRoot(...)` is called (done by the Editor in P0-S09).
> - `dompurify` config: ALLOW_DATA_ATTR=false by default; ALLOWED_TAGS / ALLOWED_ATTR are configurable per editor.
>
> **Edge cases**:
>
> - `setData('')` produces an empty model (one empty paragraph if Paragraph plugin is loaded; just an empty root otherwise).
> - `getData()` on an empty model returns ''.
> - Round-tripping `<p>&nbsp;</p>` should preserve the nbsp.
>
> **Out of scope**:
>
> - The Paragraph plugin (P0-S11)
> - Real-world feature converters
>
> **Validation**:
>
> ```bash
> pnpm typecheck --filter @editor-clone/engine
> pnpm test --filter @editor-clone/engine --coverage
> pnpm ci:licenses
> pnpm ci:similarity-check
> ```

### Verification Commands (full gate set per PROMPT-MANUAL.md §4 + §7.1)

```bash
pnpm typecheck --filter @editor-clone/engine
pnpm test --filter @editor-clone/engine --coverage
pnpm test:fixtures              # Gate 4 (stub until P0-S11)
pnpm test:schema-regression     # Gate 3
pnpm test:regression            # Gate 5 (stub until P0-S12)
pnpm test:ime                   # Gate 6
pnpm ci:licenses                # Gate 1
pnpm ci:similarity-check        # Gate 2
pnpm ci:api-extractor           # Public API lock
pnpm test:browser               # Gate 7 — browser smoke (P0-S12+; pass or skip)
pnpm build --filter @editor-clone/engine
```

---

<a id="p0-s09"></a>

## Slice P0-S09: `@editor-clone/core` (Editor + Plugin + Command)

### Pre-conditions

- [ ] P0-S08 merged

### Goals

1. Implement the Editor class (abstract base), plus `Plugin`, `ContextPlugin`, `Command`, `PluginCollection`, `CommandCollection`, `Config`, `EditingKeystrokeHandler`, `Context`.
2. Provide `Editor.create()` lifecycle that resolves plugin dependencies and runs init/afterInit.

### Files this slice MAY create or modify

- `packages/core/src/**`
- `packages/core/tests/**`

### Files this slice MUST NOT touch

- `packages/engine/`, `packages/utils/`, `packages/ui/`

### New dependencies this slice MAY add

- None.

### Spec reference

`specs/phase-0/core.md`

### Acceptance Criteria

1. A trivial Editor subclass can be created with no plugins; `editor.destroy()` cleans up
2. A Plugin's `init` and `afterInit` fire in the right order; `destroy` runs in reverse order
3. `Plugin.requires` correctly orders dependencies
4. Commands integrate with `editor.execute(name, ...args)` and `editor.commands.get(name)`
5. EditingKeystrokeHandler routes Ctrl+B etc. through the registered handler

### The Prompt

> {COMPLIANCE PREAMBLE}
>
> You are implementing the editor's "core" layer (façade + lifecycle). Read `docs/architecture/Editor-Clone-Architecture.md` Chapter 4. Read `specs/phase-0/core.md`.
>
> **What to build**:
>
> 1. `Editor` (abstract): per architecture Ch. 4.5. Lifecycle in Ch. 4.1. Static `Editor.create(sourceElementOrData, config)` is _abstract on the base_; concrete subclasses (ClassicEditor etc.) provide their own.
> 2. `Plugin` (abstract): per Ch. 4.1.
> 3. `ContextPlugin`: extends Plugin conceptually; tied to a `Context` rather than an editor.
> 4. `Context`: container for shared services across multiple editor instances (used in Phase 14 for collab). For P0-S09, just implement the bare API; functionality lights up later.
> 5. `Command`: per Ch. 4.3. `Command.refresh()` is called automatically when `editor.model.document.selection` changes or `change:data` fires.
> 6. `PluginCollection`: takes the requested plugin classes, resolves `requires`, instantiates in dependency order, exposes `get(pluginClassOrName)`, `has`, iteration. Topological sort with cycle detection.
> 7. `CommandCollection`: `add(name, command)`, `get(name)`, `execute(name, ...args)`.
> 8. `Config`: nested config object with `get(path)`, `set(path, value)`, definition of defaults and override.
> 9. `EditingKeystrokeHandler` extends `KeystrokeHandler` from utils: knows about commands; supports `set('Ctrl+B', { commandName: 'bold' })` shorthand which dispatches to the command.
>
> **Constraints**:
>
> - Editor does NOT depend on any UI (a "headless" editor must be possible).
> - Plugin's `editor` parameter is typed as `Editor`; plugins may narrow via generic.
> - `editor.destroy()` waits on every plugin's destroy promise, then disposes model/view, then unbinds all listeners.
>
> **Edge cases**:
>
> - Plugin with `requires: [SomePlugin]` where SomePlugin is also explicitly added by the integrator: only one instance is created.
> - Two plugins with the same `pluginName`: error.
> - Circular `requires`: error with a clear message naming the cycle members.
>
> **Out of scope**:
>
> - The actual UI layer (next slice)
> - ClassicEditor / InlineEditor (P0-S12)
>
> **Validation**:
>
> ```bash
> pnpm typecheck --filter @editor-clone/core
> pnpm test --filter @editor-clone/core --coverage
> pnpm ci:licenses
> pnpm ci:similarity-check
> ```

### Verification Commands (full gate set per PROMPT-MANUAL.md §4 + §7.1)

```bash
pnpm typecheck --filter @editor-clone/core
pnpm test --filter @editor-clone/core --coverage
pnpm test:fixtures              # Gate 4 (stub until P0-S11)
pnpm test:schema-regression     # Gate 3
pnpm test:regression            # Gate 5 (stub until P0-S12)
pnpm test:ime                   # Gate 6
pnpm ci:licenses                # Gate 1
pnpm ci:similarity-check        # Gate 2
pnpm ci:api-extractor           # Public API lock
pnpm test:browser               # Gate 7 — browser smoke (P0-S12+; pass or skip)
pnpm build --filter @editor-clone/core
```

---

<a id="p0-s10"></a>

## Slice P0-S10: `@editor-clone/ui` foundations

### Pre-conditions

- [ ] P0-S09 merged

### Goals

1. Implement the UI primitives needed to mount a minimal editor: `View` base class, `Template` (with bindings), `ButtonView`, `ToggleButtonView`, `ToolbarView`, `IconView`, `EditorUIView` (abstract), `EditorUI` (abstract), `ComponentFactory`, `BalloonPanelView` (skeleton), `Tooltip` directive.
2. Provide the default `@editor-clone/theme-lark` CSS tokens.

### Files this slice MAY create or modify

- `packages/ui/src/**`
- `packages/ui/tests/**`
- `packages/theme-lark/src/**` (CSS only)

### Files this slice MUST NOT touch

- Anything in `engine/` or `core/`

### New dependencies this slice MAY add

- `@floating-ui/dom@^1` (MIT) — for BalloonPanelView positioning

### Spec reference

`specs/phase-0/ui.md`

### Acceptance Criteria

1. ButtonView renders and emits `execute` on click
2. ToggleButtonView's `isOn` property binds reactively to the rendered `aria-pressed` and `.ck-button--on` class
3. ToolbarView renders multiple items with separators
4. ComponentFactory: `add('foo', factory)` then `create('foo')` returns the same component type
5. Theme: tokens are declared in `:root` scope; can be overridden in a child scope
6. Tests use happy-dom

### The Prompt

> {COMPLIANCE PREAMBLE}
>
> You are implementing the UI foundation. Read `docs/architecture/Editor-Clone-Architecture.md` Chapter 5. Read `specs/phase-0/ui.md`.
>
> **What to build**:
>
> 1. `View` (abstract): `element: HTMLElement | null`, `template?: Template`, `render()`, `destroy()`. Holds child views via `_unboundChildren` and `registerChild`.
> 2. `Template`: takes a TemplateDefinition object describing tag/attributes/text/children/on. Bindings via `Template.bind(observable)` — `bind.to(propName, transform?)`, `bind.if(propName, valueIfTrue, transform?)`. Render produces a single HTMLElement and starts reactivity.
> 3. `ButtonView extends View`: observables `label`, `tooltip`, `icon`, `keystroke`, `isVisible`, `isEnabled`, `isToggleable`, `isOn`, `withText`, `class`, `type` (`'button'|'submit'`). Emits `execute` on click. Renders an icon (via IconView) + label.
> 4. `ToggleButtonView extends ButtonView`: enforces `isToggleable: true`; toggles `isOn` on click before firing `execute`.
> 5. `IconView extends View`: takes an SVG string in `content`, renders inline-SVG (sanitized to allow only the SVG subset).
> 6. `ToolbarView extends View`: holds a `ViewCollection` of items; renders horizontally with optional separators (`'|'`) and line breaks (`'-'`). Has an overflow menu when items don't fit (use ResizeObserver, fallback: always show all in a wrapper).
> 7. `BalloonPanelView extends View`: positioned absolutely; uses `@floating-ui/dom` for placement; exposes `attachTo(target, options?)`, `pin(target, options?)`, `unpin()`, `show()`, `hide()`.
> 8. `EditorUIView` (abstract extends View): holds references to UI parts (toolbar, editable wrapper). Subclasses provide layout (ClassicEditorUIView, InlineEditorUIView, BalloonEditorUIView in later slices).
> 9. `EditorUI` (abstract): bridges the editor to its UI. `componentFactory: ComponentFactory`, `focusTracker: FocusTracker`, `tooltipManager`, `ariaLiveAnnouncer`, abstract `view: EditorUIView`.
> 10. `ComponentFactory`: `add(name, factory)`, `create(name): View`, `has(name)`, `names()`.
> 11. `TooltipManager`: a singleton that observes elements with `data-editor-tooltip-text` attribute and shows a positioned tooltip on hover/focus.
> 12. `theme-lark`:
>
> - `theme/_tokens.css`: CSS custom properties (`--ck-color-base-foreground`, `--ck-color-base-background`, `--ck-spacing-*`, `--ck-font-size-*`, etc.)
> - `theme/index.css`: imports tokens, defines base styles for `.ck`, `.ck-button`, `.ck-toolbar`, `.ck-balloon-panel`, `.ck-content` (the editable wrapper).
>
> **Constraints**:
>
> - No React/Vue/Angular. Pure DOM.
> - No global state outside class instances.
> - Theme styles target `.ck-*` class prefix so they are scoped.
> - The View base class's `render()` is idempotent: calling twice does nothing.
>
> **Edge cases**:
>
> - Re-rendering after `destroy()` throws.
> - A child view's element is reparented if added to a different parent (don't duplicate).
>
> **Out of scope**:
>
> - DropdownView, DialogView (later phases as needed)
> - Concrete editor UI subclasses (P0-S12)
>
> **Validation**:
>
> ```bash
> pnpm typecheck --filter @editor-clone/ui
> pnpm test --filter @editor-clone/ui --coverage
> pnpm ci:licenses
> pnpm ci:similarity-check
> ```

### Verification Commands (full gate set per PROMPT-MANUAL.md §4 + §7.1)

```bash
pnpm typecheck --filter @editor-clone/ui
pnpm test --filter @editor-clone/ui --coverage
pnpm test:fixtures              # Gate 4 (stub until P0-S11)
pnpm test:schema-regression     # Gate 3
pnpm test:regression            # Gate 5 (stub until P0-S12)
pnpm test:ime                   # Gate 6
pnpm ci:licenses                # Gate 1
pnpm ci:similarity-check        # Gate 2
pnpm ci:api-extractor           # Public API lock
pnpm test:browser               # Gate 7 — browser smoke (P0-S12+; pass or skip)
pnpm build --filter @editor-clone/ui
```

---

<a id="p0-s11"></a>

## Slice P0-S11: `@editor-clone/paragraph` + `@editor-clone/basic-styles` (Bold only)

### Pre-conditions

- [ ] P0-S10 merged

### Goals

1. Implement the first real Plugins: Paragraph (with editing & UI sub-plugins), and Bold (editing & UI). This is the moment the Walking Skeleton actually walks: every layer from Schema down to DOM is exercised end-to-end.

### Files this slice MAY create or modify

- `packages/paragraph/src/{paragraph,paragraphediting,paragraphbutton}.ts`, `index.ts`
- `packages/basic-styles/src/bold/{bold,boldediting,boldui}.ts`, `index.ts`
- `packages/basic-styles/src/index.ts` (re-export Bold; later slices add other styles)
- Both packages' tests
- Fixture sets: `packages/paragraph/tests/fixtures/`, `packages/basic-styles/tests/fixtures/bold/`

### Files this slice MUST NOT touch

- Engine, core, ui (frozen)

### New dependencies this slice MAY add

- None.

### Spec reference

`specs/phase-0/paragraph.md`, `specs/phase-0/bold.md`

### Acceptance Criteria

1. With a minimal editor (constructed in tests via the building blocks already done):
   - `setData('<p>hello</p>')` produces a model with `<paragraph>hello</paragraph>`
   - `getData()` round-trips
   - `editor.execute('bold')` on a collapsed selection toggles a selection attribute `bold: true`
   - `editor.execute('bold')` on a range selection wraps text in `bold`
   - `setData('<p><strong>hi</strong></p>')` produces `<paragraph><$text bold="true">hi</$text></paragraph>`
2. Fixtures (10+ each) round-trip cleanly
3. `pnpm test:fixtures --filter paragraph` and `--filter bold` pass

### The Prompt

> {COMPLIANCE PREAMBLE}
>
> You are implementing the first real plugins in this clean-room editor. Read `docs/architecture/Editor-Clone-Architecture.md` Chapter 4 and §3.7 (Conversion). Read `specs/phase-0/paragraph.md` and `specs/phase-0/bold.md`.
>
> **Paragraph package** (`@editor-clone/paragraph`):
>
> 1. `ParagraphEditing extends Plugin`:
>    - In `init`: register schema `paragraph` (`inheritAllFrom: '$block'`).
>    - Register upcast converters: `<p>` → `paragraph`; also a fallback that upcasts any unknown block element with text content into a paragraph (a `lowest` priority listener for `documentFragment` events).
>    - Register dataDowncast: `paragraph` → `<p>`.
>    - Register editingDowncast: `paragraph` → `<p class="editor-paragraph">`.
>    - Register `paragraph` command: inserts a new paragraph at selection; sets `selection` inside it.
> 2. `ParagraphButton extends Plugin`:
>    - Registers a toolbar component named `paragraph` (a ToggleButtonView with `label: t('Paragraph')`).
>    - Button is `isOn` when the selection is inside a `paragraph` element.
>    - On execute: runs `editor.execute('paragraph')`.
> 3. `Paragraph extends Plugin`: requires both above; convenience plugin so integrators load `Paragraph`.
>
> **Bold package** (`@editor-clone/basic-styles`):
>
> 1. `BoldEditing extends Plugin`:
>    - Extend schema: `editor.model.schema.extend('$text', { allowAttributes: 'bold' })`.
>    - Upcast: `<strong>`, `<b>`, `<span style="font-weight:bold">`, `<span style="font-weight:700">` (and `>=600`) → model attribute `bold: true`. Consume `name` for `<strong>` and `<b>`; consume `styles:font-weight` for `<span>`.
>    - Downcast (both data and editing): attribute `bold:true` → `<strong>` (AttributeElement with priority such that nesting with italic produces `<em><strong>...</strong></em>`).
>    - Register `bold` command (a ToggleCommand subclass): walks selection's getValidRanges, if all text already has `bold`, removes it; else sets it. Refresh sets `value: true|false`. Handles collapsed selection: stores attribute on selection for next typing.
>    - Add a keystroke binding `Ctrl+B` → `bold` command.
> 2. `BoldUI extends Plugin`:
>    - Registers a toolbar component `bold` (ToggleButtonView).
>    - Binds `isEnabled`, `isOn` to the bold command's `isEnabled` and `value`.
> 3. `Bold extends Plugin`: requires both.
>
> **Constraints**:
>
> - Use the public Conversion fluent API (`editor.conversion.for('upcast').elementToElement(...)` etc.), not low-level DowncastDispatcher events, except where the spec calls out fallbacks.
> - Toolbar registration via `editor.ui.componentFactory.add('paragraph', ...)`.
> - No DOM access in the plugins; UI changes via View / Template only.
>
> **Edge cases**:
>
> - Bold inside a heading: Schema disallows (we don't have headings yet, but design for the future; ParagraphEditing should leave room).
> - Paste of nested `<strong><strong>x</strong></strong>`: should produce a single `bold: true` attribute.
> - Toggling bold on a selection that partially has bold: should set bold true on the entire selection.
>
> **Out of scope**:
>
> - Italic, Underline, etc. (Phase 1)
> - Headings (Phase 2)
>
> **Validation**:
>
> ```bash
> pnpm typecheck --filter @editor-clone/paragraph --filter @editor-clone/basic-styles
> pnpm test --filter @editor-clone/paragraph --filter @editor-clone/basic-styles --coverage
> pnpm test:fixtures --filter paragraph --filter bold
> pnpm ci:licenses
> pnpm ci:similarity-check
> ```

### Verification Commands (full gate set per PROMPT-MANUAL.md §4 + §7.1)

```bash
pnpm typecheck --filter @editor-clone/paragraph --filter @editor-clone/basic-styles
pnpm test --filter @editor-clone/paragraph --filter @editor-clone/basic-styles --coverage
pnpm test:fixtures --filter paragraph --filter bold      # Gate 4 — REAL FROM THIS SLICE (first feature fixtures land)
pnpm test:schema-regression                              # Gate 3
pnpm test:regression                                     # Gate 5 (stub until P0-S12)
pnpm test:ime                                            # Gate 6
pnpm ci:licenses                                         # Gate 1
pnpm ci:similarity-check                                 # Gate 2
pnpm ci:api-extractor                                    # Public API lock
pnpm build --filter @editor-clone/paragraph --filter @editor-clone/basic-styles
```

---

<a id="p0-s12"></a>

## Slice P0-S12: Typing + Undo + ClassicEditor + first integration demo + two-`EditorState` merge demo + IME corpus

### Pre-conditions

- [ ] P0-S11 merged

### Goals

1. Implement basic Typing: translate `beforeinput` events into Model operations (insert character, delete by selection, delete by codepoint backward/forward) — defers to `CompositionObserver`'s buffer during IME.
2. Implement Undo plugin: hooks into History; produces undo/redo commands and toolbar buttons; per-batch undo (one `Document.change()` = one undo step).
3. Implement `Clipboard` plugin (minimal: plain text paste only; full HTML paste comes Phase 7).
4. Implement `SelectAll` plugin.
5. Implement `Enter` plugin (the Enter key splits the current block).
6. Implement `ClassicEditor` subclass that mounts an editable area, a toolbar, and a Bold button.
7. Build the first integration demo at `apps/playground/slices/P0-S12/index.html` showing all the above.
8. **Build the two-`EditorState` merge demo at `apps/playground/slices/P0-S12/two-state-merge.html`** (REQUIRED): two side-by-side editor instances backed by independent `EditorState`s in the same page; user edits each; a "Merge" button pipes each instance's pending ops through the P0-S04b OT transform pipeline and asserts both reach identical Model JSON. This demo IS the Walking Skeleton's "moment of truth" — without this passing, the skeleton does not walk.
9. **Grow the IME fixture corpus** to cover the boundary-attribute scenarios introduced by the now-real Bold + Typing combination. Minimum: 50 fixtures covering Pinyin, Wubi, Sogou-style segmented composition, Japanese kana→kanji, Korean Hangul jamo combination, all run across all desktop + mobile profiles in `pnpm test:ime`.

### Files this slice MAY create or modify

- `packages/typing/src/**`
- `packages/undo/src/**`
- `packages/clipboard/src/**`
- `packages/select-all/src/**`
- `packages/enter/src/**`
- `packages/classic-editor/src/{classiceditor,classiceditoruiview}.ts`, `index.ts`
- `apps/playground/slices/P0-S12/**`
- `apps/e2e/p0-s12.spec.ts` (Playwright test exercising the demo)

### Files this slice MUST NOT touch

- Already-frozen packages (utils, core, engine, ui, paragraph, basic-styles)

### New dependencies this slice MAY add

- None.

### Spec reference

`specs/phase-0/typing.md`, `specs/phase-0/undo.md`, `specs/phase-0/clipboard-plain.md`, `specs/phase-0/enter.md`, `specs/phase-0/classic-editor.md`

### Acceptance Criteria

1. Demo loads in browser; user can:
   - Type characters into a paragraph
   - Press Enter → new paragraph
   - Select a range, click Bold → text becomes bold
   - Click Bold again → un-bold
   - Press Ctrl/Cmd+Z → undo last operation
   - Press Ctrl/Cmd+Shift+Z → redo
   - Select all (Ctrl/Cmd+A) → entire content selected
   - Paste plain text → text inserted
2. Playwright test `p0-s12.spec.ts` automates the above and captures baseline screenshots across all desktop + mobile profiles.
3. **Two-state merge demo**: two side-by-side editor instances; concurrent edits on each; "Merge" button merges via OT; final Model JSON of both is asserted equal by a Playwright assertion in `p0-s12-two-state-merge.spec.ts`. This test gates the Walking Skeleton's "done" status.
4. **Gate 6 expanded corpus**: the IME fixture corpus has grown to 50+ fixtures, including:
   - Pinyin composition at the trailing edge of a `<strong>` → final text bold
   - Pinyin composition starting INSIDE a `<strong>`, ending OUTSIDE → split into two operations (per architecture §3.6.4 requirement)
   - Pinyin candidate-selection rollback (typing then deleting before commit)
   - Japanese kana → kanji 2-stage commit
   - Korean Hangul jamo combination
   - Sogou IME's segmented mid-composition cursor movement
   - All run cleanly across all desktop + mobile profiles.
5. All earlier slices' tests still pass
6. **All 6 quality gates pass**
7. **§4A self-review then §4B adversarial reviewer** both run (this is the largest slice in Phase 0 — adversarial review is especially important)

### The Prompt

> {COMPLIANCE PREAMBLE}
>
> You are wiring the Walking Skeleton into a real, usable, browser-launchable editor. This is the moment-of-truth slice for Phase 0. Read all of `docs/architecture/Editor-Clone-Architecture.md` Chapter 3 and Chapter 5. Read each of the spec files listed above.
>
> **Typing package** (`@editor-clone/typing`):
>
> 1. `Typing extends Plugin`:
>    - Listens to view `insertText` and `delete` events (from InputObserver's `beforeinput`).
>    - On `insertText`: opens `model.change()`, inserts the text at the model selection (replacing any non-collapsed range).
>    - On `delete`: opens `model.change()`, applies `Writer.remove(...)` on the affected range; for collapsed selections, computes the next codepoint position (respecting Unicode grapheme boundaries via `Intl.Segmenter`).
>    - Preserves selection attributes (e.g., typing after toggling Bold inserts bold text).
>    - Defers everything during composition; uses `CompositionObserver`'s buffer to apply composed text in one operation on `compositionend`.
>
> **Undo package** (`@editor-clone/undo`):
>
> 1. `UndoEditing extends Plugin`:
>    - Maintains two stacks: `undoStack` (batches yet to be undone) and `redoStack` (batches yet to be redone).
>    - On model `change:data` (and not during undo/redo): push the batch onto `undoStack`, clear `redoStack`.
>    - `UndoCommand`: pops `undoStack`, computes the reverse operations (`History.getUndoableOperations(batch)`), applies them within a single change marked with `isUndo: true`, pushes onto `redoStack`. `refresh()` sets `isEnabled = undoStack.length > 0`.
>    - `RedoCommand`: symmetric.
> 2. `UndoUI extends Plugin`: toolbar components `undo` and `redo` with icons.
> 3. `Undo extends Plugin`: requires both.
>
> **Clipboard package** (`@editor-clone/clipboard`):
>
> 1. `ClipboardPipeline extends Plugin`:
>    - On view `paste` event: read text from `event.dataTransfer`; convert to a plain-text DocumentFragment.
>    - Fire model `clipboardInput` event so other plugins (Phase 7+) can transform.
>    - On `copy`/`cut`: serialize the selected fragment via DataController.
>    - For P0-S12, only plain text is supported; HTML paste is stubbed as plain text.
>
> **SelectAll package**:
>
> 1. `SelectAll extends Plugin`: registers `selectAll` command (sets selection to the entire root) and binds `Ctrl+A`.
>
> **Enter package**:
>
> 1. `Enter extends Plugin`: on view `enter` event (from `InputObserver`'s `insertParagraph`), open `model.change()`, run `writer.split` at the selection if inside a block; selection moves to the new sibling.
>
> **ClassicEditor**:
>
> 1. `ClassicEditorUIView extends EditorUIView`: top toolbar + editable wrapper + optional menu bar.
> 2. `ClassicEditor extends Editor`:
>    - Static `create(sourceElementOrData, config)`:
>      - Construct editor.
>      - Instantiate plugins in topological order.
>      - Set initial data (from the source element's innerHTML or from `config.initialData`).
>      - Construct ClassicEditorUIView; attach toolbar; attach editable.
>      - Bind `editor.editing.view.attachDomRoot(uiView.editable.element)`.
>      - Fire `ready`.
>      - Return the editor.
>    - `setData`, `getData`, `execute`, `destroy` standard.
>
> **Demo** at `apps/playground/slices/P0-S12/index.html`:
>
> - Minimal HTML with a `<div id="editor"><p>Hello world.</p></div>`.
> - `main.ts`: imports ClassicEditor + Paragraph + Bold + Typing + Undo + Clipboard + SelectAll + Enter, calls `ClassicEditor.create('#editor', { plugins: [...], toolbar: { items: ['bold', '|', 'undo', 'redo'] } })`.
>
> **Playwright test** at `apps/e2e/p0-s12.spec.ts`:
>
> - Navigates to the dev server URL for the demo.
> - Types text into the editable.
> - Selects a substring.
> - Clicks Bold button.
> - Asserts the editable HTML contains `<strong>` around the selection.
> - Presses Ctrl/Cmd+Z.
> - Asserts no `<strong>` remains.
> - Captures a screenshot for baseline.
>
> **Constraints**:
>
> - All previous gates remain green.
> - Demo must work in Chromium, Firefox, WebKit (Playwright runs all three in CI).
> - No use of `innerHTML` mutation outside of DomConverter.
>
> **Edge cases**:
>
> - Empty editor (one empty paragraph after init).
> - Typing while text is selected: replaces selection.
> - Undo immediately after init: disabled.
> - Multi-step undo: each user gesture (one typed char with autoflush, one Bold toggle) is a separate batch.
> - Composition: pressing dead keys + accent (e.g., `Option+E E` on macOS → `é`) produces a single character, not the dead key intermediate.
>
> **Out of scope**:
>
> - Italic, Underline, etc.
> - HTML paste (Phase 7)
> - Track Changes (Phase 14)
>
> **Validation**:
>
> ```bash
> pnpm typecheck
> pnpm test --coverage
> pnpm test:fixtures
> pnpm test:regression           # includes the new Playwright spec
> pnpm ci:licenses
> pnpm ci:similarity-check
> pnpm build
> pnpm --filter @editor-clone-app/playground dev   # then manually verify the demo
> ```

### Verification Commands (full gate set per PROMPT-MANUAL.md §4 + §7.1)

```bash
pnpm typecheck
pnpm test --coverage
pnpm test:fixtures                # Gate 4
pnpm test:schema-regression       # Gate 3
pnpm test:regression              # Gate 5 — REAL FROM THIS SLICE (Playwright + first demo land)
pnpm test:ime                     # Gate 6
pnpm ci:licenses                  # Gate 1
pnpm ci:similarity-check          # Gate 2
pnpm ci:api-extractor             # Public API lock
pnpm test:browser                 # Gate 7 — browser smoke (7/7 when Chromium installed)
pnpm build
```

### Post-merge actions for Phase 0

- [ ] Tag the repo `v0.0.0-walking-skeleton`
- [ ] Snapshot all `*.api.md` files as the "Phase 0 frozen API surface" — note that `packages/engine/etc/engine.frozen.api.md` (from P0-S04b) is already frozen and will not change in Phases 1-12; only the broader `engine.api.md` evolves
- [ ] Update the README to point to the demo + two-state merge demo
- [ ] Author Phase 1 prompts per `docs/prompts/PROMPT-MANUAL.md` §6 (meta-guide) using the now-real API surface
- [ ] Open a "Phase 13 OT matrix backlog" tracking issue: every `NotYetImplementedError` thrown from `transform()` is a known gap to fill in P13-S01
