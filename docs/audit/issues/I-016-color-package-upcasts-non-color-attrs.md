<!-- SPDX-License-Identifier: MIT -->

# I-016 · `@editor-clone/color` secretly upcasts non-color inline visual attributes

|               |                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------- |
| Severity      | 🟧 medium (data integrity + layering violation)                                             |
| Status        | open                                                                                        |
| Discovered by | `docs/audit/per-package/text-formatting.md`                                                 |
| Affects       | `@editor-clone/color`, indirectly `@editor-clone/basic-styles`, `@editor-clone/general-html-support` |
| Linked spec   | _none yet_                                                                                  |

## Observation

`packages/color/src/colorutils.ts` exports `applyInlineStyleAttributesToChildren(children, style, schema)`. Despite its position in the `color` package, this function reads SIX CSS properties from a `style=""` declaration and writes them into model attributes:

| CSS property                      | Model attribute       | Owned by       |
| --------------------------------- | --------------------- | -------------- |
| `font-family`                     | `fontFamily`          | `font`         |
| `font-size`                       | `fontSize`            | `font`         |
| `color`                           | `fontColor`           | `color`        |
| `background-color` / `background` | `fontBackgroundColor` | `color`        |
| `font-weight` (bold/bolder/≥600)  | `bold`                | `basic-styles` |
| `font-style: italic`              | `italic`              | `basic-styles` |
| `text-decoration: underline`      | `underline`           | `basic-styles` |
| `text-decoration: line-through`   | `strikethrough`       | `basic-styles` |

Each write is gated by `schema.checkAttribute('$text', attrName)` so attributes for missing plugins are skipped silently. **The layering smell** is that `color` makes editorial decisions about how a `<span style="font-weight:bold">` becomes a `bold` model attribute — that's `basic-styles`'s concern.

## Why it matters

- **Silent model corruption on partial plugin load**: A user who imports `Color` but not `Bold` and pastes `<span style="font-weight: 700; color: red">x</span>` gets — correctly — a `fontColor: red` model attribute, AND silently AVOIDS the `bold: true` write because `schema.checkAttribute('$text', 'bold')` returns false. Currently this is the SAFE branch. But if a future engine change makes `bold` allowed by default (e.g. via `general-html-support`), the same paste suddenly writes `bold: true` with no plugin to render it, producing model nodes that can't be downcast back to HTML. **Today's safety is incidental.**
- **Hidden cross-package coupling**: `color` imports `normalizeFontFamily` and `normalizeFontSize` from `@editor-clone/font`. That's a direct dependency. But it ALSO calls its own private `isBoldFontWeight` (see I-015) without consulting `basic-styles`. The contract "what does CSS font-weight 700 mean" lives in two places.
- **Upgrade fragility**: if `basic-styles` later adds `letter-spacing` or `text-transform` as model attributes, the `color` package's upcast won't know about them. New visual styles will not round-trip through the editor unless the contract is centralized.
- **Test gap**: there's no test that asserts `applyInlineStyleAttributesToChildren` writes the SAME model state as `BoldEditing._registerUpcast` on the same `<span style="font-weight:700">`. The two paths exist in parallel and could disagree.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Move the "CSS style → model attribute" upcast logic to a single owner.** Most natural home: `@editor-clone/general-html-support` (which is currently 🟥 / thin in the audit). Each feature package then registers a single `cssProperty → modelAttribute` declarative mapping that `general-html-support` consumes.
2. **Or — split `applyInlineStyleAttributesToChildren` per package**: each of `font`, `color`, `basic-styles` registers its own `<span style="…">` upcast for the properties it owns. The `color` package only writes `fontColor` and `fontBackgroundColor`. The `consume` system in the upcast dispatcher then naturally handles the multi-property `<span>`.
3. **Add regression test**: for each CSS property, paste `<span style="…">x</span>` and assert the model state matches whatever `<strong>` (etc.) produces. Catches drift.
4. **Schema agnosticism**: until the move, document the contract — `color` consumes 8 style properties on upcast, listed in `applyKnownVisualStyleAttrs`. Make it explicit so the next person editing `basic-styles` knows to also update `color`.

## Out of scope

- The decision of whether CSS `text-decoration-line: line-through` (the spec-modern variant) should also map to `strikethrough`. Currently only `line-through` (legacy) is recognized.
- The role of CSS shorthand resolution (`text-decoration: underline overline red wavy` → which sub-properties dominate). The current regex `\\bunderline\\b` handles the common case.

## Promotion path

Bigger than I-015 — affects multiple packages and changes upcast precedence. Most natural home: a `specs/phase-<N>/inline-style-upcast-centralization.md`. Should land before `general-html-support` is fleshed out, since that's where the consolidated upcast will live.
