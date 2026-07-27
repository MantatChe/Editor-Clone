# P18-S08 — Invisible Characters

## Goal

Provide an editing-only `invisibleCharacters` toggle that shows otherwise hidden
authoring characters without changing model content, selection positions, copied
content, or serialized data.

## Scope

- New package: `@editor-clone/invisible-characters`.
- Classic editor integration through the default plugin set and developer toolbar.
- Markers are rendered into a `contenteditable="false"`, `aria-hidden="true"`
  overlay layer, not into the model or serializer.

## Markers

| Source                                                            | Marker                 |
| ----------------------------------------------------------------- | ---------------------- |
| Ordinary space                                                    | `·`                    |
| Tab                                                               | `→`                    |
| Hard break (`<br>`)                                               | `↵`                    |
| Paragraph/list item end                                           | `¶`                    |
| No-break spaces                                                   | `⍽`                    |
| Zero-width space/non-joiner/joiner, word joiner, BOM, soft hyphen | compact textual labels |

## Acceptance criteria

- Toggling the command adds/removes only editing root/host classes and the overlay
  layer.
- `editor.getData()` is byte-for-byte unchanged across toggle on/off.
- Model selection parent and offset are unchanged across toggle on/off.
- Overlay markers are `contenteditable="false"`, `aria-hidden="true"`, and
  pointer-event inert.
- The collector skips its own overlay layer so repeated refreshes cannot recurse
  or duplicate markers.
