<!-- SPDX-License-Identifier: MIT -->

# Upload and assets — `upload-adapter-base64` / `upload-adapter-simple` / `upload-adapter-uploadcare-like` / `asset-manager`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the four P15 upload/asset packages. Sub-feature names are marketing-level identifiers from this repo's README (Phase 15 — Uploads/assets).

## Headline

| Package                          |  Files |       LOC |  Tests | Auto | Real                                                                   |
| -------------------------------- | -----: | --------: | -----: | ---- | ---------------------------------------------------------------------- |
| `upload-adapter-base64`          |      7 |       323 |      5 | 🟦   | **🟧** ↑ (complete for inline-data scope; size cap enforced)           |
| `upload-adapter-simple`          |      7 |       597 |      8 | 🟦   | **🟧** ↑ (multipart + JSON URL normalization; no uploadUrl validation) |
| `upload-adapter-uploadcare-like` |     11 |       852 |      6 | 🟦   | **🟧** ↑ (provider abstraction + CDN variants; missing `abort()`)      |
| `asset-manager`                  |     13 |       893 |      4 | 🟦   | **🟧** ↑ (browser + repository; **no upload size cap**)                |
| **TOTAL**                        | **38** | **2,665** | **23** |      |                                                                        |

All four packages share the `@editor-clone/image` upload contract (`ImageUploadAdapter` / `ImageUploadAdapterFactory` in `packages/image/src/imageupload.ts`). Adapters receive `{ file, uploadId, signal, update }` and return `{ src, alt?, srcset?, sizes? }`. Each plugin refuses to install when `image.upload.adapter` is already set by a different factory — conflict detection is tested in all three adapter packages.

## Per-package deep dive

### `upload-adapter-base64` (323 LOC, 5 tests, 🟧)

**Entry:** `Base64UploadAdapter` plugin wires `createBase64UploadAdapterFactory()` into `image.upload.adapter` after `ImageEditing` loads.

**Adapter:** `Base64ImageUploadAdapter.upload()` validates the file, reports progress via `FileReader` events, reads a data URL, runs `normalizeImageSource()` from `@editor-clone/image`, and optionally infers alt text from the filename.

**Config** (`base64uploadadapterconfig.ts`): defaults — `maxBytes: 1_500_000`, MIME allowlist (`png/jpeg/jpg/gif/webp`), `inferAltFromFilename: false`. All overridable.

**Security:** `assertAllowedImage()` rejects non-`image/*` types, enforces configurable MIME allowlist and byte cap before reading. Output passes through `normalizeImageSource()` — javascript/data URLs from a corrupted read would be stripped. **Abort:** `abort()` cancels the active `FileReader`; pre-aborted signals reject immediately.

**Tests:** integration through `uploadImage` command, factory-without-plugin path, adapter conflict, oversize error state on placeholder, abort via signal. Good happy-path coverage; MIME rejection branches untested in isolation.

### `upload-adapter-simple` (597 LOC, 8 tests, 🟧)

**Entry:** `SimpleUploadAdapter` plugin; factory registered on `image.upload.adapter`.

**Adapter:** `SimpleImageUploadAdapter` POSTs multipart form data via `XMLHttpRequest`. Progress flows through `xhr.upload` events. Response JSON is parsed and every string value sanitized through `normalizeImageSource()`; `default` key required.

**Config:** `uploadUrl`, `fieldName` (default `upload`), custom headers, `withCredentials`, `extraFormData`, `maxBytes: 10_000_000`, same default MIME list as base64.

**Security:** Response URL allowlist is delegated to `normalizeImageSource()` — unsafe protocols dropped per-value. **`uploadUrl` itself is not validated** — integrator responsibility; a misconfigured relative URL or off-origin endpoint is accepted as-is. CSRF mitigation is optional via `withCredentials` + server-side tokens in `headers`.

**Abort / progress:** mirrors base64 pattern — `abort()` calls `xhr.abort()`, signal wired on context. Tests include mock XHR progress, malformed JSON, unsafe URL stripping in `normalizeSimpleUploadResponse`.

**Duplication:** `assertAllowedImage()` is copy-pasted from base64 with identical logic — see I-041.

### `upload-adapter-uploadcare-like` (852 LOC, 6 tests, 🟧)

**Entry:** `UploadcareLikeAdapter` plugin; optional `openUploadcareLikePicker` command when a provider or `apiBaseUrl` is configured.

**Adapter:** `UploadcareLikeImageUploadAdapter` delegates to injectable `UploadcareLikeProvider.uploadFile()`. Reference HTTP provider (`HttpUploadcareLikeProvider`) POSTs JSON `{ publicKey, filename, mimeType, size, dataUrl }` to `{apiBaseUrl}/files` and reads asset payloads from flexible response shapes (`asset`, `file`, `result`, or root object).

**CDN layer:** `uploadcarelikeutils.ts` normalizes assets, builds transformation variants from config (`width`, `height`, `format`, `quality`, `fit`), constructs `srcset`/`sizes`, and sanitizes every URL through `normalizeImageSource()`. Unsafe variant URLs are dropped in tests.

**Security:** same MIME + `maxBytes` gate as siblings. Auth is header/credential configurable; no built-in signed-URL or CSRF token helpers — integrator supplies via `headers` / custom `provider`. **`UploadcareLikeImageUploadAdapter` does not implement `abort()`** — cancellation relies solely on the shared `AbortSignal` passed to `fetch`; the reference provider's `readFileAsDataUrl()` ignores abort during the base64-encoding step (I-042).

**Picker:** `openUploadcareLikePicker` command inserts a picked asset as an image without re-uploading. Custom `provider`/`picker` injection is first-class.

### `asset-manager` (893 LOC, 4 tests, 🟧)

**Architecture:** separate from image upload adapters. `AssetManager` = `AssetManagerEditing` + `AssetManagerUI`. Central `AssetRepository` (Observable) fronts an injectable `AssetManagerClient`.

**Clients:** `HttpAssetManagerClient` (fetch JSON to list/upload assets) and `InMemoryAssetManagerClient` (tests/demo). Upload sends `{ filename, mimeType, category, alt, dataUrl }` as JSON — same base64-over-HTTP pattern as the uploadcare-like reference provider, **not** the multipart simple adapter.

**Model integration:** `uploadAsset` command uploads then `insertImage` with responsive attributes from `createAssetImageAttributes()`. `insertAssetImage` inserts by repository ID. `AssetManagerView` renders searchable category grid with inline DOM (uses `@editor-clone/ui` `View` base, not Dialog/BalloonPanel composites from I-002).

**Normalization:** `normalizeAssetRecord()` requires `image/*` mimeType, sanitizes URLs, builds srcset from variants. Test confirms `javascript:` variant URLs are stripped.

**Gaps:** **No `maxBytes` or MIME allowlist at repository/command level** — only `file.type.startsWith('image/')` in `UploadAssetCommand`. A 100 MB PNG passes validation. Video/file asset types not supported (image-only by design). Storage abstraction duplicates base64-read + fetch-json upload logic found in upload adapters rather than sharing a utility module.

## Real gaps

### Upload adapters

1. **`assertAllowedImage()` triplicated** across base64, simple, and uploadcare-like with identical defaults diverging only in error message strings — maintenance hazard when caps or MIME lists change (I-041).
2. **Uploadcare-like adapter missing `abort()`** — `ImageUploadManager.abort()` calls `adapter.abort?.()` optionally; base64/simple cancel I/O explicitly; uploadcare-like relies on signal-only cancellation with a non-abortable FileReader pre-fetch in the HTTP provider (I-042).
3. **`uploadUrl` not validated** in simple adapter — unlike response URLs, the POST destination is trusted blindly.
4. **No shared upload progress/abort helper** — three parallel Promise+signal implementations (~40 lines each) with subtle differences (XHR vs FileReader vs fetch).

### Asset manager

1. **No upload size limit** — unlike all three image upload adapters, asset upload accepts arbitrarily large files (I-043).
2. **Image-only scope** — no video/generic file asset types; acceptable if README scope is "asset browser for images" but worth documenting for integrators expecting DAM breadth.
3. **Thin tests (4 cases / 893 LOC)** — no `HttpAssetManagerClient` fetch mock tests; repository error paths untested.
4. **Parallel upload pipeline** — asset HTTP client reimplements base64 JSON upload instead of composing an existing adapter.

## Sub-feature checklist (README Phase 15)

| Sub-feature                           | Package                        | Status | Notes                              |
| ------------------------------------- | ------------------------------ | ------ | ---------------------------------- |
| Base64 inline image upload            | upload-adapter-base64          | ✅     | 1.5 MB default cap                 |
| Simple HTTP multipart upload          | upload-adapter-simple          | ✅     | JSON multi-URL response            |
| Provider-style remote upload + picker | upload-adapter-uploadcare-like | ✅     | Injectable provider; CDN srcset    |
| Shared upload adapter interface       | image (+ adapters)             | ✅     | Factory on `image.upload.adapter`  |
| Progress reporting                    | all adapters                   | ✅     | via `context.update()`             |
| Abort signal                          | base64, simple                 | ✅     | uploadcare-like partial (I-042)    |
| MIME allowlist (configurable)         | all adapters                   | ✅     | not in asset-manager               |
| File size cap                         | all adapters                   | ✅     | missing in asset-manager (I-043)   |
| Asset browser (search/category)       | asset-manager                  | ✅     |                                    |
| Asset upload + insert                 | asset-manager                  | ✅     | no size gate                       |
| Responsive variant srcset             | asset-manager, uploadcare-like | ✅     | `normalizeImageSource` on all URLs |

## Verdict

- **Upload adapters:** **🟧** — three coherent implementations on a shared `@editor-clone/image` contract with consistent MIME caps, progress, and URL sanitization on outputs. Duplicated validation helpers and uploadcare-like abort gap are the main defects (I-041, I-042).
- **Asset manager:** **🟧** — functional image DAM-lite with safe URL normalization on records, but missing upload size enforcement is a real DoS/memory gap compared to sibling adapters (I-043). Test density is light.

**3 issues filed: I-041 (triplicated upload validation), I-042 (uploadcare-like abort gap), I-043 (asset-manager size cap).**
