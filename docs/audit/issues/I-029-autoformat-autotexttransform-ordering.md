<!-- SPDX-License-Identifier: MIT -->

# I-029 · `autoformat` and `auto-text-transform` both rewrite on `change:data` with no ordering contract

|               |                                                           |
| ------------- | --------------------------------------------------------- |
| Severity      | 🟧 medium (latent interaction bugs on shared keystrokes)  |
| Status        | open                                                      |
| Discovered by | `docs/audit/per-package/productivity.md`                  |
| Affects       | `@editor-clone/autoformat`, `@editor-clone/auto-text-transform` |
| Linked spec   | _none yet_                                                |

## Observation

Both plugins register on `editor.model` `'change:data'` at default listener priority:

- **`AutoformatEditing`** (`autoformatediting.ts:52-85`) — matches `**`, `*`, `#`, ` ``` ` suffixes; applies bold/italic/heading/codeBlock.
- **`AutoTextTransformEditing`** (`autotexttransformediting.ts:34-55`) — matches `(c)`, fractions, `...`, `--- ` / `-- `, straight quotes; replaces suffix with typographic equivalents.

Shared guards: `_applying` re-entrancy flag, `isComposing` skip, collapsed selection only, code-context skip. **Neither plugin knows the other exists.** Listener order follows plugin init order (depends on `requires` graph and bundle order).

## Why it matters

On a single `change:data` tick both listeners may run sequentially and each may enqueue a model change:

| User types                 | auto-text-transform   | autoformat                                    | Risk   |
| -------------------------- | --------------------- | --------------------------------------------- | ------ |
| `(c)` at end               | `(c)` → `©`           | no match                                      | Low    |
| `**` then later `**`       | no match until closed | bold apply                                    | Low    |
| `--- ` at block start      | em dash + space       | could also match block rules if offset aligns | Medium |
| `"` inside `**bold**` path | curly quote           | delimiter parsing sees transformed quote      | Medium |

There is no documented "transformers run in this order" contract and no integration test asserting both plugins loaded together.

## Audit-side suggestions

1. Introduce a shared **text-transform pipeline** (single `change:data` listener) where rules declare priority and mutual exclusion.
2. Short-term: document plugin load order requirement in both package READMEs; add one integration test with both plugins enabled typing `(c) ` and `**x**`.
3. Consider merging auto-text-transform rules into autoformat as a second matcher phase with explicit ordering: symbols → block triggers → inline markdown.

## Out of scope

- Extending autoformat with `>`, list, or autolink triggers.
- I-028 helper extraction (orthogonal but complementary).

## Promotion path

Spec a `TextTransformPipeline` plugin in `@editor-clone/typing` or a thin `@editor-clone/text-transform` coordinator; migrate both plugins as rule providers. Medium slice.
