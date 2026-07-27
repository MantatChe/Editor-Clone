<!-- SPDX-License-Identifier: MIT -->

# Phase 19 / Slice 06 — Rich Embed Cards

## Scope

P19-S06 adds integrator-resolved rich embed cards for plain URL workflows:

- stores a target URL plus optional title, description, image URL, and provider text;
- inserts and updates cards through the `insertRichEmbedCard` command;
- converts pasted single URLs into cards only when integrator metadata exists;
- degrades missing metadata to a normal link-shaped paragraph;
- serializes safe fallback HTML without bundling a network metadata resolver.

The package performs no remote fetches and ships no third-party provider parser. Metadata resolution is supplied by the host application through configuration.

## Model and data

- Model element: `richEmbedCard`, inheriting from `$blockObject`.
- Attributes:
  - `richEmbedCardUrl` — safe `http(s)` URL or root-relative URL for command/data input;
  - `richEmbedCardTitle` — normalized optional title text;
  - `richEmbedCardDescription` — normalized optional description text;
  - `richEmbedCardImage` — safe optional `http(s)` or root-relative image URL;
  - `richEmbedCardProvider` — normalized optional provider/source text.
- HTML data shape:
  - `<figure class="rich-embed-card" data-editor-clone-rich-embed-card="true" data-card-url="…" ...>…fallback…</figure>`.
- Upcast reads the project data attributes first, then falls back to visible title/description/provider/image/link content.
- Downcast always emits the target URL and any present metadata as data attributes plus text-only fallback content.

## Commands and UI

- Command: `insertRichEmbedCard`.
- Options: `{ url, title?, description?, image?, provider?, forceCard? }`.
- If a selected rich card exists, the command updates it in place.
- If no metadata exists and `forceCard` is not set, command insertion degrades to a paragraph containing the URL. When the link feature is loaded, that text carries `linkHref`.
- Toolbar component `insertRichEmbedCard` opens a compact card form and pre-fills selected-card values.

## Paste behavior

- `richEmbedCard.convertPastedUrls` defaults to `true`.
- Plain-text paste of a single absolute `http(s)` URL asks `richEmbedCard.metadataResolver({ url })` for metadata.
- Resolver metadata creates a rich card.
- Missing, empty, invalid, or throwing resolver results degrade to a normal URL paragraph/link.
- HTML paste and non-single-URL text remain available to the existing clipboard pipeline.

## Safety

- Accepted card URLs and image URLs are limited to `http(s)` and command/data root-relative paths.
- Pasted URLs must be absolute `http(s)` URLs.
- Protocol-relative URLs, `javascript:`, `data:`, `blob:`, whitespace/control-character URLs, backslash paths, and path traversal are rejected.
- Metadata text is normalized to plain text and bounded in length.
- Data output never serializes editing-only widgets, script tags, or resolver-provided HTML.
- The HTML data processor allow-list includes only the project data attributes needed for round-tripping.

## Acceptance coverage

- Unit coverage validates URL/text normalization, schema and command registration, metadata resolver insertion, fallback link behavior, paste conversion, paste fallback, HTML round-tripping, editing widgets, and toolbar prefill.
- Browser P19 probes validate Classic editor toolbar availability, command-driven card insertion, model snapshots, semantic fallback HTML, editing widget rendering, selected-card updates, and single-URL paste fallback without metadata.
- Clean-room note: no the reference editor vendor source, docs, or generated bundle was inspected for this slice.
