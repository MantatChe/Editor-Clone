# P11-S03 — Media Embed Styles

**Status:** implemented

**Architecture:** Ch. 5.3 (block widgets), Ch. 7.5 (embeds)

## Behavior

Media embeds can carry a named display preset. The preset is stored as a model attribute and rendered as a managed class on the media embed wrapper.

Default presets:

- `block` → `media-embed-style-block`
- `side` → `media-embed-style-side`
- `alignLeft` → `media-embed-style-align-left`
- `alignCenter` → `media-embed-style-align-center`
- `alignRight` → `media-embed-style-align-right`

The command toggles the current preset off when the same preset is applied twice. Managed preset classes are replaced without removing the media embed base/widget classes owned by the editor.

## Schema

- Extends block object `mediaEmbed` with `mediaEmbedStyle`.

## Commands

- `mediaEmbedStyle` — applies or clears a configured media embed style on the selected media embed.

## Configuration

```ts
mediaEmbed: {
  styles: [
    { name: 'side', title: 'Side media', className: 'media-embed-style-side' },
  ],
}
```

When `styles` is omitted, the default presets above are used. Invalid entries and duplicate names are skipped.

## Interactions

- Coexists with P11-S02 resize: width is stored in the inline `style` attribute; display presets are stored as managed classes.
- The P11 browser feature matrix validates a persisted `side` preset.

## References (Class A only)

- Architecture Ch. 5.3, Ch. 7.5
