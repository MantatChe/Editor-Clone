# Phase 6 — Images (index)

Per-slice specs live alongside this file:

| Slice  | Spec                                             | Status                     |
| ------ | ------------------------------------------------ | -------------------------- |
| P6-S01 | [image-block-inline.md](./image-block-inline.md) | retroactive                |
| P6-S02 | [image-upload.md](./image-upload.md)             | retroactive                |
| P6-S03 | [image-resize.md](./image-resize.md)             | forward (decisions locked) |
| P6-S04 | [image-caption.md](./image-caption.md)           | forward                    |
| P6-S05 | [image-alt.md](./image-alt.md)                   | forward                    |
| P6-S06 | [image-via-url.md](./image-via-url.md)           | forward                    |
| P6-S07 | [image-styles.md](./image-styles.md)             | implemented                |
| P6-S08 | [image-link.md](./image-link.md)                 | implemented                |
| P6-S09 | [image-optimizer.md](./image-optimizer.md)       | implemented                |

Goal: semantic image widgets without breaking model/view/DOM layering. Image bytes and upload state stay out of persisted data unless explicitly modeled.
