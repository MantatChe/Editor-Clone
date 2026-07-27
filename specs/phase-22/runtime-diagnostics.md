<!-- SPDX-License-Identifier: MIT -->

# Phase 22 / Slice 05 — Runtime Diagnostics and Crash Reports

P22-S05 adds an optional diagnostics recorder for runtime bug reports. It captures enough structure to reproduce failures without collecting document text by default.

## Acceptance Contract

- `@editor-clone/diagnostics` exports a plugin and standalone recorder helpers.
- The recorder tracks command names, sanitized selection snapshots, model versions, operation summaries, and sanitized error metadata.
- `createBugReport()` returns a shareable JSON object with format/version metadata and recent entries.
- Document text is omitted unless `includeDocumentText: true` is explicitly configured.
- The recorder is optional and has bounded memory.
