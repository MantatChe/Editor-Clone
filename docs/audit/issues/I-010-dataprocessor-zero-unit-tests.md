<!-- SPDX-License-Identifier: MIT -->

# I-010 · `dataprocessor/` has zero direct unit tests

|               |                                                        |
| ------------- | ------------------------------------------------------ |
| Severity      | 🚨 critical (security + correctness, untested surface) |
| Status        | open                                                   |
| Discovered by | `docs/audit/per-package/engine-dataprocessor-misc.md`  |
| Affects       | `@editor-clone/engine` (`dataprocessor/*`)                |
| Linked spec   | _none yet_                                             |

## Observation

`packages/engine/src/dataprocessor/` (6 files, ~699 LOC) is the HTML-string ↔ view-fragment boundary. Every byte of untrusted HTML coming into the editor — `editor.setData(html)`, paste, `insertHtml(...)` — passes through this layer for sanitization, parsing, and tree walking. Every byte going out — `editor.getData()` — passes through `HtmlWriter` for serialization and escape.

`packages/engine/tests/dataprocessor/` **does not exist**. There are zero direct unit tests for:

- `HtmlDataProcessor.toView` — DOMPurify config, `_neutralizeForbiddenSubresourceUrls` pre-sanitize pass, `_stripForbiddenNodes` defense-in-depth pass, wrapper-div unwrap, raw element matcher, filler `<br>` mode
- `HtmlDataProcessor.toData` — round-trip through `HtmlWriter`
- `HtmlWriter` — text escape (`&` `<` `>` `\u00A0` → entities), attribute escape, void-tag handling, raw element passthrough, HTML comment view → real comment serialization
- `assertHtmlInputWithinLimits` — bytes/nodes/depth enforcement, regex-based raw HTML pre-scan
- `assertViewFragmentWithinLimits` — iterative depth-first walk with depth limit
- `normalizeDataInputLimits` — prototype-pollution defense (`__proto__`, `constructor`, `prototype` keys rejected)
- `encodeHtmlComments` / `formatHtmlComment` / `decodeHtmlCommentAttribute` — span-placeholder round-trip
- `isConditionalHtmlComment` — IE conditional comment detection

Indirect coverage exists via:

- `packages/engine/tests/controller/inputlimits.test.ts` (5 cases) — exercises the input-limit branch but not from the dataprocessor side
- `packages/engine/tests/controller/controller.test.ts` (30 cases) — high-level `set` / `get` round-trip
- Some feature packages exercise specific data-attribute round-trips, but no systematic test

So functionally the code is in the loop and presumably mostly works. But the **most security-sensitive layer of the editor has no targeted regression tests** — a config change in DOMPurify version, a regex tweak to `_neutralizeForbiddenSubresourceUrls`, or a tweak to the wrapper-div unwrap logic could silently regress XSS protection.

## Why it matters

Sanitization regressions are catastrophic and frequently silent. The pattern at every other rich-text editor that has lived for years:

- v1 ships with sanitization
- v1.1 adds a "small" config change to allow some new attribute
- v1.2 onwards the editor is vulnerable to XSS via that attribute's parser quirks

Without targeted tests asserting specific dangerous payloads are stripped, this layer cannot be confidently upgraded. The lack of tests is also a regression-trap: any future maintainer touching DOMPurify version or the strip-forbidden logic will not get feedback that they've weakened the defense.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Create `packages/engine/tests/dataprocessor/`** with at minimum:
   - `htmldataprocessor.sanitization.test.ts` — corpus of known dangerous payloads (the OWASP XSS Filter Evasion Cheat Sheet, mXSS samples), assert each is stripped or neutralized
   - `htmldataprocessor.roundtrip.test.ts` — view fragment → HTML → view fragment idempotency
   - `htmlwriter.test.ts` — text escape, attribute escape (single quotes vs double quotes vs `<`), void tags, raw element passthrough, comment view → comment
   - `inputlimits.test.ts` — byte / node / depth enforcement at the boundaries; `Object.freeze` defaults; prototype-pollution rejection on `normalizeDataInputLimits`
   - `htmlcommentutils.test.ts` — encode/decode round-trip, IE conditional comment stripping, special characters in comment bodies
2. **Snapshot DOMPurify version output** — pin a small corpus of `dirty → clean` transformations to a snapshot, so a DOMPurify upgrade surfaces every behavior change explicitly.
3. **Add a "DOMPurify config self-test"** asserting the `ADD_ATTR` list contains exactly the expected `data-editor-clone-*` attributes (so accidentally removing one is caught).
4. **Add a fuzz test** generating random HTML strings up to a budget and asserting the output is parseable HTML5 (no unbalanced tags, no naked `<`).
5. **Audit `escapeText`** explicitly: the current implementation does `&`, `<`, `>`, `\u00A0` but not `"` or `'`. This is correct per HTML5 text content rules, but the test would document the intent.

## Out of scope

- Adopting a different sanitizer. DOMPurify is the right choice; the issue is test coverage, not vendor selection.
- Stricter sanitization rules. Configurability already exists via `HtmlDataProcessorOptions`.

## Promotion path

This is a maintenance-quality slice. Most natural home: `specs/phase-<N>/dataprocessor-test-coverage.md`. Should land before any phase that touches sanitization config (e.g. adding new feature packages that need new `data-*` attribute allowances).
