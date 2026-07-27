<!-- SPDX-License-Identifier: MIT -->

# Images — `image` / `image-caption` / `image-resize` / `image-style`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the four P6 image packages. Metrics and findings derive only from source, tests, READMEs, and ADRs in this repo. No external product decomposition or reference layouts were used as inputs.

## Headline

| Package         |  Files |       LOC |  Tests | Auto | Real                                                       |
| --------------- | -----: | --------: | -----: | ---- | ---------------------------------------------------------- |
| `image`         |     34 |     2,727 |     29 | 🟦   | **🟦** ✅ (dense core; selection/upcast duplication debt)  |
| `image-caption` |     10 |       338 |      5 | 🟥   | **🟧** ↑ (caption scope solid; 5 tests for editable child) |
| `image-resize`  |     10 |       880 |     20 | 🟧   | **🟧** ✅ (best-tested satellite; private DOM API)         |
| `image-style`   |     10 |       572 |      5 | 🟥   | **🟧** ↑ (presets work; hard dep on resize package)        |
| **TOTAL**       | **64** | **4,517** | **59** |      |                                                            |

The core `@editor-clone/image` package is the largest feature surface audited in P6: block/inline widgets, upload lifecycle, alt/link/optimizer sub-plugins, and URL sanitization — all in one tree per D-001's historical embedding decision. Satellite packages split cleanly for resize, caption, and style, but **selection resolution and figure upcast sniffing are copy-pasted four to five times**, creating drift risk now that link + style + caption + resize can all register competing `figure` handlers.

## Per-package deep dive

### `image` (2,727 LOC, 29 tests, 🟦)

**Model:** two object elements — `image` (block, `$blockObject`) and `imageInline` (`$inlineObject`). Shared attributes in `constants.ts:19-20`: `src`, `alt`, `srcset`, `sizes`, plus upload metadata (`uploadId`, `uploadStatus`, `uploadProgress`, `uploadError`). Schema auto-extends into every registered block/inline container via `_extendNestedObjectSchema` (`imageediting.ts:52-61`) — images can live inside custom blocks without per-feature edits.

**Security: `normalizeImageSource`** (`imageutils.ts:9-26`) — defense-in-depth for image URLs:

| Check                                            | Rationale                            |
| ------------------------------------------------ | ------------------------------------ |
| `typeof value === 'string'`                      | Reject non-strings                   |
| `length > 2_000_000`                             | DoS cap on data URLs                 |
| `SUPPORTED_DATA_IMAGE_RE` allowlist              | Only `png/jpeg/jpg/gif/webp` base64  |
| `BLOCKED_SCHEME_RE` (`javascript:`, `vbscript:`) | Script protocol rejection            |
| `URL_SCHEME_RE` → `new URL()`                    | Only `http:`, `https:`, `blob:` pass |
| Relative paths `/`, `./`, `../`                  | Allowed without scheme               |

**Srcset sanitization** (`imageutils.ts:40-67`) re-validates each candidate URL through `normalizeImageSource` — a `javascript:alert(1)` descriptor is dropped in round-trip tests (`image.test.ts:42-51`). **Alt text** strips control chars and caps at 1000 chars (`imageutils.ts:32-37`).

**Conversion:**

- Upcast: `<figure><img>` → `image` at `priorities.high` (`imageconversion.ts:22-33`); bare `<img>` → `imageInline` (`imageconversion.ts:35-44`). Caption-bearing figures defer to `@editor-clone/image-caption` at `priorities.highest`.
- Downcast: block figure gets widget wrapper + selection handle in editing (`imageconversion.ts:47-68`); inline uses span wrapper (`imageconversion.ts:82-93`). Empty `alt=""` always emitted (`imageconversion.ts:179`); editing adds responsive inline style on `<img>` (`imageconversion.ts:180-182`).
- Attribute downcast iterates `IMAGE_ATTRIBUTES` (`imageconversion.ts:98-117`).

**Commands:**

- `insertImage` (`insertimagecommand.ts:33-57`) — normalizes all attrs before insert; replaces empty paragraph blocks; appends follow-up paragraph for caret continuity (`insertimagecommand.ts:102-120`).
- `uploadImage` / `abortImageUpload` — adapter factory pattern with abortable placeholders; upload attrs stripped from data output on error/complete.
- Sub-plugins: `imageAltText`, `linkImage`, `optimizeImage` each extend block/inline schema independently.

**Paste / file handling:** `_registerImagePaste` listens at `priorities.high` (`imageediting.ts:64-88`) — intercepts clipboard image files before the generic clipboard pipeline. Uses `file.type.startsWith('image/')` gate (`imageediting.ts:103`, `imageupload.ts:75`). Falls back to base64 insert when no upload adapter configured.

**Image link upcast** (`imagelinkconversion.ts:109-129`) runs at `priorities.highest` and schema-guards optional `width` / `imageStyle` / `linkHref` reads — a thoughtful pattern for optional satellite plugins. However it **locally reimplements** `normalizeImageWidth`, style class sniffing, and `hasFigcaption` (lines 23-107), duplicating logic owned by resize/style packages.

**Tests:** 29 cases across 5 files — upload lifecycle, srcset XSS rejection, normalizeImageSource negatives (`image.test.ts:131-134`), link/alt/insert-url suites. Good coverage for a 🟦 tier package, though not exhaustive on every `normalizeImageSrcset` branch.

### `image-caption` (338 LOC, 5 tests, 🟧)

**Model:** `imageCaption` child of `image` only (`imagecaptionediting.ts:19-28`). `isLimit: true`, allows `$text` and `$inlineObject` — caption is a nested editable region, not a block sibling.

**Conversion:**

- `figcaption` upcast at `priorities.highest` (`imagecaptionconversion.ts:44-54`) — flattens inline paragraph wrappers via `@editor-clone/paragraph`.
- Captured `<figure>` with figcaption upcast consumes figure + img + optional link (`imagecaptionconversion.ts:56-77`); merges `linkHref` when present.
- Downcast: caption inserts as editable `figcaption` in editing with `contenteditable` + `role=textbox` (`imagecaptionconversion.ts:107-109`); verified in tests (`imagecaption.test.ts:59-71`).

**Command:** `toggleImageCaption` (`imagecaptioncommand.ts:12-43`) — add/remove caption; re-focuses into caption when already present; disabled for inline images (test at `imagecaption.test.ts:45-56`).

**Selection:** `findSelectedBlockImage` in `imagecaptionutils.ts:14-39` — nearly identical walker to `imagelinkutils.ts`, `imagestyleutils.ts`, and partially to `imagealtutils.ts`. **Fourth copy** of block-image selection logic (I-023).

**UI:** toolbar toggle wired through `ImageCaptionUI`; icons in `imagecaptionicons.ts`.

### `image-resize` (880 LOC, 20 tests, 🟧)

**Model:** extends both `image` and `imageInline` with `width` attribute (`imageresizeediting.ts:69-74`).

**Conversion:**

- Width upcast at `priorities.highest` for figure (no figcaption) and bare img (`imageresizeupcast.ts:27-51`).
- Downcast writes `style="width:…"` via `imageresizeconversion.ts` (shared data + editing dispatchers).

**Interaction:** pointer drag on corner handles (`imageresizeediting.ts:136-198`) with live preview width; Shift+Arrow nudge (`imageresizeediting.ts:201-223`); Escape cancels drag (`imageresizeediting.ts:231-237`). Handles suppressed while `uploadStatus === 'uploading'` (`imageresizeutils.ts:29-31`).

**Private engine API:** DOM measurement uses `view._getRenderer()?.domConverter` (`imageresizeutils.ts:96-100`) — tracked as engine debt in D-001 §Follow-up; same pattern in `imagelinkutils.ts:56-60`.

**Command:** `resizeImage` accepts explicit `image` target or resolves via `findSelectedImage` (`imageresizecommand.ts:19`) — second copy of generic image selection (`imageresizeutils.ts:12-27` vs `imagealtutils.ts:11-29`).

**Tests:** 20 cases — width round-trip, handle count, drag simulation via internals, keyboard nudge, undo batching. Best test density among satellites.

### `image-style` (572 LOC, 5 tests, 🟧)

**Model:** `imageStyle` attribute on block `image` only (`imagestyleediting.ts:20-22`). Inline images correctly excluded from command enablement (`imagestyle.test.ts:46-57`).

**Config:** five default presets (`imagestyleconfig.ts:20-26`) with strict name/class charsets (`STYLE_NAME_RE`, `CLASS_TOKEN_RE`). Configurable via `image.styles`.

**Conversion:**

- Figure upcast at `priorities.highest`, skips figcaption (`imagestyleconversion.ts:67-79`).
- Downcast merges managed CSS classes onto `<figure>` via `replaceClasses` (`imagestyleconversion.ts:117-132`) — avoids orphan class tokens when switching presets.

**Layering concern:** `package.json` lists `@editor-clone/image-resize` as a **hard dependency**, and `imagestyleconversion.ts:7` imports `normalizeImageWidth` from resize for width sniffing during style upcast. D-001 states satellite packages should be opt-in independent; style-only integrators still pull resize. Filed I-024.

**Command:** `imageStyle` toggles preset off when re-applied (`imagestylecommand.ts:31-36`); preserves selection on block image.

**Tests:** 5 integration cases including composition with caption and resize (`imagestyle.test.ts:77-93`). Light for class-sanitization branches in `imagestyleutils.ts:8-22`.

## Real gaps

### `image`

1. **`findSelectedImage` duplicated** in `imagealtutils.ts:11-29` and re-exported from `image-resize` — same ancestor walk, no caption-aware branch. Satellite packages should import from `@editor-clone/image`.
2. **`findSelectedBlockImage` triplicated** in `imagelinkutils.ts:6-34`, with caption-aware copies also in `imagecaptionutils.ts` and `imagestyleutils.ts`. Caption-aware version should live once in `@editor-clone/image`.
3. **Figure upcast attribute sniffing duplicated** across `imagelinkconversion.ts`, `imageresizeupcast.ts`, `imagestyleconversion.ts`, `imagecaptionconversion.ts`, and base `imageconversion.ts` — each reimplements `hasFigcaption`, `findImgViewElement`, and optional width/style reads. Consumable priority coordination is fragile (I-026).
4. **Paste MIME gate is prefix-only** (`imageediting.ts:103`) — no magic-byte validation; a hostile file labeled `image/png` passes. Low severity if upload adapter validates server-side.
5. **Copy/export path** (in `@editor-clone/clipboard`) serializes selection as plain text only — rich image copy is out of scope here but affects image UX.

### `image-caption`

1. **`findSelectedBlockImage` copy** — should consume shared helper from `@editor-clone/image` (I-023).
2. **5 tests** for nested editable caption + figure composition — no tests for caption + linked image upcast chain or empty-caption removal edge cases.
3. **Hardcoded `'imageCaption'` string** in caption utils vs `IMAGE_CAPTION` constant in places — minor consistency drift (`imagecaptionutils.ts:19` uses constant; `imagelinkutils.ts:11` uses string literal `'imageCaption'`).

### `image-resize`

1. **`findSelectedImage` duplicate** of core alt helper (I-023).
2. **Private `_getRenderer` DOM access** — D-001 follow-up; breaks if renderer wiring changes (`imageresizeutils.ts:96-100`).
3. **`imageresizeediting.ts` is 350 LOC** mixing pointer lifecycle, handle DOM injection, keyboard nudge, and preview revert — acceptable but dense; no unit tests for `formatWidthFromPixels` edge cases isolated from editor harness.

### `image-style`

1. **Hard dependency on `@editor-clone/image-resize`** for width upcast normalization (I-024) — violates D-001 opt-in split; `imagelinkconversion.ts` shows the schema-guard pattern without a hard package dep.
2. **`findSelectedBlockImage` triplicate** (I-023).
3. **Block-only by design** — inline align styles absent; product scope, not filed as defect.
4. **5 tests** — `normalizeClassList` / config validation branches untested in isolation.

## Sub-feature checklist (main audit `Images` row)

| Sub-feature                     | Package       | Status | Notes                                                              |
| ------------------------------- | ------------- | ------ | ------------------------------------------------------------------ |
| Block image insert              | image         | ✅     | `insertImage` + figure widget                                      |
| Inline image insert             | image         | ✅     | `imageInline` in paragraphs                                        |
| Insert via URL dialog           | image         | ✅     | `ImageInsertUrlDialogView` + tests                                 |
| Alt text edit                   | image         | ✅     | `imageAltText` command + missing-alt marker                        |
| Link on block image             | image         | ✅     | `linkImage` + `normalizeLinkHref` reuse                            |
| Image upload adapter            | image         | ✅     | Placeholder lifecycle, abort, error state                          |
| Paste image file                | image         | ✅     | High-priority paste listener                                       |
| Responsive srcset/sizes         | image         | ✅     | Sanitized upcast/downcast                                          |
| Image optimizer hooks           | image         | ✅     | `ImageOptimizerManager` + dialog                                   |
| Toggle caption                  | image-caption | ✅     | Nested editable figcaption                                         |
| Editable caption typing         | image-caption | ✅     | `contenteditable` downcast                                         |
| Drag resize handles             | image-resize  | ✅     | Four corners + pointer capture                                     |
| Width presets (50/75/100%)      | image-resize  | ⚠️     | Command accepts any normalized width; preset UI is integrator-side |
| Keyboard resize nudge           | image-resize  | ✅     | Shift+Arrow                                                        |
| Align / side styles             | image-style   | ✅     | Five default presets                                               |
| Inline image styles             | image-style   | ❌     | Command disabled for `imageInline`                                 |
| Picture/srcset editing UI       | —             | ❌     | Not packaged (README roadmap)                                      |
| Standalone image-upload package | —             | ❌     | Embedded in `@editor-clone/image` per D-001                           |

## Verdict

- `image`: **🟦** — genuinely production-grade core: URL allowlisting, srcset per-candidate validation, upload state machine, and schema-driven nested-object registration are all strong. The main weakness is **architectural duplication** (selection walkers + figure upcast helpers) that will drift as satellites evolve. I-023 and I-026 logged.
- `image-caption`: **🟧** — complete for block-caption scope with proper nested-editable downcast. Thin tests (5) but the integration cases cover the critical compose-with-alt path.
- `image-resize`: **🟧** — best-engineered satellite: 20 tests, preview/revert drag UX, upload-aware handle suppression. Private DOM converter access is the main maintainability risk (D-001 debt).
- `image-style`: **🟧** — preset system and class hygene are solid; **hard dependency on resize** is the standout defect for integrators who want alignment presets without resize bundle (I-024).

**4 new candidate issues: I-023 (selection walkers), I-024 (style→resize coupling), I-026 (figure upcast duplication).** Inline-only style absence is feature scope — not filed.
