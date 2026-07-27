<!-- SPDX-License-Identifier: MIT -->

# Phase 21 / Slice 02 — React Adapter

## Scope

P21-S02 adds `@editor-clone/react`, a thin React integration layer over `@editor-clone/headless-editor`.

- Package: `@editor-clone/react`.
- Peer dependencies: `react` and `react-dom`.
- Runtime dependency: `@editor-clone/headless-editor`.
- The adapter does not create a second editor engine or duplicate commands.

## Public API

- `EditorCloneReactEditor` — React component that mounts a headless editor into a React-owned DOM host.
- `useEditorCloneEditor(options)` — hook exposing `editableRef`, `editor`, `isReady`, and `error`.
- `useEditorCloneCommand(editor, commandName)` — hook exposing command existence, enabled state, value, and execute callback.

## Behavior

- Mount creates a `HeadlessEditor` with a host-provided editable element.
- `onReady` receives the editor once the headless runtime is ready.
- `onChange` receives serialized data after model data changes.
- Unmount destroys the editor, detaches observers, and restores host editable attributes through the headless runtime.
- Command hooks subscribe only to public command observable events.

## Acceptance coverage

- Unit coverage mounts the component with React DOM, verifies ready/change callbacks and rendered data, verifies unmount destroy/detach, and verifies command-state hook execution against the public command API.
- Clean-room note: no the reference editor vendor source, docs, or generated bundle was inspected for this slice.
