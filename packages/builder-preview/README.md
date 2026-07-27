<!-- SPDX-License-Identifier: MIT -->

# @editor-clone/builder-preview

Isolated live preview sandbox and session helpers for editor builder feature selections (P23-S04).

The package exposes two clean-room preview surfaces:

- `createBuilderPreviewSandbox()` mounts a resolver-aware preview panel with sample documents, schema-compatible content preservation, adapter failure isolation, and Classic editor preview support through `@editor-clone/builder-preview/classic`.
- `BuilderPreviewSession` / `createBuilderPreview()` preserve the earlier headless-preview session API used by the builder app tests and compatibility surface.

Clean-room boundary: preview behavior is driven by local resolver output, local sample documents, and local editor adapters only.
