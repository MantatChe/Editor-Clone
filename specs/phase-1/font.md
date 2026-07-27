# P1-S06 — Font family + size

## Status

Implemented after P1-S05 Subscript & Superscript.

## Scope

Font adds two string-valued model text attributes and toolbar dropdowns:

- schema allows `fontFamily` and `fontSize` on `$text`;
- command names: `fontFamily`, `fontSize`;
- toolbar component names: `fontFamily`, `fontSize`;
- no default keystrokes;
- data/editing downcast emits `<span style="font-family:...">` and `<span style="font-size:...">`;
- upcast accepts `<span style="font-family:...">` and `<span style="font-size:...">`.

## Canonical data shape

```html
<p><span style="font-family: Georgia, serif">x</span></p>
<p><span style="font-size: 20px">x</span></p>
```

When both are present, canonical output nests size outside family:

```html
<p>
  <span style="font-size: 20px"><span style="font-family: Georgia, serif">x</span></span>
</p>
```

## Supported values

- Font family values are conservative comma-separated CSS family lists: letters, numbers, spaces, quotes, underscores, hyphens, periods and commas only.
- Font size values support `px`, `pt`, `em`, `rem`, `%`, and CSS size keywords such as `small`, `medium`, `large`, `smaller`, `larger`.
- Invalid values are treated as removal/no-op and are never serialized into `style` attributes.

## Command behavior

- Collapsed selection sets pending `fontFamily` / `fontSize` for the next insertion.
- Selecting the first default/no-format option removes the attribute; at a collapsed caret inside a font run it stores explicit pending `false` so typing can exit the run.
- Non-collapsed selection applies the chosen value to non-code text only.
- Inline code remains exclusive: applying font skips code text; applying code removes font attributes.
- After applying/removing formatting on a range, selection collapses to the range end and carries the resulting pending attribute state.

## UI

- `fontFamily` and `fontSize` are native compact dropdown controls for P1-S06.
- Presets are configurable via `font.family.options` and `font.size.options`.
- Options may be strings or `{ title, model }` objects. `{ model: null }` is the Default/removal option.

## Out of scope

- Arbitrary CSS parser fidelity.
- Web-font loading.
- Unit conversion or computed-style normalization.
- Color/highlight; those ship in P1-S07.
