<!-- SPDX-License-Identifier: MIT -->

# I-055 · `block-toolbar` hardcodes block-link upcast to `p` + `h1–h6`

|               |                                                          |
| ------------- | -------------------------------------------------------- |
| Severity      | 🟧 medium (round-trip gap for custom blocks)             |
| Status        | open                                                     |
| Discovered by | `docs/audit/per-package/contextual-ui.md`                |
| Affects       | `@editor-clone/block-toolbar`                               |
| Linked spec   | _none yet_                                               |
| Related       | I-019 (same `UPCAST_BLOCKS` pattern in block-formatting) |

## Observation

`BlockToolbarEditing._registerBlockLinkUpcast` loops:

```ts
const UPCAST_BLOCKS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;
```

Only these view element names pick up `data-editor-clone-block-id` / `id` on upcast into model `BLOCK_LINK_ID_ATTRIBUTE`.

Downcast writes `id` + data attribute for any `$block` with the attribute — **asymmetric**. A `<blockquote data-editor-clone-block-id="…">` or custom block id in HTML is dropped on import.

`modelNameForViewName` maps `p` → `paragraph`, `hN` → `headingN` — same hardcoded view-name coupling flagged in I-019.

## Why it matters

Block deep-linking is a block-toolbar feature. Hosts using custom block types (callouts, admonitions, code blocks as link targets) lose stable IDs on paste/import even though the schema allows the attribute on `$block`.

## Audit-side suggestions

1. Upcast via schema: for any registered `$block` view mapping, read block-link id attribute (like alignment's universal `$block` attribute pattern, but without I-019's hardcoded list).
2. Or extend upcast using `schema.getDefinitions()` filtered by `isBlock`.
3. Table-drive round-trip tests for block-link id on non-paragraph blocks.

## Out of scope

- Changing block-link id normalization (`normalizeBlockLinkId` is already strict).

## Promotion path

Fix alongside I-019 remediation — shared helper for "all schema-registered blocks" upcast.
