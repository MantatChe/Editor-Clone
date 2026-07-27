<!-- SPDX-License-Identifier: MIT -->

# I-004 — `core` imports controller types from `engine`

**Severity:** 🏗️ architecture (no runtime bug; layering inversion)
**Status:** open
**Discovered by:** `docs/audit/per-package/core.md`
**Density tier (rule v2):** N/A (both packages are 🟧/🟩)
**Affects:** `@editor-clone/core` public type surface; `@editor-clone/engine` `controller/*`.

## Observation

`packages/core/src/editor.ts` imports `controller`, `conversion`, and `model` namespaces from `@editor-clone/engine`:

```ts
import { controller, conversion, model } from '@editor-clone/engine';
// …
readonly data: controller.DataController;
readonly editing: controller.EditingController;
```

So `core` — which is conceptually the abstract layer — depends on `engine` for the controller, conversion, and model types it exposes on its public surface. The conventional layering would be: `core` defines abstract `DataController` / `EditingController` interfaces; `engine` implements them.

In practice today:

- `engine` owns both abstract + concrete forms.
- `core.Editor.data: controller.DataController` ties `core`'s public types to `engine`'s namespace shape.
- `core.execute()` catches `controller.CompositionGuardError`, an engine type, in core code.

This is not a runtime bug — the dependency direction is consistent within the current package graph — but it complicates:

- Plugging in alternative engines (e.g. a future headless / static-renderer engine).
- Bundler tree-shaking (any `import { Editor } from '@editor-clone/core'` drags in `controller` namespace shape).
- Reasoning about the layer diagram in `docs/architecture/Editor-Clone-Architecture.md`.

## Suggested resolution

One of:

1. **(Preferred) Hoist controller / conversion / model interfaces to a new `@editor-clone/core-types` package.** `core` and `engine` both depend on `core-types`; the public type surface lives there. Renaming churn is contained.
2. **Move the controller _interfaces_ into `core` and keep concrete implementations in `engine`.** Bigger churn, but the layer diagram matches the package graph 1:1.
3. **Accept the inversion explicitly** in an ADR ("engine is the home of all editor-shape types; core is a thin lifecycle harness"). Lowest churn; longest-lived debt.

## Linked spec

_(none yet — needs an ADR before any code change)_
