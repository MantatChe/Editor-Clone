# P3-S06 — Multi-level Lists (legal-style numbering)

- SPDX-License-Identifier: MIT

## Goal

Add legal-style hierarchical numbering for numbered lists, displayed as `1`, `1.1`, `1.1.1`, while reusing the existing P3-S02 nested/multi-block list infrastructure.

## Model

- `listLegalStyle` is allowed on `list` elements only.
- Value: `true` means legal-style numbering is enabled for the selected numbered-list tree.
- Missing/false value means normal browser numbering.
- The attribute applies only to effective numbered lists; bulleted/todo lists must not be toggled.
- `listStart` and `listReversed` from P3-S05 affect the root level numbering.

## Conversion

- Upcast:
  - `<ol class="legal-list">`, `<ol data-editor-clone-legal-list="true">`, or Word-like `style` containing `mso-list:` is treated as legal-style numbered input.
  - Existing P3-S05 `start` / `reversed` and P3-S04 marker style hints are preserved when compatible.
- Data/editing downcast:
  - Root legal lists receive `class="legal-list"` and `data-editor-clone-legal-list="true"`.
  - Descendant generated/nested `<ol>` elements receive `class="editor-legal-list-level"` and `data-editor-clone-legal-list-level="true"`.
  - Each `<li>` receives `data-editor-clone-list-number="<legal path>"` (for example `2.1.1`).
  - Browser editing CSS renders these data attributes via `::before` and suppresses native list markers.
  - Clearing `listLegalStyle` removes legal-list classes/data markers and restores normal list output.

## UI

- Toolbar item: `legalList`.
- UI shape: compact toggle button labelled `Legal-style list`.
- Disabled outside numbered lists.
- Toggling applies/removes `listLegalStyle` on selected numbered list containers.

## Acceptance criteria

- Nested numbered lists serialize with stable legal numbers in `data-editor-clone-list-number`.
- Root `start` and `reversed` are reflected in the first-level legal path.
- Browser smoke verifies the toolbar toggle, marker suppression, and generated legal numbers.
- Legal-list data round-trips through `setData()`/`getData()`.

## Out of scope

- Full Word numbering-list metadata reconstruction beyond structural nested `<ol>` and `mso-list:` detection.
- Independent per-nested-level start/reversed properties.
- Cross-document counter continuation.
