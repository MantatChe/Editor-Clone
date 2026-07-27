# P6-S01 Self Review — block/inline image widgets

## Scope checked

- Implementation surface: `packages/widget/src/*`, `packages/image/src/*`, ClassicEditor toolbar integration, playground aliases, package metadata, unit tests, and P6 browser smoke.
- Clean-room check: implementation uses only project primitives plus general HTML image/clipboard semantics. No Reference Editor implementation/docs were consulted.

## Findings

- PASS — model/view/data separation remains explicit: image commands mutate model, conversion owns data/editing HTML, widget helper only marks editing-view objects.
- PASS — data output stays clean: editing widget classes, handles, roles, `contenteditable`, and widget styles are not emitted by data downcast.
- PASS — inline insertion handles caret-in-text by splitting the text node and preserving text attributes on both sides.
- PASS — image paste is isolated to image file clipboard payloads and stops before the plain-text clipboard pipeline consumes the event.
- PASS — source normalization blocks script-like schemes and non-image data URLs before model insertion.

## Risks / follow-up

- The toolbar still uses a prompt fallback for manual URL input; P6-S06 should replace this with a proper dialog/dropdown.
- Widget selection is non-editable and handle-visible, but keyboard widget navigation can be expanded after the widget infrastructure matures.
- Upload lifecycle, resize, captions, alt-text authoring UI, styles, image links, and optimizer are intentionally deferred to later Phase 6 slices.
