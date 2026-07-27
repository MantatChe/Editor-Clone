# P15-S01 Base64 upload adapter

- Scope: `packages/upload-adapter-base64/**`.
- Provides `Base64UploadAdapter`, `Base64ImageUploadAdapter`, and `createBase64UploadAdapterFactory()`.
- Loading the plugin wires `image.upload.adapter` so image uploads resolve to `data:image/...;base64,...` sources and are saved directly in serialized HTML.
- The plugin fails fast when another upload adapter is already configured; upload adapters are mutually exclusive.
- Includes size/type guardrails, progress updates, abort support, optional alt text inference from file names, package API report, changeset, and tests.
- No the reference editor vendor source, docs, package code, or generated bundles were inspected.
