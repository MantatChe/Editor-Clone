<!-- SPDX-License-Identifier: MIT -->

# Phase 23 / Slice 04 — Live Preview Sandbox

P23-S04 adds `@editor-clone/builder-preview`, a live preview session and sandbox wrapper that rebuilds safely as feature selections change.

## Acceptance Contract

- Valid feature selections rebuild a preview editor from resolver output.
- Resolver-invalid combinations isolate the preview and return a warning rather than crashing the Builder app.
- Compatible rebuilds preserve current preview content.
- Preset/sample switches choose a schema-compatible sample document, warning when the requested sample needs missing features.
- Adapter failures render inside the preview panel while the builder shell keeps running.
- A Classic editor preview adapter can mount supported local plugins and reports unsupported feature ids without mutating the resolved export configuration.
- The earlier `BuilderPreviewSession` compatibility API remains available for app-level smoke tests and simple headless preview flows.

## Clean-room boundary

Preview logic reads only local manifests, resolver output, local sample documents, and local editor adapter APIs. It does not inspect upstream editor source, upstream docs, or restricted generated bundles.
