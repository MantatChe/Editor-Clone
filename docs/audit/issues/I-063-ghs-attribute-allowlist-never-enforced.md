<!-- SPDX-License-Identifier: MIT -->

# I-063 · `@editor-clone/general-html-support`: attribute/class/style allowlist declared but never enforced

|               |                                                               |
| ------------- | ------------------------------------------------------------- |
| Severity      | 🚨 critical (misleading security boundary; hollow config API) |
| Status        | open                                                          |
| Discovered by | `docs/audit/per-package/html-md-io.md`                        |
| Affects       | `@editor-clone/general-html-support`                             |
| Linked spec   | _none yet_                                                    |

## Observation

`packages/general-html-support/` exposes `GhsAllowRule` with optional `attributes`, `classes`, and `styles` fields (`ghsconfig.ts:3-8`). The main audit checklist and `spec-vs-implementation.md` list "Allow attributes, Allow styles, Allow classes" as expected sub-features.

**None of these fields are read anywhere in the package.** Enforcement is limited to element name matching:

```ts
export function isGhsElementAllowed(viewName: string, config: GhsConfig): boolean {
  const disallow = config.disallow ?? [];
  const allow = config.allow ?? [];
  if (disallow.some(rule => rule.name === viewName)) return false;
  return allow.some(rule => rule.name === viewName);
}
```

Upcast (`ghsconversion.ts:12-24`) serializes the **entire** view element outerHTML via `serializeViewElementOuterHtml(element)` with no filtering against `rule.attributes`, `rule.classes`, or `rule.styles`. Downcast rebuilds a `RawElement` from the stored string unchanged.

## Why it matters

Integrators configuring `{ name: 'div', attributes: ['class', 'id'], styles: false }` reasonably expect GHS to enforce that boundary. It does not. The actual sanitizer is `HtmlDataProcessor` (DOMPurify on ingest only — see I-010 for dataprocessor test debt). If DOMPurify defaults loosen, a custom allowlist, or a future host override widens allowed attributes, **GHS will preserve every attribute on allowed elements** with no second gate.

Stored `htmlContent` egresses via `getData()` without re-sanitization (engine policy). A host treating GHS config as their XSS policy is operating on a false contract.

## Audit-side suggestions

1. **Implement filtering** in upcast/downcast: when serializing, strip attributes not listed in `rule.attributes`; filter `class` tokens against `rule.classes`; strip or validate `style` per `rule.styles`.
2. **Or remove the dead fields** from the public API and document that GHS is element-name preservation only, with sanitization delegated to the dataprocessor.
3. **Table-driven tests** for each config dimension: allowed element with forbidden attribute should not round-trip the attribute.
4. **Document trust model** in package README: GHS ≠ sanitizer; dataprocessor is the ingest gate.

## Out of scope

- Whether unknown elements should be block objects vs inline — modeling choice.
- Re-sanitizing on `toData` egress — engine-wide policy, not GHS-only.

## Promotion path

Security-critical config/API mismatch. Should land before any integrator ships GHS with attribute restrictions in production config.
