<!-- SPDX-License-Identifier: MIT -->

# Media — `media-embed` / `media-embed-resize` / `rich-embed-card`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the three P14 media packages.

## Headline

| Package              |  Files |       LOC |  Tests | Auto | Real                                                    |
| -------------------- | -----: | --------: | -----: | ---- | ------------------------------------------------------- |
| `media-embed`        |     31 |     2,700 |     27 | 🟦   | **🟧** ✅ (provider allowlist + sandbox; URL norm gaps) |
| `media-embed-resize` |      9 |       880 |     16 | 🟧   | 🟧 ✅ (parallel to image-resize — I-035)                |
| `rich-embed-card`    |     10 |     1,313 |      9 | 🟦   | **🟧** ✅ (separate model; good URL tests)              |
| **TOTAL**            | **50** | **4,893** | **52** |      |                                                         |

4,893 LOC with 52 tests ≈ **0.011 tests/LOC**. `media-embed` is the largest package in this batch (includes audio sub-feature and style sub-plugin). `rich-embed-card` has the worst test density relative to LOC despite solid security cases in its single test file.

## Cross-package relationship

Three distinct embed strategies coexist:

| Package              | Model element         | Output shape                       | URL handling                           |
| -------------------- | --------------------- | ---------------------------------- | -------------------------------------- |
| `media-embed`        | `mediaEmbed` object   | `<iframe sandbox>` via providers   | `normalizeMediaUrl` + provider rewrite |
| `media-embed-resize` | extends `mediaEmbed`  | Adds `width` attribute             | N/A (resize only)                      |
| `rich-embed-card`    | `richEmbedCard` block | `<figure>` card + optional `<img>` | `normalizeSafeCardUrl` (own impl)      |

`rich-embed-card` is **not** a variant of `mediaEmbed` — separate block object, separate conversion, optional fallback to `@editor-clone/link` plain URL insertion when metadata is empty. `media-embed-resize` extends the iframe embed model only.

## Per-package deep dive

### `media-embed` (2,700 LOC, 27 tests, 🟦 → Real 🟧)

**Model:** `$blockObject` `mediaEmbed` with `mediaUrl` + `mediaProvider` attributes. Optional style attribute via nested `mediaEmbedStyle` sub-plugin.

**Provider system — `mediaproviders.ts`:**

- Hardcoded default providers: YouTube, Vimeo, Instagram, Twitter/X, Google Maps.
- Each provider: `test(url: URL) → boolean`, `getIframeSrc(url) → string | null`.
- **Security-conscious patterns:**
  - Host allowlists (`Set` of exact hostnames), not suffix matching — tests reject `evilgoogle.com` lookalikes.
  - Google Maps embed URLs rewritten to trusted `maps.google.com` origin instead of echoing user href.
  - `resolveMediaEmbed` validates both input URL and computed `iframeSrc` via `normalizeMediaUrl`.
- Config: `providers` (replace defaults), `extraProviders` (append), `previewInEditing` toggle.

**URL normalization — `normalizeMediaUrl`:**

- Accepts `http:` / `https:` only via `URL` constructor.
- Scheme-less input gets `https://` prepended (paste-friendly).
- **Gaps vs. `@editor-clone/link`’s `normalizeLinkHref`:** no length cap; no control-char rejection before URL parse; **`//host` protocol-relative input becomes `https://host/`** (verified: `normalizeMediaUrl('//evil.com')` → `https://evil.com/`). Stored in model `mediaUrl` even when no provider matches — weaker defense-in-depth (I-037).

**Iframe output — `embedutils.ts`:**

- `mediaEmbedIframeAttributes`: sets `sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"`, `loading="lazy"`, `allowfullscreen`.
- Sandbox allows scripts (required for YouTube/Vimeo) — intentional tradeoff.
- Unresolved provider: data downcast preserves `data-url` without iframe; editing shows placeholder widget (not invisible).

**Conversion — `embedconversion.ts`:**

- Upcast: `div.media-embed` or `figure.media` with `data-url` / `data-oembed-url`.
- Re-resolves provider on upcast — narrowed config can drop iframe but keeps URL.
- Editing downcast: live iframe preview (configurable) via `toWidget`.

**Audio sub-feature (`src/audio/`):** Separate `audioEmbed` model path with asset-ID resolver, MIME type, semantic vs. provider data output modes. Own normalization (`MAX_AUDIO_SOURCE_LENGTH = 4096`). Adds ~800 LOC to package total.

**Style sub-plugin (`src/style/`):** Class-based style presets on media embed (mirrors image style pattern).

**Tests:** `mediaproviders.test.ts` covers happy-path providers, lookalike rejection, Maps rewrite. `mediaembed.test.ts` integration. `audioembed.test.ts`, `mediaembedstyle.test.ts`. Good provider coverage; thin on iframe sandbox/XSS round-trips and `//` URL rejection.

### `media-embed-resize` (880 LOC, 16 tests, 🟧)

**Role:** Width attribute + corner drag handles on selected `mediaEmbed` widgets.

**Schema extension:** `mediaEmbedWidth` on `MEDIA_EMBED_MODEL` (requires `MediaEmbedEditing`).

**Resize editing — `mediaembedresizeediting.ts`:** Structurally parallel to `@editor-clone/image-resize`’s `ImageResizeEditing`:

- Pointer down/move/up on corner handles (`nw/ne/se/sw`).
- Live preview via `applyPreviewWidth` on wrapper during drag.
- Commit via `ResizeMediaEmbedCommand` on pointer up.
- Shift+Arrow keyboard nudge.
- Escape reverts preview.

**Utilities — `mediaembedresizeutils.ts`:** Selection finding (`findSelectedMediaEmbed`), DOM↔model mapping via resize handle, container width measurement (table cell aware), handle counting.

**Style math — `mediaembedresizestyle.ts`:** **`parseStyle`, `mergeStyle`, `normalizeMediaEmbedWidth`, `formatWidthFromPixels`, `nudgeWidth`** — byte-for-byte parallel to `packages/image-resize/src/imageresizestyle.ts` with renamed types. ~95 LOC duplicated (I-035). No shared `@editor-clone/utils` or `@editor-clone/widget-resize` module.

**Conversion — `mediaembedresizeconversion.ts`:** Upcast width from wrapper style/attribute; downcast writes width to editing + data views.

**Tests:** 16 cases across resize command, pointer drag simulation, keyboard nudge, width normalization, style merge. Better density than main media-embed package.

### `rich-embed-card` (1,313 LOC, 9 tests, 🟦 → Real 🟧)

**Model:** `$blockObject` `richEmbedCard` with attributes: `richEmbedCardUrl`, `title`, `description`, `image`, `provider`.

**Separate from media embed:** Card-style preview (figure + image + title link + description + URL line). No iframe. Intended for OpenGraph-style metadata display.

**URL sanitization — `richcardutils.ts` — `normalizeSafeCardUrl`:**

- Max length 4096; control-char / whitespace rejection.
- `http:` / `https:` via `URL` constructor.
- Root-relative `/path` allowed for manual cards; rejects `//` protocol-relative and path traversal (`..` segments, encoded `%2e%2e`).
- Text fields: control-char strip, whitespace collapse, length caps (title 256, description 512, provider 96).
- Image URLs use same safe-URL function — rejects `data:` and `javascript:`.

**Command — `InsertRichEmbedCardCommand`:**

- Async metadata resolution via configurable `metadataResolver`.
- If no metadata and not `forceCard`: falls back to `insertRichCardFallbackLink` using `@editor-clone/link`’s `linkHref` attribute (delegates to link package for plain URL case).
- Updates selected card in place when re-executed.

**Conversion — `richembedcardconversion.ts`:**

- Upcast: `figure` / `article` / `div` with marker class or data attributes; also sniffs DOM structure (title link, description paragraph).
- Data downcast: semantic HTML card without widget chrome.
- Editing downcast: `toWidget`, `contenteditable="false"`, aria-label.
- **Card title link `href`** uses normalized model URL directly — safe because model normalization rejects scriptable protocols.

**Paste handling:** Optional `convertPastedUrls` — plain URL paste can trigger card insert (uses stricter `normalizePastedRichCardUrl` — no root-relative).

**Tests:** One comprehensive test includes javascript/data/// rejection, path traversal, malicious image URL stripping on downcast. 9 total cases — good security happy path but **~146 LOC/test** overall.

## Real gaps

### `media-embed`

1. **`normalizeMediaUrl` weaker than link sanitizer (I-037):** accepts `//host` → `https://host/`; no 2048-char cap; no explicit control-char pre-filter.
2. **Sandbox includes `allow-scripts`** — necessary for providers but high XSS impact if `iframeSrc` ever bypasses provider rewrite (misconfigured `extraProviders`).
3. **27 tests / 2,700 LOC** — audio + style sub-features dilute coverage; no table-driven XSS matrix for URL normalization.
4. **`extraProviders` iframe src** validated only as http(s) — host can supply any https origin.

### `media-embed-resize`

1. **Duplicated resize width utilities vs. `image-resize` (I-035)** — maintenance hazard; bugfixes must land twice.
2. No shared resize handle factory — corner handle DOM creation inlined (~30 lines styled inline).
3. Resize on embeds inside unresolved provider placeholders untested.

### `rich-embed-card`

1. **9 tests for 1,313 LOC** — security cases exist but conversion/command/async resolver paths under-covered.
2. **Separate URL sanitizer from link** — similar rules reimplemented (`normalizeSafeCardUrl` vs. `normalizeLinkHref`); divergence risk over time.
3. Card `<a href>` and `<img src>` not round-trip tested through paste-from-Word scenarios.

### Cross-package

1. No unified “embed URL policy” module shared by link, media-embed, rich-embed-card.
2. `rich-embed-card` and `media-embed` can both exist in same editor — no mutual exclusion or auto-routing (paste URL → iframe vs. card is config-dependent).

## Sub-feature checklist

| Sub-feature                   | Package            | Status | Notes                       |
| ----------------------------- | ------------------ | ------ | --------------------------- |
| Insert media iframe embed     | media-embed        | ✅     | Provider-gated              |
| YouTube / Vimeo / … providers | media-embed        | ✅     | 5 defaults + extraProviders |
| Iframe sandbox attribute      | media-embed        | ✅     | Scripts allowed             |
| URL allowlist (http/https)    | media-embed        | ⚠️     | `//host` accepted — I-037   |
| Audio embed variant           | media-embed        | ✅     | Sub-module                  |
| Media embed style presets     | media-embed        | ✅     | Sub-plugin                  |
| Media embed width resize      | media-embed-resize | ✅     | Drag + keyboard             |
| Shared resize utils w/ image  | media-embed-resize | ❌     | I-035 duplicated            |
| Insert rich embed card        | rich-embed-card    | ✅     | Metadata + fallback link    |
| Card URL/image sanitization   | rich-embed-card    | ✅     | Tested rejection cases      |
| Async metadata resolver       | rich-embed-card    | ✅     | try/catch wrapped           |
| Paste URL → card conversion   | rich-embed-card    | ✅     | Configurable                |

## Verdict

- **media-embed:** **🟧** (auto 🟦 due to size) — Mature provider allowlist with Maps rewrite and lookalike-host tests. Iframe sandbox is deliberate. URL normalization should be hardened (I-037).
- **media-embed-resize:** **🟧** — Feature-complete resize UX parallel to image-resize; primary debt is duplicated width math (I-035).
- **rich-embed-card:** **🟧** (auto 🟦) — Well-separated card model with solid URL tests in a thin suite; needs broader conversion/command coverage.

**2 issues filed: I-035 (resize utils duplication), I-037 (media-embed URL normalization gaps).**
