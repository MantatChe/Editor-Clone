<!-- SPDX-License-Identifier: MIT -->

# I-022 · `@editor-clone/link`: security-critical code paths under-tested (7 tests / 1378 LOC)

|               |                                                                     |
| ------------- | ------------------------------------------------------------------- |
| Severity      | 🟧 medium (no known regression yet, but security-sensitive surface) |
| Status        | open                                                                |
| Discovered by | `docs/audit/per-package/links.md`                                   |
| Affects       | `@editor-clone/link`                                                   |
| Linked spec   | _none yet_                                                          |

## Observation

`packages/link/` ships **1,378 LOC** across 12 files and **7 unit tests**. The bulk of the package is security-sensitive:

- `linkutils.ts` (193 LOC) — URL sanitization: protocol allowlist, length cap, control-char rejection, hash-fragment charset, `//evil.com` rejection, `www.` auto-`https`, URL constructor canonicalization, autolink token detection.
- `decorators/linkdecoratorconfig.ts` (187 LOC) — decorator attribute sanitization (key charset `/^[a-z][a-z0-9:-]{0,63}$/i`, value content filter `[<>"\`]`), `rel` token merging, callback try/catch wrapping.
- `upcasthelpers.ts`, `linkediting.ts`, `linkcommand.ts`, `unlinkcommand.ts` — the full conversion + command machinery.

7 test cases is **roughly one test per 200 LOC**. For comparison, `basic-styles` (text formatting, same conceptual depth) has 139 tests / 2722 LOC ≈ one test per 20 LOC.

## Why it matters

URL sanitization is the kind of code that needs **exhaustive negative testing**, not just happy-path coverage. The branches in `normalizeLinkHref` are:

| Input class                                               | Expected behavior                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------- |
| `javascript:alert(1)`                                     | reject (not in `SAFE_PROTOCOLS`)                                          |
| `data:text/html,<script>...</script>`                     | reject (not in `SAFE_PROTOCOLS`)                                          |
| `vbscript:...`                                            | reject                                                                    |
| `//evil.com`                                              | reject (`href.startsWith('//')`)                                          |
| `#valid-id`                                               | accept                                                                    |
| `#1starts-with-digit`                                     | reject (current behavior; HTML5 actually allows)                          |
| `#has space`                                              | reject                                                                    |
| `#has.dot`                                                | reject (charset doesn't include `.`)                                      |
| `https://EXAMPLE.com/PATH`                                | canonicalize to lowercase host                                            |
| `https://example.com/`                                    | canonicalize to `https://example.com` (trailing slash trim for path-only) |
| `mailto:USER@EXAMPLE.COM`                                 | accepted as-is (no canonicalization)                                      |
| `tel:+1-800-555-0199`                                     | accepted                                                                  |
| URL with control chars `\u0001`                           | reject                                                                    |
| URL > 2048 chars                                          | reject                                                                    |
| Trailing punctuation `https://example.com.`               | strip dot                                                                 |
| Trailing `?` / `!`                                        | strip                                                                     |
| `www.example.com`                                         | prepend `https://`                                                        |
| `example.com` (without `www.`)                            | prepend `https://` (autolink mode)                                        |
| `example` (single word, no TLD)                           | reject                                                                    |
| Idn / Unicode host `https://例え.jp`                      | URL constructor handles? — unknown                                        |
| Hash collision: `https://example.com#javascript:alert(1)` | should NOT be re-parsed; URL ctor handles                                 |
| Empty / whitespace-only                                   | reject                                                                    |
| `null` / `undefined` / number                             | reject                                                                    |

That's **22+ distinct branches** for `normalizeLinkHref` alone. The current 7 tests cannot cover them.

Decorators similarly have a security-sensitive `normalizeAttributes`:

| Input                                            | Expected behavior                                  |
| ------------------------------------------------ | -------------------------------------------------- |
| `{ href: '...' }` (key reserved by core)         | accept or override?                                |
| `{ 'onclick': '...' }`                           | accept under regex but should logically be blocked |
| `{ 'data-xss': '<img src=x onerror=alert(1)>' }` | reject (value has `<>`)                            |
| `{ 'aria-foo': 'bar' }`                          | accept                                             |
| `{ '': 'empty key' }`                            | reject (regex requires leading letter)             |
| `{ key: '`backtick`' }`                          | reject (value blocks backtick)                     |
| `{ 'A-B': 'mixed-case' }`                        | accept (lowercased to `a-b`)                       |

The package's defense-in-depth is genuinely good — but **without tests, regressions during refactoring would be silent**. A future change to "make the regex more permissive" wouldn't surface in CI.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Add a `link-normalize-href.test.ts`** that table-drives the 20+ branches above. Each row: input + expected output (or `null`). Easy to add new cases when new attacks are discovered.
2. **Add a `link-decorator-attributes.test.ts`** for `normalizeAttributes` + `mergeRel` + `safeRunCallback` + `manualDecoratorAttribute` charset.
3. **Property test for `normalizeLinkHref`**: feed it random strings (including known XSS payloads from OWASP's filter-evasion cheat sheet); assert the output is always either `null` or starts with a string from `SAFE_PROTOCOLS` / `#` / `/` / `./` / `../`. Catches any future regression to the allowlist.
4. **Round-trip test**: paste `<a href="javascript:alert(1)">x</a>` → upcast → downcast → assert the `<a>` is gone. Catches conversion-layer bypasses.
5. **Decorator-callback exception test**: configure a decorator whose `callback` throws → assert the link still works without the decorator's attributes applied. (Already implemented via `safeRunCallback`, but untested.)
6. **Document the "strict-by-design" charset choices** (no Unicode IDs, no leading-digit fragments, no dots in fragment-IDs) in the package README so consumers understand why valid HTML5 IDs are rejected.

## Out of scope

- Wiring autolink to typing (`findAutolinkTokenBeforeSpace` is exported but the consuming `autoformat` plugin isn't audited yet in this batch).
- Relaxing the hash href charset to match HTML5 spec. That's a UX vs. security tradeoff; document first, decide later.
- Memoizing decorator callbacks for performance — separate concern (no perf regression observed).

## Promotion path

Pure test-debt cleanup with very high ROI. Most natural home: tucked into the next P-slice that touches `link` or runs as a dedicated "harden P4 link package" sub-slice. Could land in a single PR.
