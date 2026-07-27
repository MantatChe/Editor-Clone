<!-- SPDX-License-Identifier: MIT -->

# Links — `link` / `bookmark`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the two P4 link packages.

## Headline

| Package    |  Files |       LOC |  Tests | Auto | Real                                                      |
| ---------- | -----: | --------: | -----: | ---- | --------------------------------------------------------- |
| `link`     |     12 |     1,378 |      7 | 🟦   | **🟦** ✅ (security-critical, **dangerously thin tests**) |
| `bookmark` |      8 |       415 |      4 | 🟥   | **🟧** ↑ (complete for inline-object scope)               |
| **TOTAL**  | **20** | **1,793** | **11** |      |                                                           |

`link` is the highest-risk package audited so far in terms of **security surface vs. test density**: 1,378 LOC of URL sanitization, decorator wiring, and selection-aware command logic, against **7 test cases**. The `normalizeLinkHref` function alone has 9+ branches that should be table-driven.

## Per-package deep dive

### `link` (1,378 LOC, 7 tests, 🟦)

**Model:** single text attribute `linkHref` extended on `$text`. Manual decorators get their own per-decorator text attributes (e.g., `linkDecorator-openInNewTab: true`).

**Security surface: `normalizeLinkHref`** (`linkutils.ts:25-62`) — this is the gem. Defense-in-depth URL sanitization:

| Check                                                                    | Rationale                                      |
| ------------------------------------------------------------------------ | ---------------------------------------------- |
| `typeof value === 'string'`                                              | Reject objects, numbers, etc.                  |
| `length > 2048`                                                          | DoS / DOMPurify alignment                      |
| `/[\u0000-\u001f\u007f]/`                                                | Control character injection                    |
| Trailing punctuation strip (`.,!?;:`)                                    | Sentence-context cleanup                       |
| Hash href validation: `/^[A-Za-z][A-Za-z0-9_-]{0,127}$/`                 | Strict fragment-ID charset                     |
| `/` allow but `//` reject                                                | Forbid protocol-relative `//evil.com`          |
| `./` and `../` allow                                                     | Relative paths                                 |
| `colon > 0` → `SAFE_PROTOCOLS` set: `http:`, `https:`, `mailto:`, `tel:` | **Allowlist**, not blocklist                   |
| `http`/`https` → `new URL(href)` round-trip                              | Canonicalize; throws → reject                  |
| Origin-only canonicalization for "bare host with `/` path"               | `https://example.com/` → `https://example.com` |
| `www.` / domain-like regex → prepend `https://`                          | Smart autolink                                 |

**Compared to typical "if (href.startsWith('javascript:')) reject" implementations, this is best-in-class.** The allowlist approach + URL constructor canonicalization is exactly what production XSS prevention looks like.

**`AUTO_URL_RE` for autolink detection**: matches `https?://…`, `www.…`, or domain-like `[a-z0-9]…`. Used by `findAutolinkTokenBeforeSpace` (typing helper not yet wired into autoformat, but exported).

**Decorator system** (`decorators/linkdecoratorconfig.ts`, 187 LOC):

- Two modes: `automatic` (callback-driven, e.g. "external link adds target=\_blank rel=noopener") and `manual` (toolbar toggle, e.g. "Open in new tab" checkbox).
- **Defaults**: one automatic (`/^https?:\/\//` adds `target="_blank" rel="noopener noreferrer"`) + one manual ("Open in new tab" with same attributes).
- **Attribute sanitization** (`normalizeAttributes`): rejects keys not matching `/^[a-z][a-z0-9:-]{0,63}$/i` and values containing `<>"\``. **Defense against decorator XSS via host misconfiguration.**
- **`mergeRel` set-union**: combining `rel` from multiple decorators produces deduped space-separated tokens (e.g., `noopener noreferrer ugc` is correctly merged).
- **`safeRunCallback`** try/catch wraps user-supplied callbacks — hostile or buggy decorator code can't crash the editor.
- **`labelFromId`** auto-derives a UI label from camelCase/snake_case ID — gives the toolbar button a sane default.
- **Decorator ID charset**: `/^[A-Za-z][A-Za-z0-9_-]{0,63}$/`, same shape as the hash href validator.

**Conversion:**

- Upcast: `<a href="…">` → walks decorator manual attributes by sniffing `target=` / `rel=` against expected values; `applyLinkHrefToChildren` recursively writes `linkHref` + decorator attrs onto child text nodes.
- Downcast: per-text-node attribute consumer wraps a `view.AttributeElement('a', LINK_ATTR_PRIORITY, attrs)`. **Smart link-coalescing**: `_findLinkAncestor` reuses an existing wrapping `<a>` element if present, mutating its attributes instead of creating a new one (avoids `<a><a>…</a></a>` pyramids).
- **`_findTopFormattingTarget`**: walks AttributeElement parents (bold, italic, code) and wraps the link _outside_ all of them — the `<a>` is the outermost inline wrapper. Same nesting smartness as `color`'s `findStyleWrapTarget` (which led to I-016).

**Commands:**

- `link`: applies `linkHref` + manual decorator attrs. Code-text exclusion via `getNonCodeTextRanges`. Right-to-left collapse to `selection.getLastPosition()`. Handles `clear` (null href → unlink). Selection-attribute set for pending typing.
- `unlink`: removes `linkHref` + every manual decorator attr from selection range + selection attribute. Collapsed-selection variant: removes from the parent text node's full range (`Range.createOn(text)`).
- Both commands check `model.schema.checkAttribute('$text', LINK_HREF)` for `_checkEnabled`.

### `bookmark` (415 LOC, 4 tests, 🟧)

**Model:** inline object — `BOOKMARK_MODEL` registered with `inheritTypesFrom: '$inlineObject'`, `allowAttributes: BOOKMARK_ID`. Extension to `$block.allowChildren: BOOKMARK_MODEL` so any block can host an inline bookmark.

**Why an inline object and not a text attribute?** Bookmarks are _positions_ in the document, not _spans_. An attribute would attach to text characters; the inline object is a zero-width marker that survives text edits around it. Correct modeling for an anchor.

**`normalizeBookmarkId`** (`bookmarkutils.ts:6-14`) — equally strict as link's:

```ts
let id = value.trim().replace(/^#/, '').replace(/\s+/g, '-'); // strip leading #, spaces→hyphens
id = id.replace(/[^A-Za-z0-9_-]/g, ''); // strip non-ID chars
if (!/^[A-Za-z]/.test(id)) id = `b-${id}`; // ensure leading letter
id = id.slice(0, 128); // cap length
return /^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(id) ? id : null; // re-validate
```

Multi-stage normalization: trim → strip → prefix → cap → validate. Defensive.

**Conversion:**

- Upcast: `<a class="editor-bookmark" id="…">` (no `href`). Only triggers when the `editor-bookmark` class is present — distinguishes from regular links.
- Downcast: `<a id="…" class="editor-bookmark">`. Container element, no children — pure anchor.
- `bindElements(modelElement, viewEl)` registered for both insert + attribute-update flows.

**Command:** insert / rename:

- If selection's `getSelectedElement()` is already a bookmark → just rename (set ID attribute).
- Otherwise: if range selection, delete the range first; then insert at the collapsed position.
- Schema check: `schema.checkChild(position.parent, BOOKMARK_MODEL)`.
- Caret moves to position-after.

**`collectBookmarkIds`** utility: walks the model document, dedups IDs, returns sorted. Useful for "navigate to bookmark" UI.

## Real gaps

### `link`

1. **7 tests for 1,378 LOC of security-sensitive code** — the `normalizeLinkHref` regex/protocol/canonicalization branches alone deserve 30+ table-driven tests. **Filing as candidate I-022** (link security tests).
2. **Hash href charset is over-strict**: `/^[A-Za-z][A-Za-z0-9_-]{0,127}$/` rejects:
   - Fragment IDs starting with digits (HTML5 allows: `<h2 id="2024-roadmap">` produces `#2024-roadmap`).
   - Unicode IDs (CSS/HTML allow Unicode IDs since CSS3; common in i18n contexts).
   - Dots (HTML5 allows but the audit cites Microformats/ARIA discouragement).
     Defensible if the goal is paranoid round-trip safety; should be **documented**, not just regex'd.
3. **URL canonicalization asymmetry**: `http:`/`https:` get `new URL(href).href` canonicalization (lowercases scheme, normalizes path, etc.). `mailto:`/`tel:` get returned raw. A `mailto:USER@EXAMPLE.COM` keeps its uppercase, while the equivalent `https:` URL would be normalized to lowercase host. Inconsistent but probably harmless.
4. **`computeLinkRuntimeAttributes` re-runs every automatic decorator callback on every downcast tick** — for documents with thousands of links, this is O(N×M) per typing event. Not benchmarked. Could memoize per-href.
5. **Reimplements code-exclusion helpers**: `getNonCodeTextRanges`, `isCollapsedSelectionInCode`, `textAtCollapsedPosition`, `selectionHasNonCodeText`, `commonLinkHref` (which is a `linkHref`-specific clone of `commonAttributeValueOnNonCodeText`). **This is now the 5th confirmed copy** of these helpers (basic-styles, color, highlight, list-properties for selection, link). Strengthens I-015/I-016 cluster.
6. **Decorator attribute keys aren't model-side validated** — the schema extension `allowAttributes: decorator.modelAttribute` accepts whatever `normalizeDecoratorId` produced. If a decorator's `modelAttribute` collides with another attribute (e.g., `linkHref` or `bold`), behavior is undefined.

### `bookmark`

1. **External `<a id="foo">` (no href, no `editor-bookmark` class) is silently dropped** on upcast. Bookmark's upcast returns null (no class), Link's upcast returns null (no href). The `<a>` element gets discarded. A round-trip loses the anchor. **Worth a candidate fix** (treat `id`-only `<a>` as bookmark).
2. **No mechanism to prevent duplicate IDs**: `BookmarkCommand.execute` doesn't check whether the requested ID is already in use elsewhere. Two bookmarks with the same ID is invalid HTML.
3. **`normalizeBookmarkId` strips Unicode** — same i18n limitation as link's hash validator.
4. **No "follow bookmark" navigation** — neither command for "scroll to / select the bookmark with ID X". Bookmark insertion exists; bookmark consumption doesn't.
5. **4 tests is light** for a feature with insert / rename / dedup / collect surface area.

## Sub-feature checklist (main audit `Links` row)

| Sub-feature                                              | Package  | Status        | Notes                                                                        |
| -------------------------------------------------------- | -------- | ------------- | ---------------------------------------------------------------------------- |
| Insert / update link                                     | link     | ✅            | href + decorators                                                            |
| Remove link (unlink)                                     | link     | ✅            |                                                                              |
| URL sanitization                                         | link     | ✅            | Allowlist + canonicalization                                                 |
| Email / phone links                                      | link     | ✅            | `mailto:` / `tel:` allowlist                                                 |
| Autolink (typing detection)                              | link     | ⚠️            | `findAutolinkTokenBeforeSpace` exists, not wired to autoformat in this audit |
| Manual decorators (toolbar toggle, e.g. open-in-new-tab) | link     | ✅            | Custom config + label                                                        |
| Automatic decorators (callback-driven)                   | link     | ✅            | Default: external → `target=_blank rel=noopener noreferrer`                  |
| Link inside formatting (bold/italic/code-excluded)       | link     | ✅            | Code is excluded; bold/italic wrap inside `<a>`                              |
| Bookmark / anchor insert                                 | bookmark | ✅            | Inline object                                                                |
| Bookmark rename                                          | bookmark | ✅            |                                                                              |
| Bookmark dedup / collect                                 | bookmark | ✅ (read API) | `collectBookmarkIds` exposed                                                 |
| Navigate to bookmark                                     | —        | ❌            | No "go to bookmark" command anywhere                                         |

## Verdict

- `link`: **🟦** — the implementation is genuinely sophisticated and security-aware. `normalizeLinkHref` is the best inline URL sanitizer I've audited in this repo. **The test density (7 cases / 1378 LOC) is the only weakness, but it's a real weakness for security code**. I-022 logged.
- `bookmark`: **🟧** — complete for the inline-object scope, but the missing "navigate to bookmark" feature + silent loss of `<a id=…>` (no class) on upcast are real UX gaps.

**1 new candidate issue: I-022 (link security tests undersupplied).** The "missing navigate-to-bookmark" gap is feature scope, not a defect — won't file as an issue yet.
