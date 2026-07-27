<!-- SPDX-License-Identifier: MIT -->

# I-041 · Upload adapters: `assertAllowedImage` triplicated across three packages

|               |                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------- |
| Severity      | 🟧 medium (maintainability; drift risk on security caps)                                                            |
| Status        | open                                                                                                                |
| Discovered by | `docs/audit/per-package/upload-and-assets.md`                                                                       |
| Affects       | `@editor-clone/upload-adapter-base64`, `@editor-clone/upload-adapter-simple`, `@editor-clone/upload-adapter-uploadcare-like` |
| Linked spec   | _none yet_                                                                                                          |

## Observation

Each upload adapter ships an identical `assertAllowedImage(file, config)` function:

- `packages/upload-adapter-base64/src/base64uploadadapter.ts:77-84`
- `packages/upload-adapter-simple/src/simpleuploadadapter.ts:95-102`
- `packages/upload-adapter-uploadcare-like/src/uploadcarelikeadapter.ts:35-44`

All three:

1. Reject non-`image/*` MIME types.
2. Check against configurable `allowedMimeTypes` (same defaults in each config module).
3. Enforce configurable `maxBytes` (defaults differ: base64 1.5 MB, simple/uploadcare-like 10 MB).

Only the error message prefix differs (`Base64 upload…`, `Simple upload…`, `Uploadcare-like…`).

## Why it matters

Security caps and MIME allowlists are the first line of defense against oversized uploads and unexpected file types. When the same logic is copy-pasted three times, a future change (e.g., adding `image/avif`, tightening default `maxBytes`, or rejecting empty `file.type`) must land in three places or silently diverge. `@editor-clone/asset-manager` already omits this helper entirely (see I-043), suggesting the validation layer was never centralized.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. Extract a shared `assertAllowedImageUpload(file, config)` into `@editor-clone/image` next to `ImageUploadContext`, accepting `{ maxBytes, allowedMimeTypes, label? }`.
2. Re-export thin wrappers from each adapter package if backward-compatible named exports are required.
3. Table-drive tests once in `image` package; adapter tests focus on transport-specific behavior only.

## Out of scope

- Changing default `maxBytes` values — product decision, not deduplication.
- Asset-manager upload validation — tracked separately as I-043.

## Promotion path

Low-risk refactor suitable for the next P15 touch or a dedicated hygiene slice. Single PR with no behavior change if tests are moved, not rewritten.
