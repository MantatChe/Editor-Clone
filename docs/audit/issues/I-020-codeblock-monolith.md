<!-- SPDX-License-Identifier: MIT -->

# I-020 · `code-block` is a 1.9 kLOC monolith mixing 4 unrelated responsibilities

|               |                                                                     |
| ------------- | ------------------------------------------------------------------- |
| Severity      | 🟨 minor (maintainability + private-API leak)                       |
| Status        | open                                                                |
| Discovered by | `docs/audit/per-package/block-formatting.md`                        |
| Affects       | `@editor-clone/code-block`, `@editor-clone/engine` (private-API exposure) |
| Linked spec   | _none yet_                                                          |

## Observation

`packages/code-block/src/codeblockediting.ts` is **513 LOC** in a single file and handles four loosely-coupled responsibilities:

1. **Schema + conversion + commands** (~200 LOC) — `CODE_BLOCK_MODEL` registration, language attribute, two-tier downcast, `codeBlock` command, `codeBlockMetadata` command.
2. **Input handling** (~50 LOC) — Enter → `\n` substitution, Tab/Shift+Tab → multi-line indent/dedent, IME guards.
3. **Syntax highlighting** (~140 LOC) — CSS Custom Highlight API probing, per-instance registry namespacing (`editor-code-${counter}-${kind}`), tokenizer integration via `syntax/tokens.ts`, `MAX_HIGHLIGHT_RANGES = 2000` DoS guard, `<style>` element injection, microtask + rAF scheduling.
4. **Metadata controller wiring** (~30 LOC) — title + line-numbers DOM overlay refresh scheduling.

The whole package is 1,872 LOC across 18 files. Subdirectories `metadata/` (controller + styles + utils + options) and `syntax/` (tokenizer) further partition the work, but the top-level `codeblockediting.ts` orchestrates all four.

**Private-API leak**: line 309 reads the DOM root via underscore-prefixed engine internals:

```ts
const viewDocument = this.editor.editing.view as typeof this.editor.editing.view & {
  _getRenderer?: () => { _getDomRoot?: () => HTMLElement | null } | null;
};
return viewDocument._getRenderer?.()?._getDomRoot?.() ?? null;
```

These are not part of the engine's public API. A refactor of the renderer's internals would silently break syntax highlighting.

## Why it matters

- **Reviewability**: a single 513-line file with 4 concerns is harder to review. Pre-commit hooks running on edited regions will flag false positives. PR-level diffs span unrelated concerns.
- **Test isolation**: 14 tests for the whole package are mostly in `codeblockediting.test.ts`. The `metadata/` and `syntax/tokens.ts` subdirectories have effectively no direct unit tests because they're hidden behind the monolith.
- **Plugin opt-out**: a host that wants the code-block model + commands but doesn't want syntax highlighting (e.g. for SSR performance, or because their CSP forbids inline `<style>`) can't opt out. The highlighting is wired unconditionally inside `init()`.
- **Private-API brittleness**: any renderer refactor that renames or removes `_getRenderer` / `_getDomRoot` silently breaks highlighting at runtime, no compile error.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Split into three plugins, all in the same package**:
   - `CodeBlockEditing` — schema, conversion, `codeBlock` + `codeBlockMetadata` commands, input handling. ~250 LOC.
   - `CodeBlockSyntaxHighlight` — listens to view changes, applies CSS Custom Highlight API. Depends on `CodeBlockEditing` via `requires`. ~150 LOC.
   - `CodeBlockMetadataOverlay` — title + line-number DOM overlays. Depends on `CodeBlockEditing`. ~80 LOC.
   - `CodeBlock` (the existing aggregate) requires all three.
2. **Each plugin opt-out-able**: a host can pass `CodeBlock` (full) or `CodeBlockEditing` (data-only, no highlighting/overlays) to `editor.config.plugins`.
3. **Engine exposes `editor.editing.view.getDomRoot(rootName?: string): HTMLElement | null`** — public API. Migrate the `_getRenderer()._getDomRoot()` private call. **Pairs with I-009** (mobile observers not wired) and **I-011** (selection bridge split) — all three want a cleaner public surface on `editing.view`.
4. **Document `syntax/tokens.ts`** independently — it's potentially reusable (e.g., search-and-replace highlighting, diff highlighting) but currently buried inside the code-block package. Could move to `@editor-clone/utils/syntax` or its own package.

## Out of scope

- Replacing the custom tokenizer with Prism. The `prismjs.d.ts` type stub suggests it was considered; the current custom impl is simpler and ships with zero runtime deps.
- Falling back to view-side wrapping (e.g., `<span class="token-keyword">`) when CSS Custom Highlight API is unavailable. That's a feature, not a refactor.

## Promotion path

Pure refactor; no observable user behavior change. Most natural home: `specs/phase-<N>/code-block-split.md`. Could land any time. Pairs naturally with the `editing.view` public-API surfacing work (would unblock removing the `_getRenderer` hack).
