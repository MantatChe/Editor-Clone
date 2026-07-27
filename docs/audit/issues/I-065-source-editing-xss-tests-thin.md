<!-- SPDX-License-Identifier: MIT -->

# I-065 · `@editor-clone/source-editing`: HTML apply path lacks XSS negative tests; enhanced validation is script-only

|               |                                                                |
| ------------- | -------------------------------------------------------------- |
| Severity      | 🟧 medium (dataprocessor is backstop; behavior unproven in CI) |
| Status        | open                                                           |
| Discovered by | `docs/audit/per-package/html-md-io.md`                         |
| Affects       | `@editor-clone/source-editing`                                    |
| Linked spec   | _none yet_                                                     |

## Observation

`packages/source-editing/` (761 LOC, 9 tests) implements two apply paths:

1. **Plain mode** — `SourceEditingController.exit()` calls `editor.setData(textarea.value)` with no pre-validation.
2. **Enhanced mode** — `validateHtmlSource()` then `setData()` (`enhancedsourceeditingcontroller.ts:67-74`).

Both ultimately rely on `HtmlDataProcessor.toView()` (DOMPurify) on apply. That is architecturally correct, but **CI never asserts it**.

**`validateHtmlSource`** (`validatehtmlsource.ts:14-16`) rejects only `<script\b` — not `onerror`, `onload`, `javascript:` URLs, `<iframe>`, etc. Enhanced mode presents a validation gate that appears stronger than it is.

**Existing tests** (`sourceediting.test.ts`, `enhancedsourceediting.test.ts`): round-trip fixtures, textarea edit apply, enhanced script-tag rejection. **Zero tests** for plain-mode apply with hostile HTML or enhanced apply with non-script XSS vectors.

## Why it matters

Source editing is an explicit **sanitizer bypass at the UX layer** — users edit raw HTML and expect apply to be safe. Regressions in DOMPurify config, dataprocessor options, or a future "trusted source mode" flag would be silent without negative tests. Enhanced validation's script-only check may mislead integrators into disabling other defenses.

Branches deserving table-driven tests:

| Input in textarea/modal               | Expected after apply         |
| ------------------------------------- | ---------------------------- |
| `<script>alert(1)</script>`           | stripped (plain + enhanced)  |
| `<img src=x onerror=alert(1)>`        | stripped or inert            |
| `<a href="javascript:alert(1)">x</a>` | href removed or link dropped |
| `<iframe src="evil">`                 | stripped                     |
| `<svg/onload=alert(1)>`               | stripped                     |
| Valid `<p>Hello</p>`                  | preserved                    |

## Audit-side suggestions

1. Add `source-editing-security.test.ts` for plain mode apply negatives.
2. Mirror cases for enhanced mode — assert `validateHtmlSource` alignment or document that it is intentionally script-only with dataprocessor as backstop.
3. Consider shared validation helper used by both modes (even if enhanced adds script pre-check).
4. Cross-link with I-010 (dataprocessor direct tests) and I-025 (clipboard sanitize tests).

## Out of scope

- CodeMirror vs textarea UX.
- IME behavior during source edit — not security.

## Promotion path

Test-only slice with high ROI; can land alongside next dataprocessor hardening work.
