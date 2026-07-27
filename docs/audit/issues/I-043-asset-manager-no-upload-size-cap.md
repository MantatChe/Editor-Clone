<!-- SPDX-License-Identifier: MIT -->

# I-043 · `@editor-clone/asset-manager`: asset upload has no byte cap or MIME allowlist

|               |                                               |
| ------------- | --------------------------------------------- |
| Severity      | 🟧 medium (browser memory / DoS footgun)      |
| Status        | open                                          |
| Discovered by | `docs/audit/per-package/upload-and-assets.md` |
| Affects       | `@editor-clone/asset-manager`                    |
| Linked spec   | _none yet_                                    |

## Observation

All three image upload adapters enforce configurable limits before reading file bytes:

- `DEFAULT_BASE64_UPLOAD_MAX_BYTES = 1_500_000`
- `DEFAULT_SIMPLE_UPLOAD_MAX_BYTES = 10_000_000`
- `DEFAULT_UPLOADCARE_LIKE_MAX_BYTES = 10_000_000`

Each calls `assertAllowedImage()` with MIME allowlist defaults (`png`, `jpeg`, `jpg`, `gif`, `webp`).

**Asset manager upload path:**

- `UploadAssetCommand.execute()` checks only `file.type.startsWith('image/')` (`uploadassetcommand.ts:25`).
- `HttpAssetManagerClient.uploadAsset()` reads the entire file to a data URL via `readFileAsDataUrl()` with no size check (`assetclient.ts:21-36`).
- `InMemoryAssetManagerClient.uploadAsset()` same — no cap (`assetclient.ts:69-83`).

There is no `assetManager.maxBytes` or `allowedMimeTypes` config key in `AssetManagerEditing` init.

## Why it matters

A user (or compromised integration) selecting a 200 MB image triggers full in-memory base64 encoding before any network call. Unlike adapter packages, there is no early reject. Reference asset server accepts JSON `dataUrl` payloads — oversized uploads stress both browser and server.

## Audit-side suggestions

1. Add `assetManager.maxBytes` and `assetManager.allowedMimeTypes` config with defaults aligned to simple upload adapter (or stricter).
2. Reuse shared validation helper from I-041 refactor, or duplicate minimally in `UploadAssetCommand` + clients.
3. Table-driven tests: oversize file rejected before FileReader; unsupported MIME rejected.

## Out of scope

- Video/generic file assets — product scope decision, not this cap fix.
- Server-side limits on reference asset server — separate ops concern.

## Promotion path

Natural companion to I-041 centralization. Can land independently as a one-file config + guard in `UploadAssetCommand`.
