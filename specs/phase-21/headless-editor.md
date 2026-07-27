<!-- SPDX-License-Identifier: MIT -->

# Phase 21 / Slice 01 — Headless Editor Runtime

## Scope

P21-S01 adds `@editor-clone/headless-editor`, a toolbar-free editor runtime for host applications that want to provide their own UI shell.

- Package: `@editor-clone/headless-editor`.
- Entry point: `HeadlessEditor.create()`.
- Default plugins: editing/data-only paragraph, inline styles, undo, typing, and enter support.
- The package does not create Classic UI, toolbar views, component factories, or wrapper chrome.

## Behavior

- Creates the same core model, data, conversion, command, plugin, event, and keystroke stack exposed by `Editor`.
- Accepts initial data as a string, an existing host `HTMLElement`, or `HeadlessEditorConfig`.
- `attachEditable(element)` mounts the editing view into a host-provided element without replacing that element.
- `detachEditable()` removes DOM observers/listeners, detaches the renderer, and restores editor-managed host attributes.
- After detach, future model/data changes remain model-only until a host attaches a new editable.
- Destroying the editor always tears down any active editable mount before destroying commands/plugins.

## DOM ownership

A host owns layout, toolbar, routing, state management, and component rendering. The headless runtime owns only editor-managed editable behavior while attached:

- `contenteditable`;
- `spellcheck`;
- `role`;
- `aria-multiline`;
- `aria-label` when configured.

Those attributes are restored to their previous values on detach.

## Acceptance coverage

- Unit coverage validates creating a ready editor without `ui`, public commands/model/data/conversion/events, host mount without replacement, host bootstrap from an element, full detach, observer cleanup, attribute restoration, and no stale DOM writes after detach.
- The engine view document exposes renderer detach support so headless remount/detach cycles do not leak renderer writes into old hosts.
- Clean-room note: no the reference editor vendor source, docs, or generated bundle was inspected for this slice.
