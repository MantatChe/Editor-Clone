# P1-S07 — Color + Highlight

## Status

Implemented after P1-S06 Font family + size.

## Scope

Color adds two string-valued model text attributes:

- `fontColor` for foreground color;
- `fontBackgroundColor` for inline background color.

Highlight adds one named model text attribute:

- `highlight`, with default marker values `yellowMarker`, `greenMarker`, `pinkMarker` and pen values `redPen`, `greenPen`.

The slice ships editing conversion, commands, compact toolbar controls, fixtures, browser smoke coverage, and integration into the classic playground.

## Canonical data shape

Foreground/background color canonical output uses inline style spans:

```html
<p><span style="color: #ff0000">x</span></p>
<p><span style="background-color: #ffff00">x</span></p>
```

When both color attributes are present, background wraps foreground:

```html
<p>
  <span style="background-color: #ffff00"><span style="color: #ff0000">x</span></span>
</p>
```

Highlight canonical output uses named semantic classes plus an inline fallback style for immediate visual fidelity:

```html
<p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d">x</mark></p>
<p><span class="ck-highlight-pen-red" style="color: #d50000">x</span></p>
```

## Supported color values

Color commands and upcast accept only sanitized CSS color values:

- hex: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`;
- `rgb()` / `rgba()` with numeric channels;
- `hsl()` / `hsla()` with numeric hue and percentage saturation/lightness;
- a conservative set of CSS named colors used by the default toolbar palettes.

Invalid values are treated as removal/no-op and are never serialized into `style` attributes.

## Command behavior

- Command names: `fontColor`, `fontBackgroundColor`, `highlight`.
- Toolbar component names: `fontColor`, `fontBackgroundColor`, `highlight`.
- Collapsed selection sets the pending attribute for the next insertion.
- Selecting the first no-format/default option removes the attribute; at a collapsed caret inside a matching run it stores explicit pending `false` so typing exits the run.
- Non-collapsed selections apply to non-code text only.
- Inline code remains exclusive: applying color/highlight skips code text; applying code removes color/highlight attributes.
- After applying/removing formatting on a range, selection collapses to the range end and carries the resulting pending attribute state.

## UI

- `fontColor` and `fontBackgroundColor` are compact dropdowns with palette options and a native custom color input.
- `highlight` is a compact dropdown of named marker/pen presets.
- Defaults are configurable via:
  - `color.fontColor.options`;
  - `color.fontBackgroundColor.options`;
  - `highlight.options`.

## Out of scope

- A full CSS parser.
- Gradients, CSS variables, system colors, or computed-style normalization.
- A floating color panel; P1-S07 uses native controls to keep the toolbar compact and dependency-free.
