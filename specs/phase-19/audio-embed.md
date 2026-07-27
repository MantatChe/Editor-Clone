# P19-S05 Audio Embed

## Scope

Audio Embed extends the existing clean-room `@editor-clone/media-embed` package with a dedicated block object for audio URLs and uploaded audio asset references. The implementation is intentionally self-contained: no remote metadata lookup, no provider SDK, and no network renderer is bundled.

## Model

- Element: `audioEmbed`, inheriting from `$blockObject`.
- Attributes:
  - `audioSrc`: safe `http(s)` or root-relative playable audio URL.
  - `audioAssetId`: uploaded asset reference token for integrations that manage assets outside editor data.
  - `audioMimeType`: optional safe `audio/*` MIME token.
  - `audioTitle`: optional human-readable title.

At least one of `audioSrc` or `audioAssetId` must be present. The command updates a selected audio embed in place or inserts a block object at the current block boundary.

## Commands and UI

- Command: `insertAudioEmbed`.
- Options: `{ src?, assetId?, mimeType?, title? }`.
- Toolbar item: `insertAudioEmbed` in the P0-S12 playground toolbar next to media embed.
- Dialog accepts an audio URL and/or uploaded asset ID plus optional MIME type and title.

## Editing View

The editing view renders a controlled, non-editable widget wrapper:

- Wrapper carries `data-editor-clone-audio-embed="true"` and `data-provider="audio"`.
- If a playable URL exists (direct `audioSrc`, or an integration `assetUrlResolver(assetId)` result), the widget contains a controlled `<audio controls>` UI element.
- Asset-only references without a playable URL render a visible placeholder instead of silently disappearing.

## Data Output

The data output is configurable through `mediaEmbed.audio.dataOutput`:

- `semantic` (default): emits `<audio controls>` with project data attributes.
- `provider`: emits a media provider wrapper with `data-provider="audio"` and a child semantic `<audio>` fallback.

Both output modes preserve uploaded asset references. `mediaEmbed.audio.preload` defaults to `metadata` and can be set to `none`, `metadata`, `auto`, `false`, or `null`.

## Upcast

The feature upcasts:

- Semantic `<audio>` elements with `src`, `data-audio-src`, `data-audio-asset-id`, optional `data-audio-mime-type`, and optional `title`.
- `<source src type>` children when the parent audio element does not carry direct source metadata.
- Provider wrappers using `data-provider="audio"` or `data-editor-clone-audio-embed="true"`.

## Safety

- Accepted playable URLs are limited to fully qualified `http(s)` URLs or root-relative paths.
- Protocol-relative URLs, `javascript:`, `data:`, `blob:`, control-character/whitespace-containing sources, and path-traversal-like asset IDs are rejected.
- No network fetch or remote provider JavaScript runs in the editor package.
- The HTML data processor allow-list explicitly includes the audio embed data attributes needed for round-tripping while keeping scriptable content sanitized.

## Acceptance Evidence

- Unit coverage validates URL normalization, schema/command registration, semantic output, provider output, asset-only preservation, asset URL resolver playback, upcast round-trips, command updates, and toolbar registration.
- Browser P19 probes validate toolbar availability, `insertAudioEmbed`, model snapshots, semantic `getData()`, controlled editing audio, uploaded asset placeholders, and selected-embed updates.
