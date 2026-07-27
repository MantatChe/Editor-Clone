<!-- SPDX-License-Identifier: MIT -->

# I-025 · `@editor-clone/clipboard`: HTML sanitization boundary under-tested (616 LOC / 1 negative case)

|               |                                                             |
| ------------- | ----------------------------------------------------------- |
| Severity      | 🟧 medium (security-sensitive surface; no known bypass yet) |
| Status        | open                                                        |
| Discovered by | `docs/audit/per-package/clipboard.md`                       |
| Affects       | `@editor-clone/clipboard`                                      |
| Linked spec   | _none yet_                                                  |

## Observation

`packages/clipboard/` ships **616 LOC** across 15 source files and **16 test cases**, but direct negative coverage of `sanitizeClipboardHtml` is essentially **one integration test** that pastes `<script>alert(1)</script><p>safe</p>` and expects script removal (`htmlpaste.test.ts:63-67`).

Security-critical modules without dedicated unit suites:

- `sanitizeclipboardhtml.ts` (43 LOC) — DOMPurify wrapper, size guard, wrapper div extraction regex.
- `htmlpasteallowlist.ts` (61 LOC) — explicit tag/attr allowlist including `style`, `href`, `src`, `input`.
- `prepareimportedhtml.ts` (27 LOC) — hook ordering after sanitize.
- `dragdroppipeline.ts` external HTML drop path — reuses sanitize via `prepareImportedHtml` but fixture is happy-path only.

The pipeline correctly sanitizes **before** `editor.data.insertHtml` (`clipboardpipeline.ts:38-42`, `dragdroppipeline.ts:104-109`). `@editor-clone/image` then validates `src` on upcast. The gap is **regression protection on the first gate**.

## Why it matters

Clipboard HTML is the primary XSS ingress for rich-text editors. Allowlist changes (e.g., adding a tag for a new feature) can silently widen the attack surface. Branches that deserve table-driven tests:

| Input class                                       | Expected behavior                                                               |
| ------------------------------------------------- | ------------------------------------------------------------------------------- |
| `<img src="javascript:alert(1)">`                 | tag kept or dropped? src must not enter model as script URL                     |
| `<a href="javascript:alert(1)">x</a>`             | link package may sanitize later; clipboard should not weaken DOMPurify defaults |
| `<p onclick="alert(1)">x</p>`                     | `onclick` not in allowlist → stripped                                           |
| `<p style="background:url(javascript:alert(1))">` | DOMPurify CSS sanitizer behavior — assert safe output                           |
| `<svg/onload=alert(1)>`                           | not in allowlist → removed                                                      |
| `<iframe src="…">`                                | not in allowlist → removed                                                      |
| HTML > maxBytes                                   | throws / rejects via `assertStringSizeWithinLimit`                              |
| Nested `<script>` inside allowed `<table>`        | stripped                                                                        |
| `data-*` attributes                               | `ALLOW_DATA_ATTR: false` → stripped                                             |
| Drop path with hostile HTML                       | same as paste after `prepareImportedHtml`                                       |

Without tests, upgrading DOMPurify or editing `HTML_PASTE_ALLOWED_ATTR` could re-open vectors undetected in CI.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Add `sanitize-clipboard-html.test.ts`** — table-driven unit tests on `sanitizeClipboardHtml()` directly (no editor bootstrap required for most rows).
2. **Add drop-path negative test** in `dragdroppipeline.test.ts` mirroring paste script-strip case.
3. **Document allowlist rationale** in package README — especially why `style` is allowed and which CSS vectors DOMPurify handles.
4. **Optional property test:** random HTML snippets from a small XSS corpus; assert output contains no `<script`, no `onerror=`, no `javascript:` in remaining attributes (define precise invariants).

## Out of scope

- Rich HTML copy/export (copy currently plain-text only).
- Dataprocessor test debt (I-010).
- Office normalizer coverage (separate package audit).

## Promotion path

Pure test-debt with high ROI — same class as I-022 (link URL tests). Can land in one PR without behavior changes. Ideal before any allowlist expansion for new paste features.
