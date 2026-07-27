<!-- SPDX-License-Identifier: MIT -->

# I-015 · `isBoldFontWeight` duplicated across `basic-styles` and `color`

|               |                                                        |
| ------------- | ------------------------------------------------------ |
| Severity      | 🟨 minor (drift risk; both copies currently identical) |
| Status        | open                                                   |
| Discovered by | `docs/audit/per-package/text-formatting.md`            |
| Affects       | `@editor-clone/basic-styles`, `@editor-clone/color`          |
| Linked spec   | _none yet_                                             |

## Observation

The CSS `font-weight` recognizer is implemented twice with identical logic but no cross-import.

`packages/basic-styles/src/bold/upcasthelpers.ts` (exported):

```ts
export function isBoldFontWeight(style: string): boolean {
  const match = /font-weight\s*:\s*([^;]+)/i.exec(style);
  if (!match) return false;
  const value = match[1]!.trim().toLowerCase();
  if (value === 'bold' || value === 'bolder') return true;
  const numeric = Number.parseInt(value, 10);
  return Number.isFinite(numeric) && numeric >= 600;
}
```

`packages/color/src/colorutils.ts` (module-local):

```ts
function isBoldFontWeight(value: string): boolean {
  if (!value) return false;
  if (value === 'bold' || value === 'bolder') return true;
  const numeric = Number.parseInt(value, 10);
  return Number.isFinite(numeric) && numeric >= 600;
}
```

The two copies differ in input shape — the basic-styles version takes the whole `style` string and runs a regex extraction; the color version takes a pre-extracted value (assumes the caller already split on `;`). Otherwise the spec interpretation is identical: keyword `bold`/`bolder`, or numeric value ≥ 600 per CSS Fonts Level 4.

## Why it matters

- **Drift candidate**: if one is updated (e.g. someone adds `lighter`→`<400` as not-bold for completeness, or `font-weight: var(--w)` as a special case), the other will silently disagree. Upcast of the same `<span style="font-weight: …">` could produce different model output depending on whether the user has `Bold` or `Color` loaded.
- **Hidden cross-package coupling**: `color`'s `applyKnownVisualStyleAttrs` writes `bold: true` when the CSS `font-weight` is heavy, using its private copy. So `color` makes editorial decisions about what "bold" means without consulting `basic-styles`. The package boundary is real but the contract isn't.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Promote `isBoldFontWeight` to a shared utility** — most natural home: `@editor-clone/utils/css.ts` or a new sibling module. Both callers import from there.
2. **Or — extract to `@editor-clone/general-html-support` (or its planned successor)** as part of a unified CSS-style → model-attribute upcast layer. This is the larger refactor — see I-016.
3. **Add a single regression test** asserting `isBoldFontWeight('500')` and `isBoldFontWeight('700')` from both call sites agree. Failing this test catches the drift.

## Out of scope

- Defining the full CSS Fonts Level 4 `font-weight` resolution (e.g. interpolated `font-weight: var(--w)`). The current "keyword OR numeric ≥ 600" is conservative and good enough.

## Promotion path

Pure tech-debt cleanup. Most natural home: tucked into the next P-slice that touches either package. No spec required; could be a 30-minute commit.
