<!-- SPDX-License-Identifier: MIT -->

# I-074 · `@editor-clone/comments` + `@editor-clone/track-changes`: marker-editing overlay layer duplicated

|               |                                                   |
| ------------- | ------------------------------------------------- |
| Severity      | 🏗️ architecture (maintainability + drift risk)    |
| Status        | open                                              |
| Discovered by | `docs/audit/per-package/collaboration.md`         |
| Affects       | `@editor-clone/comments`, `@editor-clone/track-changes` |
| Linked spec   | _none yet_                                        |

## Observation

Both plugins implement nearly parallel stacks:

| Layer                               | `comments`                                   | `track-changes`             |
| ----------------------------------- | -------------------------------------------- | --------------------------- |
| Repository + Observable             | `CommentsRepository`                         | `TrackChangesRepository`    |
| Marker prefix                       | `comment:`                                   | `suggestion:`               |
| Data boundaries                     | `comment-start/end`                          | `suggestion-start/end`      |
| DataProcessor wrapper               | `CommentsDataProcessor`                      | `TrackChangesDataProcessor` |
| Editing downcast                    | `addMarker`/`removeMarker` → wrap view range | same pattern                |
| `_markerElements` Map               | yes                                          | yes                         |
| `tryMap*Range` + RangeError swallow | yes                                          | yes                         |
| `syncWithMarkerNames`               | yes                                          | yes                         |
| Sidebar view + UI component factory | yes                                          | yes                         |

There is **no shared** `@editor-clone/*` module for "model-anchored marker overlay" (data marker registration, editing wrap/unwrap, processor inject/strip of `data-editor-clone-marker-*` attrs).

Future fixes (a11y, z-index when comment overlaps suggestion, collab-aware marker sync) must be applied twice.

## Why it matters

Collaboration features frequently co-install (comments + track changes + real-time). Divergence between the two copies already shows small differences (comment uses `<mark>`, suggestion uses `<span>`; highlight priority 6 vs 7). A shared primitive would reduce regression surface when engine marker behavior changes (I-007, I-072).

## Audit-side suggestions

1. **Extract `@editor-clone/marker-annotations` or engine-adjacent helper** with:
   - configurable prefix, view element factory, data tag names
   - shared `registerMarkerEditingDowncast(editor, options)`
   - shared DataProcessor attribute inject/strip
2. **Migrate comments + track-changes** to the helper without changing wire format.
3. **Add one cross-plugin test:** comment range overlapping suggestion range — assert both markers survive round-trip.

## Out of scope

- Merging comment and suggestion domain models (different lifecycles).
- Real-time transport — separate packages.

## Promotion path

Refactor slice after P14 feature completeness; pair with I-072 structural tests to validate shared helper once.
