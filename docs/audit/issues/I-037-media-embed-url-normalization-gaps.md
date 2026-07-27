<!-- SPDX-License-Identifier: MIT -->

# I-037 · `@editor-clone/media-embed`: `normalizeMediaUrl` weaker than link URL policy

|               |                                                               |
| ------------- | ------------------------------------------------------------- |
| Severity      | 🟧 medium (defense-in-depth; iframe src still provider-gated) |
| Status        | open                                                          |
| Discovered by | `docs/audit/per-package/media.md`                             |
| Affects       | `@editor-clone/media-embed`                                      |
| Linked spec   | _none yet_                                                    |

## Observation

`packages/media-embed/src/mediaproviders.ts` — `normalizeMediaUrl`:

- Accepts only `http:` / `https:` after `URL` construction.
- Prepends `https://` to scheme-less input.
- **No maximum URL length.**
- **No control-character rejection** before parsing.
- **Does not reject protocol-relative URLs** — `//evil.com` becomes `https://evil.com/` via `tryHttpUrl('https://' + trimmed)`.

Verified in Node:

```
normalizeMediaUrl('//evil.com') → 'https://evil.com/'
```

By contrast, `@editor-clone/link`’s `normalizeLinkHref` rejects `href.startsWith('//')`, caps length at 2048, strips control chars, and applies broader allowlist/canonicalization rules (see `docs/audit/per-package/links.md`).

Iframe `src` is still produced only through provider `getIframeSrc` (allowlisted hosts), so `//evil.com` alone does not become an iframe embed. However the **normalized attacker URL can be stored** in model `mediaUrl` and emitted in `data-url` attributes when no provider matches — weaker stored-URL hygiene than link hrefs.

## Why it matters

Media and link features accept user URLs in the same editor. Divergent normalization rules confuse security review and increase regression risk when hardening one package but not the other. Protocol-relative acceptance is a known XSS footgun in URL parsers across the web platform.

`extraProviders` config can widen the provider surface; input normalization should be as strict as practical before provider matching.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Reject `//` prefix** before https prepend (mirror link behavior).
2. **Add 2048-char cap** and control-char pre-filter aligned with link package constants (shared module ideal — see media audit cross-gap).
3. **Table-driven tests** in `mediaproviders.test.ts`:

   | Input              | Expected             |
   | ------------------ | -------------------- |
   | `//evil.com`       | `null`               |
   | `https://evil.com` | accept (no provider) |
   | `javascript:…`     | `null`               |
   | 3000-char URL      | `null`               |
   | `\u0001` in URL    | `null`               |

4. **Optional:** extract shared `normalizeHttpUrlForStorage(raw)` used by link, media-embed, rich-embed-card.

## Out of scope

- Tightening iframe sandbox (requires provider functionality).
- Blocking `extraProviders` — host configuration responsibility.

## Promotion path

Small hardening PR in `media-embed` + tests; optionally follow with shared URL utils slice (ties to I-035 pattern of deduplication).
