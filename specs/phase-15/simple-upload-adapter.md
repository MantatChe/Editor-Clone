# P15-S02 Simple Upload Adapter

- Adds `@editor-clone/upload-adapter-simple` for configurable HTTP image uploads.
- Sends accepted images as `multipart/form-data` to `simpleUploadAdapter.uploadUrl` using the configured field name, headers, credentials flag, max-byte limit, allowed MIME types, and extra form fields.
- Expects JSON shaped as `{ "default": "url", ...sizes }`; the `default` URL is written back through the existing image upload pipeline and safe extra size URLs are preserved on the adapter result for future responsive-image consumers.
- Conflicts with any pre-existing `image.upload.adapter`, including the base64 adapter, so only one upload backend owns the image pipeline at a time.
