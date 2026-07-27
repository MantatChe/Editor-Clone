<!-- SPDX-License-Identifier: MIT -->

# Phase 21 / Slice 03 — Vue Adapter

## Scope

P21-S03 adds `@editor-clone/vue`, a thin Vue integration layer over `@editor-clone/headless-editor`.

- Package: `@editor-clone/vue`.
- Peer dependency: `vue`.
- Runtime dependency: `@editor-clone/headless-editor`.
- The adapter does not create a second editor engine or duplicate commands.

## Public API

- `EditorCloneVueEditor` — Vue component that mounts a headless editor into a Vue-owned DOM host.
- `useEditorCloneEditor(options)` — composable exposing `editableRef`, `editor`, `isReady`, and `error` refs.
- `useEditorCloneCommand(editorRef, commandName)` — composable exposing command existence, enabled state, value, and execute callback.

## Behavior

- Component mount creates a `HeadlessEditor` with a host-provided editable element.
- `ready`, `change`, `error`, and `destroy` events bridge headless lifecycle/data events into Vue.
- Component unmount destroys the editor, detaches observers, and restores host editable attributes through the headless runtime.
- Command composables subscribe only to public command observable events and clean subscriptions through Vue effect cleanup.

## Acceptance coverage

- Unit coverage mounts the component with Vue runtime, verifies ready/change callbacks and rendered data, verifies unmount destroy/detach, and verifies command-state composable execution against the public command API.
- Clean-room note: no the reference editor vendor source, docs, or generated bundle was inspected for this slice.
