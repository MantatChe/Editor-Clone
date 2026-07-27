# Editor Clone

An independent, clean-room rich-text editing system built in TypeScript. The repository contains the editing engine, document model, conversion pipeline, UI primitives, collaboration runtime, browser playgrounds, and a broad automated test suite.

The goal is not a thin `contenteditable` wrapper. Editor Clone treats editing as a structured system with explicit model operations, selections, schema rules, undo/redo history, rendering, commands, plugins, and deterministic collaboration primitives.

## What is implemented

- Structured document model, ranges, selections, markers, schema, and operations
- Model/view conversion and DOM rendering
- Typing, clipboard, drag-and-drop, undo/redo, and IME-aware input handling
- Headings, lists, links, tables, images, media, code blocks, and rich text styles
- Comments, track changes, revision history, mentions, and collaboration foundations
- Headless, React, Vue, static-rendering, JSON, and browser integrations
- Editor builder, feature manifests, and runnable playgrounds
- Unit, property, fuzz, browser, accessibility, performance, and visual-regression tests

## Architecture

```text
User input / commands
        ↓
Editing controller
        ↓
Document model + operations + history
        ↓
Conversion dispatchers
        ↓
View tree + DOM renderer
```

Packages are intentionally small and composable. Features register schema rules, converters, commands, and UI rather than mutating the editor through hidden global state.

## Run locally

Requirements: Node.js 22 and pnpm.

```bash
pnpm install --frozen-lockfile
pnpm --filter @editor-clone-app/playground dev
```

Then open the URL printed by Vite.

Useful verification commands:

```bash
pnpm typecheck
pnpm build
pnpm test
pnpm test:browser
```

## Repository map

```text
apps/       browser playgrounds, builder, collaboration server, end-to-end tests
packages/   editing engine and feature packages
examples/   framework integration examples
specs/      behavior-first implementation contracts
tests/      cross-package property and fuzz tests
tools/      build, compliance, performance, and browser-test tooling
docs/       architecture, audits, decisions, and contributor runbooks
```

## Clean-room policy

This project is independently implemented from public standards, documented behavior, and original tests. It does not incorporate third-party editor source code. The compliance policy and dependency rules live in [`docs/legal/LICENSE-POLICY.md`](docs/legal/LICENSE-POLICY.md).

## Status

Active development. The core runtime and a large editor surface are implemented, while long-running compatibility, fuzzing, and browser-hardening work continues. See the test scripts in [`package.json`](package.json) for the current verification surface.

## License

MIT. See [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE).
