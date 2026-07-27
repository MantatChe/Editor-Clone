# P6-S02 — Image Upload Adapter

**Status:** retroactive (split from former `images.md`; code in `packages/image/src/imageupload.ts`)

## Behavior

When an upload adapter is configured, pasted image files trigger `uploadImage` instead of immediate base64 insert. Upload lifecycle attributes coordinate editing UI; they never appear in `getData()` output.

## Schema additions

- Transient attributes on `image` / `imageInline`:
  - `uploadId`, `uploadStatus`, `uploadProgress`, `uploadError`

## Configuration

```ts
image: {
  upload: {
    adapter: null | ((ctx: { file, uploadId, signal, update }) => {
      upload(): Promise<{ src, alt? }>;
      abort?(): void;
    })
  }
}
```

## Commands

- `uploadImage({ file, inline?, alt?, previewSrc? })` — inserts preview image, runs adapter.
- `abortImageUpload({ uploadId? })` — aborts by id or selected uploading image.

## Conversion rules

- **Editing downcast:** exposes `data-editor-clone-upload-status`, `data-editor-clone-upload-progress`, `data-editor-clone-upload-error`, `aria-busy` while uploading.
- **Data downcast:** strips all upload attributes; emits clean image HTML even on error/aborted state.

## Edge cases

- Adapter result normalized through `normalizeImageSource()` before replacing preview `src`.
- Completion checks `AbortSignal.aborted` after `upload()` resolves.
- No adapter → P6-S01 base64 paste fallback unchanged.
- `destroy()` aborts all in-flight uploads.

## Out of scope

- Concrete cloud adapters (Phase 15).

## References (Class A only)

- Architecture: Ch. 4.3 (commands), Ch. 7.1 (I/O safety)
