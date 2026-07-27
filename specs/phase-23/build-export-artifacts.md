# P23-S05 Build Export Artifacts

P23-S05 adds deterministic export artifacts for accepted editor builder selections. The exporter consumes the P23-S02 resolver output and produces a reproducible manifest, a typed custom-editor module, package metadata, and usage notes. Rejected selections must stay blocked instead of silently producing a happy-path build.

## Acceptance criteria

- Accepted resolver output produces `builder-config.json`, `src/custom-editor.ts`, `package.json`, and `README.md` artifacts.
- Artifact content is deterministic for the same feature selection and options, with stable content hashes.
- Generated package metadata includes every selected workspace package plus the ClassicEditor base package used by the generated factory.
- Experimental and premium features surface warnings in the export bundle.
- Rejected selections produce no artifacts and show the resolver error as the blocking reason.
- The editor-builder UI exposes the artifact list and read-only artifact contents next to the resolver and live preview panels.
