<!-- SPDX-License-Identifier: MIT -->

# Phase 22 / Slice 04 — Performance Benchmarks

P22-S04 provides a repeatable local/CI benchmark harness for core editing costs.

## Acceptance Contract

- `tools/scripts/perf-gate.mjs` runs deterministic benchmark cases and writes machine-readable JSON when requested.
- Benchmarks cover typing-like model insertion, repeated selection movement, large downcast, large paste/import, JSON snapshot, and static render paths.
- Thresholds are explicit in `benchmarks/perf-thresholds.json`.
- Protected branch / CI / release mode fails closed when a measured case exceeds its threshold.

## Policy

- Threshold updates are code-reviewable source changes, never hidden command-line magic.
- A benchmark can be marked advisory only while a phase is still experimental, but protected branch gates still fail for protected cases.
