<!-- SPDX-License-Identifier: MIT -->

# I-042 · `@editor-clone/upload-adapter-uploadcare-like`: adapter omits `abort()`; reference provider FileReader is non-cancellable

|               |                                                        |
| ------------- | ------------------------------------------------------ |
| Severity      | 🟧 medium (inconsistent cancel UX vs sibling adapters) |
| Status        | open                                                   |
| Discovered by | `docs/audit/per-package/upload-and-assets.md`          |
| Affects       | `@editor-clone/upload-adapter-uploadcare-like`            |
| Linked spec   | _none yet_                                             |

## Observation

`ImageUploadAdapter` defines optional `abort?(): void` (`packages/image/src/imageupload.ts:40-42`). `ImageUploadManager.abort()` calls `record.adapter?.abort?.()` after aborting the shared `AbortController`.

**Sibling adapters implement abort:**

- `Base64ImageUploadAdapter.abort()` — aborts active `FileReader` (`base64uploadadapter.ts:34-36`).
- `SimpleImageUploadAdapter.abort()` — aborts active `XMLHttpRequest` (`simpleuploadadapter.ts:40-42`).

**Uploadcare-like adapter does not:**

- `UploadcareLikeImageUploadAdapter` has no `abort()` method (`uploadcarelikeadapter.ts:10-33`).

Cancellation currently relies on the shared `AbortSignal` passed to `UploadcareLikeProvider.uploadFile()`. The reference `HttpUploadcareLikeProvider` forwards `signal` to `fetch()` but runs `readFileAsDataUrl()` **before** fetch with no signal hook (`httpuploadcarelikeprovider.ts:17-20`, `84-90`). A user cancelling during base64 encoding of a large file cannot interrupt the read.

## Why it matters

Upload cancel is user-visible during slow networks or large files. Base64 and simple adapters explicitly tear down I/O handles; uploadcare-like leaves encoding running and only aborts the subsequent HTTP request. Under memory pressure, finishing a 10 MB FileReader encode after the user clicked "cancel" is wasteful and confusing (placeholder may show `aborted` while CPU still spikes).

## Audit-side suggestions

1. Add `abort()` to `UploadcareLikeImageUploadAdapter` that aborts an internal `AbortController` or delegates to provider if extended with `abortFileUpload?`.
2. Thread `AbortSignal` through `readFileAsDataUrl()` in `HttpUploadcareLikeProvider` (abort listener on FileReader).
3. Add test: start upload, call `abortImageUpload` mid-flight, assert provider fetch not called / reader aborted.

## Out of scope

- Custom third-party providers — they may already handle abort via `signal`; this issue targets adapter contract parity and the reference HTTP provider.

## Promotion path

Small focused fix in the next upload-adapter slice. Pair with adapter abort test mirroring base64/simple specs.
