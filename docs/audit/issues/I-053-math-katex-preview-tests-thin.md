<!-- SPDX-License-Identifier: MIT -->

# I-053 · `@editor-clone/math`: KaTeX preview / DOM insertion paths under-tested (6 tests / 1480 LOC)

|               |                                                                |
| ------------- | -------------------------------------------------------------- |
| Severity      | 🟧 medium (trust-boundary code with minimal negative coverage) |
| Status        | open                                                           |
| Discovered by | `docs/audit/per-package/technical-writing.md`                  |
| Affects       | `@editor-clone/math`                                              |
| Linked spec   | _none yet_                                                     |

## Observation

`packages/math/` ships **1,480 LOC** and **6 unit tests**. Security-relevant paths:

- `renderMathPreview` → `katex.renderToString` with `trust: false`, `throwOnError: true`
- `createPreviewRawElement` → `DOMParser.parseFromString` over KaTeX HTML → `RawElement._domValue`
- Error preview HTML with escaped source in `errorPreview`

Tests cover: normalization, invalid `\frac{1`, schema/command registration, semantic HTML round-trip, command insert/update, Markdown delimiters, dialog UI presence.

**No table-driven negative tests** for:

- TeX attempting `\href`, `\includegraphics`, `\htmlId` (should fail or strip via KaTeX trust)
- KaTeX output shape regressions after dependency bumps
- `DOMParser` insertion of preview HTML (contrast with `@editor-clone/diagram`, which has explicit `<script>` / `onclick` strip tests)

## Why it matters

Math preview renders untrusted user TeX into live DOM via KaTeX + DOMParser. The `trust: false` contract is correct today but **untested** — a KaTeX option change or parser behavior shift would be silent.

## Audit-side suggestions

1. Add `math-render-preview.test.ts` table-driving 15+ TeX inputs: valid, invalid, empty, over-length, control chars.
2. Assert preview HTML never contains `<script`, `onerror=`, `javascript:` after render.
3. Snapshot KaTeX output for one inline + one block formula to catch dependency drift.
4. Round-trip hostile HTML in data attributes through upcast/downcast.

## Out of scope

- Switching from KaTeX to MathJax.
- Inline TeX editing without dialog (widget model is intentional).

## Promotion path

Test-hardening PR bundled with next math feature touch or standalone security test slice.
