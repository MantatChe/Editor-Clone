# P11-S01 — Media Embed

**Status:** implemented

**Architecture:** Ch. 5.3 (block widgets), Ch. 7.5 (embeds)

## Behavior

Insertable block widget (`mediaEmbed`) with a toolbar URL dialog. Supported providers map URLs to provider-specific iframe `src` templates without server-side oEmbed lookup.

Built-in providers: YouTube, Vimeo, Instagram, Twitter/X, Google Maps.

## Schema

- Block object `mediaEmbed` with `url` and `provider` attributes.

## Commands

- `insertMediaEmbed` — inserts or updates a media embed from a supported URL.

## Configuration

```ts
mediaEmbed: {
  providers: DEFAULT_MEDIA_EMBED_PROVIDERS, // optional full override
  extraProviders: [], // appended when providers is omitted
}
```

## Out of scope

- Drag resize handles (P11-S02).
- Display style variants (P11-S03).
- Server-side oEmbed discovery.

## References (Class A only)

- Architecture Ch. 5.3, Ch. 7.5
