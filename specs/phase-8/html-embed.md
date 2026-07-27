# P8-S02 — HTML Embed

**Status:** forward

**Architecture:** Ch. 7.5, Ch. 3.6.1 (RawElement / widget)

## Behavior

Insertable widget for arbitrary HTML snippet: edit mode shows code editor; preview renders in sandboxed iframe (`srcdoc`). Data output emits stored HTML.

## Schema additions

- Block widget element with **`htmlContent`** attribute.

## Sanitization

Preview sandbox prevents script escape; data output still subject to integrator GHS + export sanitization policy.

## Round-trip contract

`setData(embedHtml) → getData()` preserves embed outerHTML verbatim in fixtures `tests/fixtures/html-embed/`.

## Out of scope

- oEmbed auto-discovery (Phase 11).

## References (Class A only)

- Architecture Ch. 7.5
