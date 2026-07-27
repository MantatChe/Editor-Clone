# @editor-clone/media-embed

Block media embed widget with configurable URL providers (YouTube, Vimeo, Instagram, Twitter/X, Google Maps). Insert via the `insertMediaEmbed` command and toolbar dialog.

P11-S03 display presets are available via the `mediaEmbedStyle` command/dropdown. Defaults include `block`, `side`, `alignLeft`, `alignCenter`, and `alignRight`; override them with `mediaEmbed.styles`.

## Iframe sandbox policy

Provider iframes receive a restrictive sandbox by default. The official YouTube enhanced-privacy hosts
`youtube-nocookie.com` and `www.youtube-nocookie.com` are built-in exclusions so privacy-mode embeds work
without application-specific configuration.

```ts
mediaEmbed: {
  sandboxIframes: true,
  sandboxIframeExclusions: [
    'www.youtube-nocookie.com',
    '*.trusted-video.example'
  ]
}
```

Exclusions accept exact host names, full URLs, or explicit `*.` subdomain patterns. Matching is anchored to
the parsed iframe hostname, so lookalikes such as `youtube-nocookie.com.evil.example` remain sandboxed. Set
an empty exclusion list to sandbox every provider, or set `sandboxIframes: false` only when the host
application deliberately owns the full iframe trust boundary.

## Audio embeds

`MediaEmbed` now also loads `AudioEmbed` for P19-S05. Use the `insertAudioEmbed` command or toolbar component to insert either a playable audio URL or an uploaded asset reference:

```ts
editor.execute('insertAudioEmbed', {
  src: 'https://cdn.example.test/audio/intro.mp3',
  assetId: 'asset-123',
  mimeType: 'audio/mpeg',
  title: 'Intro track',
});
```

The default data output is semantic `<audio controls>` markup with project data attributes. Set `mediaEmbed.audio.dataOutput` to `'provider'` to wrap the audio fallback in the media provider shape. Asset-only references are preserved even when no playable URL is available; integrations can provide `mediaEmbed.audio.assetUrlResolver(assetId)` to materialize a controlled editing `<audio>` source.
