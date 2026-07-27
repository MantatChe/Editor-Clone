<!-- SPDX-License-Identifier: MIT -->

# I-044 · `@editor-clone/import-word`: entire DOCX buffered and base64-encoded with no size guard

|               |                                           |
| ------------- | ----------------------------------------- |
| Severity      | 🟧 medium (browser memory exhaustion)     |
| Status        | open                                      |
| Discovered by | `docs/audit/per-package/import-export.md` |
| Affects       | `@editor-clone/import-word`                  |
| Linked spec   | _none yet_                                |

## Observation

`HttpWordImportClient.importWord()` (`importwordclient.ts:20-28`):

1. `await sourceToBytes(request.file)` — loads full Blob/ArrayBuffer into a `Uint8Array` with no length check.
2. `bytesToBase64(file)` — allocates a JavaScript string of ~4/3 the byte length.
3. POSTs JSON `{ dataBase64, filename, options }`.

`ImportWordCommand` accepts any `WordImportSource` without pre-validation.

There is no `importWord.maxBytes` config, no streaming upload, no chunked transfer.

## Why it matters

DOCX files are ZIP archives; integrators may accept multi-megabyte uploads server-side, but the **client** performs synchronous in-memory expansion before fetch. A 500 MB test file can freeze or crash the tab during `bytesToBase64` (which also uses `String.fromCharCode(...chunk)` per 32 KB slice — additional allocation churn).

Server-side XXE/ZIP-slip risks are delegated to the import server (no client parser), but **client-side unbounded read** is still an integrator-facing DoS vector in the browser.

## Audit-side suggestions

1. Add `importWord.maxBytes` with a sensible default (e.g., 25–50 MB) checked in command before client call.
2. Reject with clear error before `arrayBuffer()` / base64 when over cap.
3. Optional: use `FormData` + multipart upload path to avoid base64 expansion (API change).
4. Tests: file just under cap succeeds (mock client); over cap throws without calling client.

## Out of scope

- Server-side DOCX parsing security — no client parser exists.
- Export package limits — PDF/Word export send HTML strings, not raw file bytes; different threat model.

## Promotion path

Small config + guard in `ImportWordCommand` and/or `HttpWordImportClient`. High ROI for enterprise deployments with upload size policies.
