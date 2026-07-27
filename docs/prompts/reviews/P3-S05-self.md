# P3-S05 §4A Self-Review — List Properties (start, reversed)

Date: 2026-06-11  
Scope: `@editor-clone/list-properties`, shared `@editor-clone/list` upcast helper, ClassicEditor/playground toolbar wiring, browser smoke coverage.  
Status: **PASS** after implementation and local gates.

## Slice summary

P3-S05 adds numbered-list properties:

- `listStart` model attribute on `list` containers.
- `listReversed` model attribute on `list` containers.
- numbered-list-only command `listProperties`.
- compact toolbar popover for start/reversed.
- upcast/downcast for `<ol start="..." reversed>`.
- shared list upcast normalization helper exported from `@editor-clone/list` so list-style/start/reversed converters do not fork base list normalization.

## Acceptance mapping

| Requirement                                    | Status | Evidence                                                                                                       |
| ---------------------------------------------- | -----: | -------------------------------------------------------------------------------------------------------------- |
| spec exists for start/reversed                 |   PASS | `specs/phase-3/list-properties.md`.                                                                            |
| model stores start/reversed on list containers |   PASS | `packages/list-properties/src/listpropertiesediting.ts`; schema test covers `listStart` and `listReversed`.    |
| command applies only to numbered lists         |   PASS | `packages/list-properties/src/listpropertiescommand.ts`; package test verifies non-numbered lists are ignored. |
| start can be set and cleared                   |   PASS | command + dialog tests cover `start`, `clearStart`, and empty input clearing.                                  |
| reversed can be set and removed                |   PASS | command, conversion, and browser smoke tests cover `reversed="reversed"`.                                      |
| upcast/downcast round-trips data HTML          |   PASS | unit test round-trips `<ol start="3" reversed="reversed">`.                                                    |
| toolbar surface exists                         |   PASS | `listProperties` component registered and browser smoke drives the popover.                                    |
| P3-S04 upcast duplication not copied again     |   PASS | list normalization helper moved to `@editor-clone/list` and reused by list-style/list-properties.                 |

## §4A Self-Review Pass

### Bloat check

PASS. The feature adds small, single-purpose modules: config normalization, DOM conversion helpers, command, editing, UI, and shared selection. It also reduces future bloat by extracting `normalizeUpcastListItems()` from the list package instead of copying list reconstruction logic into P3-S05.

### Restructure check

PASS. List selection is now shared in `listselection.ts`, preserving P3-S04 todo-list exclusion and avoiding divergent selected-list behavior between marker styles and list properties. The upcast path combines list style plus start/reversed attributes in one highest-priority list-property converter, so list feature slices do not race over the same `<ol>` element.

### Speed check

PASS. Command execution is action-time only and walks selected list containers, not typing text nodes. Downcast listeners run only when `listStart` or `listReversed` changes. No beforeinput/composition hot path was changed.

### Allocation check

PASS. Allocations are bounded to toolbar action or data conversion time: one selected-list array/set, one small dialog DOM, and plain attribute objects during upcast. No per-keystroke allocation was added.

### Correctness / safety check

PASS. `listStart` is normalized to a finite bounded positive integer, `listReversed` follows boolean-attribute semantics, and non-numbered/todo lists are excluded. The command can clear `start` independently from `reversed`, matching HTML semantics.

## Gate evidence

| Gate                                            |            Status | Tail / note                                                                               |
| ----------------------------------------------- | ----------------: | ----------------------------------------------------------------------------------------- |
| `pnpm build`                                    |              PASS | Turbo build: `29 successful, 29 total`.                                                   |
| `pnpm typecheck`                                |              PASS | Turbo typecheck: `57 successful, 57 total`.                                               |
| `pnpm test`                                     |              PASS | Turbo tests: `56 successful, 56 total`; `@editor-clone/list-properties` reports `12 passed`. |
| `pnpm --filter @editor-clone/list-properties test` |              PASS | Focused run: `Tests 12 passed`.                                                           |
| `pnpm test:browser`                             |              PASS | Chromium smoke: `44 passed`; includes list-properties dialog test.                        |
| `pnpm ci:api-extractor`                         |              PASS | API Extractor gate passed; list/list-properties reports updated.                          |
| `pnpm ci:licenses`                              |              PASS | License gate passed; no banned imports/suspicious markers.                                |
| `pnpm ci:similarity-check`                      | PASS (local skip) | Local skip permitted because `ReferenceEditor_CORPUS_PATH` is not mounted; CI remains fail-closed.   |

## Follow-up recommendation

The current popover is intentionally compact and local to the toolbar. If a later phase introduces a shared dialog/focus-trap system, migrate `ListPropertiesDialogView` into that system instead of growing a second modal framework here.
