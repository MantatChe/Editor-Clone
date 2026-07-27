# P15-S04 Uploadcare-style Adapter

- Adds `@editor-clone/upload-adapter-uploadcare-like` as a clean-room third-party-provider adapter shape.
- Provides an HTTP reference provider for `/files` uploads and `/picker` selection, while allowing integrators to inject their own provider or picker callback.
- Upload results can generate CDN URLs from configurable transformations and persist responsive `srcset`/`sizes` through the image upload pipeline.
- The adapter refuses to silently override another configured `image.upload.adapter`, so it conflicts with Base64 and Simple upload adapters by construction.
