# P11-S01 Self Review — media embed (URL providers)

## Scope checked

- Implementation surface: `packages/media-embed/**`, developer toolbar wiring, unit tests (`mediaproviders.test.ts`, `mediaembed.test.ts`), spec `specs/phase-11/media-embed.md`.
- Clean-room check: provider URL parsing and iframe templates derived from public embed URL patterns only; no oEmbed server or Reference Editor reference consulted.

## Findings

- PASS — block object schema with `url` + `provider`; data downcast emits provider iframe `src`.
- PASS — five built-in providers (YouTube, Vimeo, Instagram, Twitter/X, Google Maps) with unit matrix coverage.
- PASS — toolbar URL dialog validates http(s) URLs; unsupported hosts rejected before command execute.
- PASS — optional `mediaEmbed.extraProviders` / full `providers` override via editor config (functions not stored in `config.define` defaults).
- PASS — developer playground includes `insertMediaEmbed`; dedicated `p11-features` browser gate added (2026-06-14).

## Risks / follow-up

- P11-S02 resize and P11-S03 display styles intentionally deferred (spec out of scope).
- §4B adversarial `-r2.md` still pending — see `PROCESS-DEBT-P6-P11.md`.
- Editing-view iframe may trigger network fetches in happy-dom (benign test noise).
