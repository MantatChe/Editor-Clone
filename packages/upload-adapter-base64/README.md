# @editor-clone/upload-adapter-base64

Clean-room base64 image upload adapter. Loading `Base64UploadAdapter` wires the image package upload pipeline so dropped, pasted, or command-uploaded images are saved as `data:image/...;base64,...` sources in the serialized HTML.

The plugin intentionally conflicts with any preconfigured `image.upload.adapter`; use only one upload adapter at a time.
