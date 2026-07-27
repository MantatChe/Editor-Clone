# @editor-clone/upload-adapter-simple

Clean-room multipart image upload adapter. Loading `SimpleUploadAdapter` wires the image package upload pipeline so dropped, pasted, or command-uploaded images are sent to a configured HTTP endpoint as `multipart/form-data` and resolved from a JSON response shaped like `{ "default": "url", "800": "url", ... }`.

The plugin intentionally conflicts with any preconfigured `image.upload.adapter`; use only one upload adapter at a time.
