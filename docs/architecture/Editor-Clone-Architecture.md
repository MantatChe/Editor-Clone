# Editor Clone — Underlying Architecture Design

**Version**: 1.0.0
**Last updated**: 2026-06-05
**Status**: Authoritative reference. All implementation prompts must be consistent with this document. Conflicts get resolved by amending this doc first.

---

## Table of Contents

- [Chapter 0 — IP / License Compliance (constitution)](#chapter-0)
- [Chapter 1 — Design Philosophy](#chapter-1)
- [Chapter 2 — Monorepo Layout](#chapter-2)
- [Chapter 3 — Engine Internals](#chapter-3)
- [Chapter 4 — Plugin & Command Protocol](#chapter-4)
- [Chapter 5 — UI Architecture](#chapter-5)
- [Chapter 6 — Collaboration Foundations (OT)](#chapter-6)
- [Chapter 7 — Data Formats and Extensibility](#chapter-7)
- [Chapter 8 — Testing Architecture](#chapter-8)
- [Chapter 9 — Build, Release, and Versioning](#chapter-9)
- [Chapter 10 — Risk Register](#chapter-10)

---

<a id="chapter-0"></a>

## Chapter 0 — IP / License Compliance (constitution)

The constitution lives in `docs/legal/LICENSE-POLICY.md`. This chapter is its **architectural restatement**: every design decision below has been weighed against the constitution, and the constitution wins any conflict.

The decisions in this architecture book that flow directly from the constitution:

1. **No `@reference-editor/*` runtime dependency, ever.** This forces us to fully own the engine.
2. **No `prosemirror-*`, no `lexical`, no `slate` either** — not for licensing reasons (they are MIT) but to keep the clean-room provenance pristine and avoid architectural drift toward a third-party model.
3. **OT is implemented from scratch, not borrowed from `ot.js`/`sharedb`** — same reason; we also need Track Changes compatibility that mature CRDT libs don't natively support.
4. **Every package's `package.json` declares `"license": "MIT"`** and every source file begins with `// SPDX-License-Identifier: MIT`.
5. **The CI pipeline contains the two compliance gates** described in the constitution (Section 6.1 & 6.2 of `LICENSE-POLICY.md`) before any other CI step.

---

<a id="chapter-1"></a>

## Chapter 1 — Design Philosophy

### 1.1 Why not just use `contenteditable` directly?

`contenteditable` is a browser feature that turns any element into a freeform text editor. It is the foundation of every web editor on Earth, but using it raw is unworkable for a serious product because:

- **Browser disagreement**: each browser normalizes the same keystroke (e.g., Enter inside a list item) differently. Output HTML is unpredictable.
- **No transactional model**: a single user gesture (typing `b` then `ackspace`) generates several DOM mutations the editor cannot atomically observe.
- **Selection is fragile**: native `Selection` and `Range` reference DOM nodes that the browser may swap underneath you during composition.
- **No deterministic data model**: you cannot reliably round-trip `setData(html) → getData() === html`.
- **No clean abstraction for collaboration**: OT/CRDT need a normalized, addressable data model.

Therefore we build a **Model** (a normalized tree that we fully own) and a **View** (a virtual representation of the DOM that we render deterministically). The browser's contenteditable still does the heavy lifting of accepting input events and painting; we intercept its events, translate them into Model operations, and then render the resulting Model to View to DOM.

### 1.2 Why a tri-layer Model / View / Editing split?

reference rich-text editor popularized this split for a sound reason: a single tree representation cannot simultaneously satisfy three orthogonal requirements:

| Requirement                                                                    | Best served by                                                                                                 |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Lossless data interchange (HTML I/O, undo/redo, OT)                            | A normalized, schema-validated **Model** with no presentational concerns                                       |
| Efficient, idempotent rendering with widgets, hover highlights, fake selection | A purely presentational **View** tree that may differ from the Model                                           |
| Editing semantics (typing, navigation, collaboration mediation)                | An **Editing** layer that translates user intent into Model operations and binds Model changes to View updates |

The Model knows nothing about pixels. The View knows nothing about schema. The Editing layer is the only place that knows about both.

### 1.3 Why Operational Transformation (OT), not CRDT?

CRDTs (Yjs being the best-known) give wonderful conflict-free guarantees and have superb client-only semantics. We chose OT instead for two project-specific reasons:

1. **Track Changes / Suggestion Mode** requires the editor to remember _who proposed what, when_, and to allow accepting/rejecting individual proposals. OT's history of discrete operations maps to suggestions naturally; CRDT's continuous merge of state does not.
2. **Server-side authority** is desirable for our deployment story (we need an audit trail, server-side hooks, content moderation gates). OT cleanly accommodates a central server that transforms and rebroadcasts operations. CRDT can do this too but loses some of its purity.

The OT engine is **homegrown** (see Chapter 6) and is the highest-risk module in the project. Chapter 10 lists the known traps.

### 1.4 Plugin-first, "nothing is special" doctrine

Every feature — paragraph, bold, even the act of typing — is a Plugin. The Core has no built-in features. This forces clean interfaces (because Core never makes special-case exceptions for any feature) and gives integrators total tree-shake control over their final bundle.

### 1.5 Framework agnosticism

The Engine, UI, and feature packages **never import React/Vue/Angular**. Framework bindings live in dedicated optional packages (`@editor-clone/react`, `@editor-clone/vue`, `@editor-clone/angular`). The core editor must run inside any JS environment that has a DOM (including JSDOM/Happy DOM for tests).

---

<a id="chapter-2"></a>

## Chapter 2 — Monorepo Layout

### 2.1 Tooling

- Package manager: **pnpm** with workspaces
- Task runner: **Turborepo** (caching + topological build orchestration)
- Versioning: **Changesets** (independent versions per package)
- Bundler for libraries: **tsup** (ESM + CJS + .d.ts triple output)
- Bundler for apps/demos: **Vite**
- Type system: **TypeScript 5.x** with `strict: true`, `verbatimModuleSyntax: true`, `moduleResolution: "bundler"`
- API surface lock: **`@microsoft/api-extractor`** generates `<pkg>.api.md` snapshots checked into git

### 2.2 Directory layout

```
editor-clone/
├── package.json                     # workspace root
├── pnpm-workspace.yaml
├── turbo.json
├── tsconfig.base.json
├── .changeset/
├── docs/                            # this directory (you are reading)
├── specs/                           # functional specs (clean-room artifacts)
├── tools/                           # internal scripts (compliance checks, etc.)
├── apps/
│   ├── playground/                  # interactive dev sandbox
│   ├── demo-classic/                # demos for each editor mode
│   ├── demo-inline/
│   ├── demo-balloon/
│   ├── demo-document/
│   └── e2e/                         # Playwright tests run against demos
├── packages/
│   ├── utils/                       # @editor-clone/utils
│   ├── core/                        # @editor-clone/core
│   ├── engine/                      # @editor-clone/engine
│   ├── ui/                          # @editor-clone/ui
│   ├── widget/                      # @editor-clone/widget
│   ├── theme-lark/                  # @editor-clone/theme-lark
│   ├── typing/                      # @editor-clone/typing
│   ├── enter/                       # @editor-clone/enter
│   ├── undo/                        # @editor-clone/undo
│   ├── clipboard/                   # @editor-clone/clipboard
│   ├── select-all/                  # @editor-clone/select-all
│   ├── paragraph/                   # @editor-clone/paragraph
│   ├── basic-styles/                # @editor-clone/basic-styles (Bold, Italic, ...)
│   ├── heading/
│   ├── block-quote/
│   ├── horizontal-line/
│   ├── code-block/
│   ├── alignment/
│   ├── indent/
│   ├── line-height/
│   ├── list/
│   ├── todo-list/
│   ├── list-properties/
│   ├── multi-level-list/
│   ├── link/
│   ├── bookmark/
│   ├── table/
│   ├── table-properties/
│   ├── layout-table/
│   ├── image/
│   ├── image-upload/
│   ├── image-resize/
│   ├── image-caption/
│   ├── image-style/
│   ├── media-embed/
│   ├── paste-from-office/
│   ├── markdown-gfm/
│   ├── general-html-support/        # GHS
│   ├── html-embed/
│   ├── html-comment/
│   ├── source-editing/
│   ├── full-page-html/
│   ├── show-blocks/
│   ├── find-and-replace/
│   ├── autoformat/
│   ├── special-characters/
│   ├── emoji/
│   ├── auto-text-transform/
│   ├── case-change/
│   ├── format-painter/
│   ├── slash-commands/
│   ├── mention/
│   ├── merge-fields/
│   ├── templates/
│   ├── fullscreen/
│   ├── document-outline/
│   ├── table-of-contents/
│   ├── footnote/
│   ├── page-break/
│   ├── pagination/
│   ├── content-minimap/
│   ├── word-count/
│   ├── document-title/
│   ├── email-helper/
│   ├── text-part-language/
│   ├── font/
│   ├── color/
│   ├── highlight/
│   ├── remove-format/
│   ├── style/
│   ├── collaboration-core/          # OT engine, presence, awareness
│   ├── real-time-collaboration/
│   ├── comments/
│   ├── track-changes/
│   ├── revision-history/
│   ├── cloud-services-client/
│   ├── upload-adapter-base64/
│   ├── upload-adapter-simple/
│   ├── asset-manager/               # CKBox-style
│   ├── export-word/
│   ├── export-pdf/
│   ├── import-word/
│   ├── ai-core/                     # provider abstraction
│   ├── ai-chat/
│   ├── ai-quick-actions/
│   ├── ai-review/
│   ├── ai-translate/
│   ├── react/                       # framework adapters
│   ├── vue/
│   └── angular/
└── servers/
    ├── collaboration-server/        # Fastify + WS, runs the OT engine
    ├── export-server/               # PDF / Word generation
    └── ai-gateway/                  # AI provider gateway
```

### 2.3 Package dependency rules (enforced by ESLint plugin)

- `utils` depends on nothing else in the repo.
- `core` depends on `utils` and `engine` (Editor base classes reference engine types for model/conversion).
- `engine` depends on `utils`.
- `ui` depends on `utils` and `core`.
- `widget` depends on `core`, `engine`, `ui`.
- Each feature package may depend on `core`, `engine`, `ui`, `widget`, `theme-lark`, and explicitly declared other feature packages — never reach into a feature's internals without going through its public API.
- Theme packages depend on nothing (pure CSS + token files).
- No feature package may depend on `react`/`vue`/`angular`.

A custom ESLint rule (`@editor-clone/eslint-plugin/no-internal-imports`) enforces these via `package.json` exports and a graph defined in `tools/dependency-rules.json`.

### 2.4 Public API surface

Each package's public API is the union of:

1. its `package.json` `exports` field, AND
2. the symbols declared in its `index.ts`.

Everything else is internal and may be refactored freely. `api-extractor` enforces this by failing CI if a public-surface change is not accompanied by a Changeset entry.

---

<a id="chapter-3"></a>

## Chapter 3 — Engine Internals

This is the most important chapter. The Engine package (`@editor-clone/engine`) contains the Model, the View, the Conversion layer, the Operation algebra, the Differ, and the Schema. Everything else in the project sits on top.

### 3.1 Engine high-level shape

```mermaid
flowchart TB
  subgraph DataPipe ["Data Pipeline"]
    HTML_IN["HTML / Markdown<br/>input"] --> DataProc["DataProcessor<br/>(parse to View)"]
    DataProc --> UpcastData["UpcastDispatcher<br/>(View to Model)"]
    DownCastData["DowncastDispatcher<br/>(Model to View, data variant)"] --> DataProcOut["DataProcessor<br/>(stringify from View)"]
    DataProcOut --> HTML_OUT["HTML / Markdown<br/>output"]
  end

  subgraph EditPipe ["Editing Pipeline"]
    DOM_EV["DOM events<br/>(typing, paste, click)"] --> Obs["Observers"]
    Obs --> CmdLayer["Commands"]
    CmdLayer --> ModelWrite["Model.change()<br/>(writes Operations)"]
    ModelWrite --> OpExec["Operations execute"]
    OpExec --> Differ
    Differ --> DowncastEdit["DowncastDispatcher<br/>(Model to View, edit variant)"]
    DowncastEdit --> ViewRender["Renderer<br/>(View to DOM)"]
    ViewRender --> DOM["browser DOM"]
  end

  Model[("Model<br/>(authoritative tree)")]
  View[("View<br/>(virtual DOM tree)")]

  UpcastData --> Model
  Model --> DownCastData
  ModelWrite --> Model
  Model --> Differ
  DowncastEdit --> View
  View --> ViewRender
```

The two pipelines share the **Model** but each has its own **View** instance. The data pipeline's View is throwaway (constructed per `getData()` call); the editing pipeline's View is long-lived and mirrored to the actual browser DOM.

### 3.2 Model layer

The Model is a tree of **nodes** (`Element` and `Text`), rooted at one or more **Roots**.

#### 3.2.1 Core types

```ts
// pseudocode — actual API designed in Phase 0

abstract class Node {
  readonly parent: Element | null;
  readonly index: number | null;
  readonly offset: number | null;
  // attribute storage
  getAttribute(key: string): unknown;
  hasAttribute(key: string): boolean;
  getAttributes(): IterableIterator<[string, unknown]>;
}

class Text extends Node {
  readonly data: string;          // raw character data
  // intentionally NO setter — Text is immutable; edits produce new nodes
}

class TextProxy {  // a Range over a Text's chars without splitting it
  readonly textNode: Text;
  readonly offsetInText: number;
  readonly data: string;          // a substring
}

class Element extends Node {
  readonly name: string;
  readonly childCount: number;
  getChild(index: number): Node | null;
  getChildren(): IterableIterator<Node>;
  // children only mutate via Operations
}

class RootElement extends Element {
  readonly rootName: string;       // typically "main"
}

class Document {
  readonly roots: Map<string, RootElement>;
  readonly selection: DocumentSelection;
  readonly markers: MarkerCollection;
  readonly version: number;        // monotonically increases with every Operation
  readonly schema: Schema;
  readonly history: History;
  // single mutation entrypoint:
  change<R>(callback: (writer: Writer) => R): R;
  enqueueChange(...)               // for re-entrant edits inside change handlers
  on(event, handler);              // emitter
}

class Position {
  readonly root: RootElement;
  readonly path: readonly number[];  // tree path; offsets at each level
}

class Range {
  readonly start: Position;
  readonly end: Position;
}

class LiveRange extends Range {
  // auto-updates when document mutates
  on('change', handler);
  detach();
}

class Marker {
  readonly name: string;            // namespaced, e.g. "comment:abc123"
  readonly range: LiveRange;
  readonly affectsData: boolean;    // true for things that round-trip to HTML
  readonly managedUsingOperations: boolean;
}
```

#### 3.2.2 Critical invariants

1. **The Model never mutates outside `Document.change()`.** This is enforced by `Writer` being the only object capable of authoring Operations and by `Operations` being the only class that can mutate Element children.
2. **`Document.version` increments by exactly 1 per Operation.** This is the basis of OT.
3. **Adjacent Text nodes with identical attribute sets are illegal.** A normalizer runs at the end of every `change()` to merge them.
4. **A Position's `path` is always valid at the version recorded when the Position was created.** Positions over later versions must be transformed via `Position.transformBy(operation)`.

#### 3.2.3 Schema

The Schema is a declarative ruleset that constrains what trees are valid. Plugins register rules during their `init` phase.

```ts
// pseudocode
schema.register('paragraph', {
  inheritAllFrom: '$block',
});
schema.register('heading1', {
  inheritAllFrom: '$block',
});
schema.extend('$text', {
  allowAttributes: ['bold'],
});
schema.addAttributeCheck(context => {
  // disallow bold inside heading1
  if (context.endsWith('heading1 $text')) return false;
});
```

The Schema answers questions like:

- `checkChild(parent, childName)` → is this child allowed here?
- `checkAttribute(node, attributeName)` → is this attribute allowed on this node?
- `checkMerge(positionToMerge)` → are these two adjacent nodes mergeable?

The Schema is consulted by every Operation before execution. An Operation that would produce a schema-invalid tree is _rejected_ (in development mode it throws; in production it is a no-op and logged).

### 3.3 Operation algebra

Every mutation is one of these Operations:

| Operation                | Effect                                                                             | `getReversed()`                   |
| ------------------------ | ---------------------------------------------------------------------------------- | --------------------------------- |
| `InsertOperation`        | Insert N nodes at a Position                                                       | `RemoveOperation`                 |
| `RemoveOperation`        | Remove a Range of nodes (moves them to a holding "graveyard" root, never destroys) | `ReinsertOperation`               |
| `ReinsertOperation`      | Move nodes back from graveyard                                                     | `RemoveOperation`                 |
| `MoveOperation`          | Move a Range to a Position                                                         | a mirror `MoveOperation`          |
| `AttributeOperation`     | Set/unset an attribute on every node in a Range                                    | a mirror `AttributeOperation`     |
| `RenameOperation`        | Change an Element's `name`                                                         | a mirror `RenameOperation`        |
| `SplitOperation`         | Split an Element at a Position into two siblings                                   | `MergeOperation`                  |
| `MergeOperation`         | Merge two adjacent same-named Elements                                             | `SplitOperation`                  |
| `MarkerOperation`        | Create/move/delete a Marker                                                        | a mirror `MarkerOperation`        |
| `RootAttributeOperation` | Set/unset an attribute on a Root                                                   | a mirror `RootAttributeOperation` |
| `NoOperation`            | Identity (result of certain OT transforms)                                         | `NoOperation`                     |
| `DetachOperation`        | Permanently drop nodes from the graveyard (used at the end of a session)           | irreversible                      |

Every Operation has:

```ts
abstract class Operation {
  baseVersion: number; // document version this op was authored against
  isDocumentOperation: boolean;
  abstract _execute(): void;
  abstract getReversed(): Operation;
  abstract clone(): Operation;
  toJSON(): SerializedOperation;
  static fromJSON(json, doc): Operation;
}
```

`RemoveOperation` moves to graveyard rather than destroying because OT may need to "un-remove" if a concurrent client's operation was authored before the remove and depended on the removed node still existing.

### 3.4 OT transformation matrix

The OT function has signature:

```ts
transform(
  a: Operation,           // operation we're rebasing
  b: Operation,           // operation that already landed first
  context: TransformContext
): Operation[];           // 0, 1, or more operations
```

With 11 operation types (excluding the No-Op identity), the transformation table has 11×11 = 121 cells, but most reduce to a small number of physical handlers. The algorithm structure:

```mermaid
flowchart LR
  Pair[Operation pair a vs b] --> Dispatch[Dispatch by type]
  Dispatch --> AvA[Att vs Att]
  Dispatch --> IvI[Ins vs Ins]
  Dispatch --> IvR[Ins vs Rem]
  Dispatch --> IvM[Ins vs Move]
  Dispatch --> RvR[Rem vs Rem]
  Dispatch --> MvM[Move vs Move]
  Dispatch --> SvS[Split vs Split]
  Dispatch --> MvS[Move vs Split/Merge]
  Dispatch --> Markers[Marker vs anything]
```

Each handler obeys two universal rules:

1. **Inclusion**: if `a` and `b` both apply at the same Position, an `isInclusionRequired` flag in the context decides who "wins" (i.e., whose op stays first). Used to break ties.
2. **Convergence (TP2)**: `transform(a, b)` then applying both must produce the same final state as `transform(b, a)` then applying both in reversed order. This is the second OT correctness property and is the subtlest to enforce.

The handlers are pure functions and exhaustively tested with property-based tests (see Chapter 8).

#### 3.4.1 Two-phase rollout: minimum-viable OT in Phase 0, complete matrix in Phase 13

The full 121-cell matrix is large. But the **shape** of `Operation` and the **wire format** of `transform()` must be frozen on Day 1 — otherwise every later module gets retroactively rewired. To balance this against build-time, OT lands in two phases:

| Phase                            | Scope                                  | Cells covered                                                                                                                                  | Why this subset                                                                                                                                                                                   |
| -------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P0-S04b** "Minimum-viable OT"  | The 6 most-frequent operation pairings | Insert × Insert, Insert × Remove (symmetric), Remove × Remove, Attribute × Attribute, Marker × Insert/Remove/Attribute, NoOperation × anything | These cover ~85% of real-world editing collisions (typing-vs-typing, typing-vs-deletion, formatting-vs-formatting, comment-vs-edit). Sufficient to prove two `EditorState`s can merge end-to-end. |
| **P13-S01** "Complete OT matrix" | The remaining 115 cells                | Move × _, Split × _, Merge × _, Rename × _, RootAttribute × \*, all remaining marker collisions                                                | These appear when complex structural ops (block-split, table-merge) collide with concurrent edits. Less frequent but must be handled before Phase 14 real-time collab ships.                      |

This means **the demo at the end of Phase 0 (slice P0-S12) includes a working two-`EditorState` merge test** — two in-memory `EditorState` instances, each receiving independent operations, then merging via `transform()` and converging to the same JSON. If this test does not pass, the Walking Skeleton is not done.

The `Operation` interface, the wire format, the `transform` signature, the `TransformContext` shape, and the operation-pair dispatch infrastructure are **frozen at end of P0-S04b** and may not change after — only the body of individual `transform_TypeA_TypeB` handlers may be added or refined in P13.

### 3.5 Differ

After each `change()`, the Document emits a `change` event. Subscribers (chiefly the Conversion layer) need a _minimal_ description of what changed. The Differ:

1. Reads the list of Operations that were executed in this change block.
2. Coalesces them into a sequence of higher-level `DiffItem`s: `insert`, `remove`, `attribute`, `marker`.
3. Filters out anything that net-cancelled (e.g., insert+remove of the same range).
4. Reports diff items in document order.

The Conversion layer iterates `DiffItem`s and re-runs the appropriate downcast converters, updating the View tree incrementally.

### 3.6 View layer

The View is a virtual tree mirroring (but never identical to) the DOM. It is purely presentational.

#### 3.6.1 View element kinds

- **`ContainerElement`** — block-level (paragraph, heading, blockquote)
- **`AttributeElement`** — inline formatting wrapper (`<strong>`, `<em>`); these auto-merge when adjacent with same attrs
- **`EmptyElement`** — self-closing (`<img>`, `<br>`)
- **`UIElement`** — non-editable, no model counterpart (selection handles, drag bars). Their DOM children are immune to the Renderer's diffing.
- **`EditableElement`** — contenteditable=true region (a root or a nested editable inside a widget)
- **`RawElement`** — escape hatch; the DOM children are managed entirely by the plugin (e.g., math equations, HTML embed)
- **`Text`** — character data

#### 3.6.2 Renderer

The Renderer reconciles the View with the actual DOM, similar to React's reconciler but specialized:

- It performs **minimal DOM mutations** so the browser's IME / spellcheck / accessibility tree don't get disrupted mid-composition.
- It defers rendering during IME composition (between `compositionstart` and `compositionend`).
- It works with **`DomConverter`**, which knows how to materialize View nodes into actual DOM nodes (handling things like `<br filler>` and zero-width spaces required for empty contenteditable blocks in WebKit/Blink).

#### 3.6.3 View → Model mapping

`Mapper` is the singleton that knows, for every View node, what Model node it corresponds to (and vice-versa). Some View nodes map to no Model node (`UIElement`); some Model nodes map to multiple View nodes (a `link` attribute on text may produce a single `<a>` wrapping multiple Text nodes).

#### 3.6.4 Mobile / Touch / IME — must be designed in from Phase 0

Browsers on mobile (iOS Safari, Android Chrome, Android WebView, in-app browsers like WeChat/Line) and IMEs on every platform present a fundamentally different input model than desktop physical keyboards. **The View layer must abstract these in Phase 0**; retrofitting later requires invasive Engine changes.

##### Observers required from Phase 0 (P0-S06)

| Observer                             | Reflects which native events                                                                                          | Notes                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TouchObserver`                      | `touchstart`, `touchmove`, `touchend`, `touchcancel`, `pointerdown`/`up`/`move` (unified Pointer Events)              | Emits unified `touchStart`/`touchEnd` view events; provides `isPrimary`, `pointerType`, force. Required for widget drag-handles, image resize, table-column-resize on mobile.                                                                                                                                                             |
| `MobileSelectionObserver`            | iOS: `selectionchange` on `document` + `selectionstart`; Android: `selectionchange` + `compositionupdate` interaction | iOS Safari does NOT fire `selectstart` reliably and `selectionchange` fires asynchronously after the magnifier UI completes. This observer debounces and normalizes the timing so the Model sees one clean selection update per gesture.                                                                                                  |
| `CompositionObserver`                | `compositionstart`, `compositionupdate`, `compositionend`                                                             | Mandatory for CJK IMEs (Pinyin, Wubi, Sogou, Japanese IME, Korean IME). The observer maintains a `_composedText` buffer, suppresses all Renderer activity between `start` and `end`, and applies one atomic `InsertOperation` on `compositionend`. Without this, the AST tree corrupts and cursor flies away at any composition boundary. |
| `InputObserver` (uses `beforeinput`) | `beforeinput`, `input`                                                                                                | Provides the unified "what the user is trying to do" intent across keyboard, IME, voice, paste, drag. Many mobile-only intents (voice dictation, swipe-typing) only surface via `beforeinput.inputType`.                                                                                                                                  |

##### Hard requirements for the Composition / IME path (test gate enforced)

1. **No Renderer activity between `compositionstart` and `compositionend`.** The Renderer's `_isComposing` flag suppresses `render()`; mutations queue but never reach the DOM until the IME confirms.
2. **No `selection.setBaseAndExtent` during composition.** Native IMEs own the selection during composition; mutating it disrupts the IME UI and crashes some Chinese IMEs (Sogou, Google Pinyin).
3. **Compositions at attribute boundaries** (e.g., user types Pinyin _next to_ a `<strong>` boundary) must be inserted with the trailing-side attribute set. Test fixture: cursor at end of `<p>Hello <strong>world</strong>|</p>`, IME composes `nihao` → Enter on candidate → committed text must inherit `bold: true` from the trailing strong.
4. **Compositions that span attribute boundaries** are illegal at the Operation level (a single Text node can't have two attribute sets); the observer must split the composition into N operations, one per attribute zone.

##### iOS Safari specifics

- The "magnifier loupe" that appears on long-press fires `selectionchange` continuously while finger moves; debounce to `requestAnimationFrame`.
- `inputmode` attribute on the editable controls keyboard layout (`text`, `url`, `email`, `numeric`, `decimal`, `search`); set per editable region.
- iOS treats `contenteditable` as a form field for autocorrect; `autocorrect="off"` and `autocapitalize="off"` are mandatory unless explicitly enabled.
- Double-tap-to-zoom is killed via `touch-action: manipulation` on the editable.

##### Android specifics

- WebView (Android System WebView, in-app browsers) often lags `beforeinput` support; we feature-detect and fall back to legacy `keydown` + `input` paths.
- Swipe-typing keyboards (Gboard, SwiftKey) commit whole words via a single `input` event with `inputType: 'insertText'`; treat as a one-shot insertion.

##### Test infrastructure (mandatory)

- Playwright projects for: iPhone 15 Pro (WebKit), Pixel 8 (Chromium), iPad Pro (WebKit), generic Android tablet.
- A synthetic IME emitter (`tools/test-helpers/ime-emitter.ts`, authored in P0-S06) that fires `compositionstart`/`update`/`end` events with realistic timing and content. Used by the Composition / IME Regression gate (Gate 6 in PROMPT-MANUAL.md §4).
- A keystroke-replay corpus (`tests/ime-fixtures/`) covering Pinyin (Sogou-style segmented composition), Japanese (multi-stage Hiragana → Kanji), Korean (Hangul jamo combination), 100+ scenarios.

### 3.7 Conversion layer

#### 3.7.1 Upcast (View → Model)

Used by the data pipeline to translate input HTML into Model. Triggered by `editor.setData(html)`:

1. The DataProcessor parses HTML into a View tree.
2. `UpcastDispatcher` walks the View tree depth-first, firing events per element.
3. Converter plugins listen for those events; if interested, they consume the View node and write Model nodes via a `ModelWriter`.
4. `ElementConsumable` tracks which View nodes / attributes have been consumed so multiple converters don't double-handle.

Convenience API:

```ts
editor.conversion.for('upcast').elementToElement({
  view: 'p',
  model: 'paragraph',
});

editor.conversion.for('upcast').attributeToAttribute({
  view: { name: 'span', styles: { 'font-weight': 'bold' } },
  model: { key: 'bold', value: true },
});
```

#### 3.7.2 Downcast (Model → View)

Two flavors:

- **`downcastDispatcher` (data variant)** — for `getData()`. Produces clean, semantic HTML.
- **`downcastDispatcher` (edit variant)** — for the editing View. Produces View nodes that include editing affordances (widget handles, fake selection rectangles, placeholder DOM for empty blocks).

Plugins typically register both:

```ts
editor.conversion.for('dataDowncast').elementToElement({
  model: 'paragraph',
  view: 'p',
});
editor.conversion.for('editingDowncast').elementToElement({
  model: 'paragraph',
  view: (modelElement, { writer }) => writer.createContainerElement('p', { class: 'editor-paragraph' }),
});
```

### 3.8 DataController vs EditingController

| Responsibility                | DataController                          | EditingController               |
| ----------------------------- | --------------------------------------- | ------------------------------- |
| Lifecycle                     | Constructed lazily per get/setData call | Lives for the editor's lifetime |
| View instance                 | Throwaway                               | Persistent; mirrored to DOM     |
| Conversion flavor             | `data*`                                 | `editing*`                      |
| Triggers Renderer             | No                                      | Yes                             |
| Honors Markers' `affectsData` | Only `true` ones                        | All                             |

This split is what makes `editor.getData()` deterministic: it never accidentally serializes editing-only artifacts.

### 3.9 Marker subsystem

Markers are named, named-spaced Ranges that float over the Model. They are the substrate for:

- **Comments** (`comment:<thread-id>`)
- **Track Changes / Suggestions** (`suggestion:<id>`)
- **Find & Replace** (`findResult:<n>`)
- **Mentions** highlighting in collaboration cursors (`presence:<user-id>`)
- **Restricted Editing** mode boundaries

Markers have:

- `affectsData: boolean` — if true, the marker is serialized in `getData()` (e.g., as a `<comment-start>` / `<comment-end>` boundary tag); the upcast then re-creates the marker on load. If false (e.g., search highlights), markers are editing-only.
- `managedUsingOperations: boolean` — if true, marker mutations are wrapped in `MarkerOperation`s and participate in undo/OT. If false (e.g., transient UI highlights), they are out-of-band.

Marker collisions with Operations are handled via dedicated OT handlers (`MarkerOperation × *`).

---

<a id="chapter-4"></a>

## Chapter 4 — Plugin & Command Protocol

### 4.1 Plugin lifecycle

```ts
abstract class Plugin {
  static readonly pluginName?: string;
  static readonly requires?: ReadonlyArray<typeof Plugin>;
  readonly editor: Editor;

  constructor(editor: Editor) {
    /* ... */
  }
  init?(): void | Promise<void>;
  afterInit?(): void | Promise<void>;
  destroy?(): void | Promise<void>;
}
```

Lifecycle:

```
new Editor(config)
  ↓
resolvePluginDependencyOrder()
  ↓
for each plugin: new Plugin(editor)
  ↓
await Promise.all(plugins.map(p => p.init()))
  ↓
await Promise.all(plugins.map(p => p.afterInit()))
  ↓
editor 'ready' event fires
```

`init` is where you register Schema, Conversion, Commands, Observers, and UI components. `afterInit` is for cross-plugin wiring that depends on every plugin having already registered.

### 4.2 ContextPlugin

A `ContextPlugin` is a plugin that operates at the `Context` level (a container for multiple editor instances sharing collaboration state). It is destroyed when the Context is destroyed, not when individual editors are destroyed.

### 4.3 Command protocol

```ts
abstract class Command extends Emitter {
  readonly editor: Editor;
  readonly affectsData: boolean = true;
  isEnabled: boolean = true;
  value: unknown = undefined;
  abstract execute(...args: unknown[]): unknown;
  refresh(): void; // called automatically when selection or document changes
  destroy(): void;
}
```

A Command:

1. Reads `editor.model.document.selection` to decide its `isEnabled` and `value`.
2. On execute, opens a `model.change()` block and writes Operations through a Writer.
3. Never directly touches the View or the DOM.

Each feature typically registers 1-5 Commands. The toolbar binds buttons to Commands via the `ComponentFactory` (Chapter 5).

### 4.4 Plugin dependencies

Plugins declare dependencies via the static `requires` array. The Editor's dependency resolver topologically sorts plugins so dependencies are constructed first.

Example: the `Bold` plugin's `requires` includes `BoldEditing` and `BoldUI` (we split editing logic from UI presentation so the editor can be used headless).

### 4.5 Editor as a façade

```ts
class Editor {
  readonly config: Config;
  readonly plugins: PluginCollection;
  readonly commands: CommandCollection;
  readonly model: Model;
  readonly data: DataController;
  readonly editing: EditingController;
  readonly conversion: Conversion;
  readonly keystrokes: EditingKeystrokeHandler;
  readonly locale: Locale;
  readonly t: (key: string, values?: readonly string[]) => string;
  readonly ui?: EditorUI; // present in standard editor types

  static async create(sourceElementOrData, config): Promise<Editor>;
  setData(data: string): void;
  getData(options?): string;
  execute(commandName, ...args): unknown;
  focus(): void;
  destroy(): Promise<void>;

  // Emitter API
  on(event, handler);
  off(event, handler);
  fire(event, data);
}
```

Editor classes come in flavors (ClassicEditor, InlineEditor, BalloonEditor, DocumentEditor) which differ only in their `EditorUI` subclass and default plugin list.

---

<a id="chapter-5"></a>

## Chapter 5 — UI Architecture

### 5.1 View base class (UI sense, not Engine sense)

Distinct from the Engine View tree, the UI `View` is a thin MVC layer for building DOM widgets imperatively:

```ts
abstract class View extends Emitter {
  element: HTMLElement | null = null;
  template?: Template;
  protected createElement(): HTMLElement;
  render(): void;
  destroy(): void;
}
```

A `Template` is a JSON-like description that includes bindings to observable properties:

```ts
new Template({
  tag: 'button',
  attributes: {
    class: ['ck', 'ck-button', bind.to('isOn', v => v && 'ck-button--on')],
    'aria-pressed': bind.to('isOn'),
  },
  children: [{ tag: 'span', attributes: { class: 'ck-button__label' }, children: [{ text: bind.to('label') }] }],
  on: {
    click: bind.to('execute'),
  },
});
```

Templates re-render only the nodes whose bindings changed (no virtual-DOM diff).

### 5.2 Standard UI components

The `@editor-clone/ui` package ships:

- `ButtonView`, `ToggleButtonView`
- `DropdownView` (with `ListDropdownView`, `ColorPickerDropdownView`, `SplitButtonView`)
- `ToolbarView` (with overflow handling)
- `BalloonPanelView` (positioned with `@floating-ui/dom`)
- `BalloonToolbar`
- `ContextualBalloon` (a stack manager for balloons)
- `DialogView`
- `LabeledFieldView`, `InputView`, `SearchInputView`
- `IconView`
- `SwitchButtonView`
- `MenuBarView`

Each is a `View` subclass exposing observable properties.

### 5.3 ComponentFactory

Plugins register named components into a singleton factory:

```ts
editor.ui.componentFactory.add('bold', locale => {
  const view = new ButtonView(locale);
  const command = editor.commands.get('bold');
  view.set({ label: locale.t('Bold'), icon: boldIcon, tooltip: true, isToggleable: true });
  view.bind('isOn', 'isEnabled').to(command, 'value', 'isEnabled');
  view.on('execute', () => {
    editor.execute('bold');
    editor.editing.view.focus();
  });
  return view;
});
```

The toolbar is configured by name:

```ts
toolbar: {
  items: ['bold', 'italic', '|', 'undo', 'redo'],
}
```

`|` is a separator; `-` would be a line break in a multi-row layout.

### 5.4 Theming

The `@editor-clone/theme-lark` package provides default CSS via CSS custom properties (`--ck-color-base-foreground`, etc.). Integrators can override these globally or per editor via the `:scope` selector.

There is no runtime theming engine; everything is CSS.

### 5.5 Accessibility

- All interactive elements must have ARIA roles and labels.
- Keystroke handler routes shortcuts; bindings are i18n-aware (Cmd vs Ctrl).
- Focus management is a first-class concern: a `FocusTracker` and `FocusCycler` are exported from `@editor-clone/utils`.
- Screen-reader announcements go through an `AriaLiveAnnouncer` singleton.
- A11y testing is via a custom MIT-licensed checker (Phase 0 task); `@axe-core/*` is banned per the constitution.

---

<a id="chapter-6"></a>

## Chapter 6 — Collaboration Foundations (OT)

### 6.1 Conceptual model

```mermaid
sequenceDiagram
    participant A as Client A
    participant S as Server
    participant B as Client B

    A->>A: local change → Operation a@v3
    A->>S: send a@v3
    S->>S: transform a against ops [v3..v5] → a'@v5
    S->>S: apply a' → state @v6
    S-->>A: ack v6
    S->>B: broadcast a'@v5
    B->>B: transform pending local ops against a'
    B->>B: apply a'
```

Each client maintains:

- A **base version** (last server-acknowledged version).
- A **pending queue** of locally-generated, unack'd Operations.
- The **document** (always reflects local state including pending ops).

When the server sends a remote Op `b'`, the client:

1. Transforms `b'` against every pending Op.
2. Applies the transformed `b'` to the document.
3. Transforms the pending Ops against `b'` (for the next round).
4. Increments base version.

### 6.2 Server architecture

The Fastify-based collaboration server:

- One WebSocket connection per editor instance per user
- One **DocumentSession** in-memory object per document, hosting the canonical Document and the OT transform pipeline
- Persistence is _asynchronous_: every N versions or every M seconds, the session snapshots to durable storage (Postgres + S3 for snapshots)
- A reload of a session reads the most recent snapshot + replays subsequent Ops from a journaled log

```ts
class DocumentSession {
  doc: Document;
  baseVersion: number;
  history: SerializedOperation[];
  connectedClients: Map<ClientId, WebSocket>;

  receiveFromClient(op: SerializedOperation, clientBaseVersion: number) {
    const opsAhead = this.history.slice(clientBaseVersion - someAnchor);
    const transformed = opsAhead.reduce((acc, prior) => OT.transform(acc, prior, ctx), parsedOp);
    this.applyAndBroadcast(transformed);
  }
}
```

### 6.3 Presence and awareness

A separate, lightweight pubsub channel (also over the WS) handles:

- Cursor positions of every connected user (translated through Position transformation on each Operation)
- Selection ranges
- "User X is typing"
- User metadata (name, color, avatar URL)

Awareness state is ephemeral: server does not persist it; on reconnection, the client republishes.

### 6.4 Track Changes (Suggestion Mode)

A Suggestion is a Marker plus a piece of metadata:

```ts
type Suggestion =
  | { type: 'insert'; markerName: string; author: string; createdAt: number }
  | { type: 'remove'; markerName: string; author: string; createdAt: number; originalContent: SerializedFragment }
  | {
      type: 'format';
      markerName: string;
      author: string;
      createdAt: number;
      attribute: string;
      before: unknown;
      after: unknown;
    };
```

When Suggestion Mode is on, edits do **not** mutate the Model directly. Instead:

- An "insert" produces a marker around the new text and tags the text with an attribute `suggestion:insert:<id>`.
- A "remove" replaces the targeted range with a marker that visually strikes through but the underlying text remains until the suggestion is accepted.
- Accepting/rejecting suggestions writes the appropriate transforming Operations.

### 6.5 Revision History

Periodically (configurable: per N edits, per M minutes, on save), the server takes a **named revision**: a snapshot of the document at a specific version, optionally with a label and author metadata. The Revision History UI lets users:

- Browse revisions chronologically
- Compare two revisions (diff rendered as Suggestion-style markers)
- Restore a revision (a single Operation that replaces the document)

Revisions are stored as snapshots, not as full operation histories, to bound storage growth.

### 6.6 Cloud Services client (`@editor-clone/cloud-services-client`)

A thin client that:

- Manages the WS connection (using `reconnecting-websocket`)
- Handles auth tokens (issued by the integrator's backend; we never accept raw credentials)
- Multiplexes presence + ops + revisions + comments over a single connection (with channel headers)

The client is server-implementation-agnostic; the wire protocol is documented in `docs/architecture/collab-protocol.md` (to be authored in Phase 13).

---

<a id="chapter-7"></a>

## Chapter 7 — Data Formats and Extensibility

### 7.1 DataProcessor interface

```ts
interface DataProcessor {
  toView(data: string): ViewDocumentFragment;
  toData(viewFragment: ViewDocumentFragment): string;
  registerRawContentMatcher(matcher: MatcherPattern): void;
  useFillerType(type: 'default' | 'marked'): void;
}
```

Implementations:

- `HtmlDataProcessor` — DOMParser-based; uses `dompurify` for paste sanitation
- `MarkdownDataProcessor` — `marked` for parse, custom renderer for stringify
- `XmlDataProcessor` — for editors that need strict XML (rare; used by `full-page-html`)

The editor picks one based on configuration (default: HTML).

### 7.2 General HTML Support (GHS)

GHS is the safety valve for users who need to preserve arbitrary HTML the editor doesn't natively understand. The pattern:

1. The Schema is extended at runtime to allow `htmlContent` attributes on standard model elements (paragraph, span, etc.).
2. The upcast converter, when it encounters an unrecognized element, wraps it in a "ghost" model element whose `htmlContent` attribute stores the original outerHTML.
3. The downcast emits the stored outerHTML verbatim.

GHS is configured with allow/disallow rules so integrators can decide which "unknown" HTML to preserve vs. strip.

### 7.3 Full Page HTML

Replaces the DataProcessor with one that retains `<html>`, `<head>`, `<body>` and their attributes/metadata. The editing pipeline only edits inside `<body>`, but the `<head>` is preserved across round-trips.

### 7.4 Source Editing & Enhanced Source Editing

- **Source Editing** swaps the editable area for a `<textarea>` containing the current `getData()` output. On switch-back, the textarea content is fed through `setData()`.
- **Enhanced Source Editing** is the same but with a CodeMirror-like (MIT-licensed; e.g., `@codemirror/state` + `@codemirror/view`) syntax-highlighted editor and AST validation. (Note: CodeMirror's core packages are MIT — verify each transitive dep before adding.)

### 7.5 HTML Embed

A widget whose model element has an `htmlContent` attribute. The widget's edit-view renders a sandboxed iframe (`srcdoc`) so the embedded markup cannot escape its container; the data-view emits the raw HTML.

### 7.6 HTML Comments

`<!-- ... -->` are normally stripped by DOMParser, but the HtmlDataProcessor can be configured to preserve them as model `HtmlComment` nodes (with `isInline` true) that round-trip cleanly.

---

<a id="chapter-8"></a>

## Chapter 8 — Testing Architecture

### 8.1 The four-tier pyramid

```mermaid
flowchart TB
  E2E["E2E (Playwright)<br/>~5%"] --> Integration["Integration / Demo regression<br/>~15%"]
  Integration --> Fixture["Golden fixtures<br/>(HTML → Model → HTML round-trips)<br/>~30%"]
  Fixture --> Unit["Unit tests (Vitest + happy-dom)<br/>~50%"]
```

### 8.2 Unit tests

- One `*.test.ts` next to each `*.ts`.
- Vitest with `happy-dom` for DOM-touching code; pure-JS code can use Node env.
- Property-based testing via `fast-check` (MIT) for the OT transform matrix.
- Coverage threshold: 90% statements for `@editor-clone/engine` and `@editor-clone/core`; 80% for feature packages.

### 8.3 Fixture tests

For each feature, a `fixtures/` directory contains pairs of files:

```
fixtures/bold/
  ├── simple/
  │   ├── input.html
  │   ├── expected-model.txt        # human-readable model dump
  │   └── output.html
  ├── nested-bold-inside-italic/
  │   ├── input.html
  │   ├── expected-model.txt
  │   └── output.html
  └── empty-bold/
      └── ...
```

A single Vitest spec walks the `fixtures/` directory and asserts:

1. `editor.setData(input.html)` produces a Model that, when dumped, equals `expected-model.txt`.
2. `editor.getData()` (after setData) equals `output.html`.

Golden fixtures are committed as the _expected behavior_ and updated only with a code review.

### 8.4 Integration / Demo regression

- Each feature ships a demo page under `apps/demo-*/<feature>.html`.
- A Playwright job loads each demo, performs a recorded script of interactions, and screenshots the result at known checkpoints.
- Screenshots diff against golden PNGs in `apps/e2e/__snapshots__/`.

This is the gate that catches "AI changed the Engine and broke an unrelated feature" — every prior demo must continue to pass.

### 8.5 E2E

A small set of cross-cutting E2E scenarios:

- Sign in → open document → edit → save → reload → verify content
- Two browsers collaborating on the same document
- Comments + Track Changes flow
- Export to PDF and Word and re-import

### 8.6 The two compliance gates (cross-reference)

In addition to the test pyramid, the CI runs the two compliance gates from `LICENSE-POLICY.md` Section 6 before any other CI step. The PR cannot run tests if the license gate fails.

### 8.7 Performance budgets (mandatory for hot-path modules)

Every slice that touches a "hot path" module must include a `vitest bench` benchmark and stay within the budget below. Regressions beyond 10% require justification + reviewer sign-off.

| Module                               | Benchmark scenario                 | Budget         | Why                                                                      |
| ------------------------------------ | ---------------------------------- | -------------- | ------------------------------------------------------------------------ |
| `Operation._execute`                 | 10,000 single-char inserts         | < 50 ms total  | Typing on a 100k-char doc must feel instant                              |
| `Differ.getChanges()`                | 1,000-op batch                     | < 20 ms        | A large structural edit must coalesce quickly                            |
| `Renderer.render()`                  | 1,000-node mutation reconciliation | < 16 ms        | Stay under one animation frame                                           |
| `Upcast (HtmlDataProcessor → Model)` | 50 KB Word-pasted HTML             | < 100 ms       | Pasting a section from Word can be 50 KB easily                          |
| `Downcast (Model → HTML data)`       | 1,000-paragraph document           | < 50 ms        | `getData()` is called on every autosave                                  |
| `transform(a, b)` (OT)               | 10,000 random op pairs             | < 200 ms total | A reconnecting client may need to rebase against thousands of remote ops |
| `Selection update`                   | 1,000 selection changes            | < 30 ms total  | Mouse drag fires this on every animation frame                           |

Slices that don't touch hot paths are exempt but still subject to the Self-Review Pass (PROMPT-MANUAL.md §4A) — the qualitative leanness/structure review applies to every slice.

### 8.8 The two-stage review discipline (cross-reference)

Every slice concludes with TWO sequential review passes, documented in `PROMPT-MANUAL.md`:

1. **§4A Self-Review Pass** — writer's first-pass cleanup IN the writer's own session. Catches obvious bloat / dead code / premature abstractions before incurring the cost of §4B. Has known confirmation-bias limits; §4B exists because of those limits.

2. **§4B Adversarial Reviewer Pass** (the real teeth) — a brand-new AI session with zero memory of the writer's session, primed with the "merciless senior staff engineer" prompt, ingests the diff + final files + writer's §4A report and produces a structured review with file:line citations. The reviewer's default assumption is that the code has bloat, premature abstractions, hot-path perf misses, allocation waste, and structural awkwardness; rebuttal must be per-finding with concrete analysis. "Looks good to me" is forbidden in §4B output.

Both passes share hard rules:

- NEVER minifies, golfs, or shortens identifiers — readability is sacrosanct.
- NEVER changes the public API of any package (would invalidate the api-extractor lock).
- NEVER introduces dependencies (would require a separate proposal PR).
- After §4A AND after addressing §4B findings, all six gates must be re-run and re-attached green.

Spawning the §4B fresh context (see PROMPT-MANUAL.md §4B.2):

- Cursor IDE: `Task` tool with `subagent_type="generalPurpose"`
- Chat client: open a brand-new chat session
- CI / scripted: fresh API call to the LLM provider with no conversation history
- Recommended (not required): use a different model family for §4B than §4A to break shared-model blind spots

The §4B reviewer report is committed to `docs/prompts/reviews/P{phase}-S{slice}-rN.md` for audit. Quarterly, the lead engineer samples 10 random reviewer reports to detect rubber-stamping or persistent reviewer/writer disagreement patterns.

---

<a id="chapter-9"></a>

## Chapter 9 — Build, Release, and Versioning

### 9.1 Per-package build

Every package has identical `tsup.config.ts`:

```ts
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  treeshake: true,
});
```

Turbo's `build` task depends on upstream packages' `build`, so a topological build is automatic.

### 9.2 CSS bundling

Each package may ship `dist/styles.css`. Integrators import them explicitly. We do NOT lazy-inject styles (avoids CSP nightmares).

### 9.3 Versioning

- **Changesets** drives all versioning.
- Independent versions per package (no monorepo-wide lockstep).
- Versions follow semver, with `0.x` for the first ~12 months.
- Breaking changes to a package's public API require a major bump and entry in `CHANGELOG.md`.
- Internal-only refactors are not Changesets at all.

### 9.4 Release pipeline

GitHub Actions on `main`:

1. Compliance gates (license + similarity)
2. Lint + typecheck
3. Build all packages
4. Unit + fixture tests across Node 20/22 and Linux/macOS/Windows
5. E2E (Linux only; Chromium + Firefox + WebKit)
6. If a Changesets release PR is open, publish to npm with provenance

### 9.5 Documentation site

`apps/docs-site` (Astro or Vitepress, both MIT) renders `docs/**` plus generated API docs from `api-extractor`'s output. Hosted at the project's domain.

---

<a id="chapter-10"></a>

## Chapter 10 — Risk Register

The known traps. AI agents and human contributors must review this before working on the relevant module.

| #   | Module                                     | Risk                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Mitigation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | OT transform matrix                        | A single missing convergence case can corrupt collaborated documents.                                                                                                                                                                                                                                                                                                                                                                                                  | Property-based testing of every operation pair with random sequences; fuzz harness in CI; opt-in server-side rollback to last good version.                                                                                                                                                                                                                                                                                                                                                                |
| R2  | IME / Composition                          | CJK / South-Asian input methods produce series of DOM mutations + temporary nodes between `compositionstart` and `compositionend`. Naive interception loses user input or crashes the AST. Boundary composition (typing IME _next to_ a `<strong>` boundary) is the single most-bugged scenario in every web editor.                                                                                                                                                   | Per §3.6.4: `CompositionObserver` mandatory in Phase 0 (P0-S06). Renderer suppresses all DOM mutation between start/end. Atomic InsertOperation on commit. Selection is _never_ programmatically set during composition. **Composition / IME Regression test gate** (Gate 6 in PROMPT-MANUAL.md §4) enforced on every slice that touches text input or the View layer. IME keystroke-replay fixture corpus covers Pinyin, Wubi, Sogou IME, Japanese kana → kanji, Korean Hangul; CI runs them on every PR. |
| R3  | Paste from Office                          | Word HTML contains thousands of MSO-specific styles, lists rendered as paragraphs with `mso-list:`, and bizarre nested tables.                                                                                                                                                                                                                                                                                                                                         | A dedicated normalizer pipeline; clean-room reimplementation (do NOT read any existing implementation's source). Property-tested against a fixture corpus of real Word-pasted clipboard contents (synthesized from Word saved as HTML in a controlled environment).                                                                                                                                                                                                                                        |
| R4  | Contenteditable browser quirks             | Safari, Firefox, Chromium each have unique edge cases (empty contenteditable needs `<br data-ck-filler>` in some, zero-width space in others).                                                                                                                                                                                                                                                                                                                         | The DomConverter has per-browser branches, tested in Playwright on all three engines.                                                                                                                                                                                                                                                                                                                                                                                                                      |
| R5  | Undo/Redo across collaboration             | A user's undo should only revert their own changes, not collaborators'.                                                                                                                                                                                                                                                                                                                                                                                                | Maintain per-user history stacks; each undo Operation is OT-transformed against intervening collaborator ops.                                                                                                                                                                                                                                                                                                                                                                                              |
| R6  | Markdown round-trip lossiness              | Markdown cannot express everything HTML can (e.g., colspan).                                                                                                                                                                                                                                                                                                                                                                                                           | Document the lossy mapping; warn users when content will be downgraded.                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| R7  | General HTML Support × Schema              | A user might use GHS to inject elements that break a feature's schema assumption (e.g., `<span>` containing a block-level element).                                                                                                                                                                                                                                                                                                                                    | GHS's allow rules are strict by default; integrators must explicitly opt into permissive modes; runtime schema check rejects invalid trees.                                                                                                                                                                                                                                                                                                                                                                |
| R8  | License contamination via AI training data | An AI agent might recall a ReferenceEditor snippet from training data and produce code suspiciously similar.                                                                                                                                                                                                                                                                                                                                                                      | The compliance preamble in every prompt; the `jscpd` similarity gate; manual spot review of low-level engine code.                                                                                                                                                                                                                                                                                                                                                                                         |
| R9  | Track Changes consistency                  | Two collaborators each leaving suggestions on overlapping ranges → who wins?                                                                                                                                                                                                                                                                                                                                                                                           | Suggestions never destructively overwrite each other; the second one becomes a "sub-suggestion" inside the first; UI surfaces the conflict for human resolution.                                                                                                                                                                                                                                                                                                                                           |
| R10 | Large document performance                 | Pasting a 50-page document or loading a long doc must not freeze the UI.                                                                                                                                                                                                                                                                                                                                                                                               | Conversion runs in chunks via `requestIdleCallback`; the Renderer batches mutations per animation frame; long lists virtualize their downcast output (Phase 3 design problem).                                                                                                                                                                                                                                                                                                                             |
| R11 | Mobile / Touch                             | iOS Safari and Android Chrome (incl. in-app browsers like WeChat / Line / WeChat Mini-Program WebView) use a fundamentally different selection model from desktop. The iOS magnifier loupe, long-press selection, swipe-typing keyboards, and pull-down-to-refresh gestures all produce events the desktop path never sees. If `TouchObserver` and `MobileSelectionObserver` are not in the View layer from Day 1, the editor literally cannot accept input on mobile. | Per §3.6.4: `TouchObserver` and `MobileSelectionObserver` are mandatory Phase 0 deliverables (P0-S06). Playwright mobile-emulation profiles (iPhone 15 Pro WebKit, Pixel 8 Chromium, iPad Pro, Android tablet) run as part of `test:regression` from Phase 0 onward, not deferred to Phase 4. Specific mobile-focused features (touch-friendly toolbar, bottom sheets) can ship later, but the input-handling foundation cannot.                                                                           |
| R12 | Export to PDF fidelity                     | The PDF generator must render every feature, including fancy ones (tables with merged cells, footnotes, page breaks).                                                                                                                                                                                                                                                                                                                                                  | A snapshot-test suite where each feature's demo content is exported and the resulting PDF compared structurally (not pixel-by-pixel).                                                                                                                                                                                                                                                                                                                                                                      |

---

## Appendix A — Glossary

- **Model**: the authoritative tree of editable content. Lives in `@editor-clone/engine`. Mutated only by Operations.
- **View**: the virtual presentation tree, mirroring (not identical to) the DOM.
- **Operation**: an atomic, reversible, OT-transformable mutation of the Model.
- **Differ**: produces a minimal change description from a batch of Operations.
- **Schema**: declarative rules constraining valid trees.
- **Marker**: a named, namespaced LiveRange used for comments, suggestions, search highlights, etc.
- **Conversion**: bidirectional mapping between Model and View, configured per direction (upcast, downcast) and per pipeline (data, editing).
- **DomConverter**: the View-to-real-DOM materializer, handling browser quirks.
- **Renderer**: reconciles the View tree with the real DOM.
- **Plugin**: a lifecycle-bound piece of feature code; the only kind of code that may register schema/converters/commands/UI.
- **Command**: a named, dispatchable operation against the editor; the public action API.
- **Widget**: a non-editable structure embedded in editable content (image, table, embed). Implemented via `UIElement` and `RawElement`.

## Appendix B — Cross-references to LICENSE-POLICY.md

| LICENSE-POLICY section             | Architectural touchpoint                                                                                                            |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| §1 Project self-license (MIT)      | Every package's `package.json` `"license": "MIT"`; every source file's SPDX header                                                  |
| §2 Class A/B/C information sources | This chapter set's restriction: no ReferenceEditor source ever; concepts only from public docs                                                 |
| §3 Clean-room workflow             | The `specs/` directory format; the Plugin authoring guide in Chapter 4                                                              |
| §4 ALLOWED-DEPENDENCIES            | The exhaustive list of permitted npm packages; cross-referenced in §2.1 (tooling) and §6.6 (`reconnecting-websocket`) and Chapter 9 |
| §5 BANNED-DEPENDENCIES             | Explicitly excludes `@axe-core/*`; we author our own a11y checker per Chapter 5.5                                                   |
| §6 CI compliance gates             | Chapter 8.6 (testing) and Chapter 9.4 (release) integrate these gates before any other CI work                                      |
| §8 AI prompt compliance preamble   | Every slice prompt in `docs/prompts/` embeds this verbatim                                                                          |
