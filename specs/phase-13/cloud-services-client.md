# P13-S08 — Cloud services client

## Clean-room boundary

This slice was implemented from the local Phase 13 plan plus the repository's own collaboration and awareness protocols. No the reference editor vendor source, package code, generated bundles, or docs were inspected.

## Behaviour shipped

- Added `@editor-clone/cloud-services-client` under `packages/cloud-services-client`.
- Added `JwtTokenManager` for integrator-issued JWT/bearer tokens:
  - accepts an integrator-owned async `tokenProvider` instead of bundling a backend auth flow;
  - caches usable tokens;
  - rejects malformed or already-expired tokens;
  - refreshes before expiry using a configurable refresh margin;
  - deduplicates concurrent refreshes.
- Added browser-compatible WebSocket auth helpers:
  - default query-string placement because browser WebSockets cannot set arbitrary headers;
  - optional subprotocol placement for integrators that terminate auth in the WebSocket protocol list;
  - `none` placement when the integrator endpoint encodes auth out-of-band.
- Added `CloudServicesMultiplexSocket`:
  - obtains a token before opening the socket;
  - opens one physical WebSocket for a document;
  - relays `open`, `message`, `close`, and `error` events to multiple protocol consumers;
  - reconnects with a refreshed token on manual refresh or scheduled token refresh;
  - supports injected socket factories and timer hooks for browser, server-side, and deterministic test environments;
  - leaves collaboration and transient awareness envelopes on the same shared transport.
- Added `CloudServicesClient` facade:
  - composes the token manager, multiplex socket, `CollaborationClient`, `AwarenessProtocol`, and awareness bridge;
  - starts both collaboration and awareness on the same authenticated socket;
  - refreshes JWT auth by reconnecting the shared socket and re-announcing both protocols;
  - sends awareness removal before disconnecting the underlying collaboration socket.
- Added package publishing/build metadata, API Extractor config/report, and README.
- Added an explicit dependency-rule allow entry for `@editor-clone/cloud-services-client` importing `@editor-clone/collaboration-core`.

## Regression coverage

- `packages/cloud-services-client/tests/auth.test.ts`
  - caches usable tokens;
  - refreshes inside the configured expiry margin;
  - passes previous-token context back to the provider;
  - rejects malformed and expired provider results;
  - serializes query-parameter and subprotocol auth placements.
- `packages/cloud-services-client/tests/socket.test.ts`
  - opens a token-authenticated WebSocket URL;
  - relays shared-transport messages;
  - sends through the native socket;
  - refreshes and reconnects with a new token while emitting close to protocol consumers.
- `packages/cloud-services-client/tests/client.test.ts`
  - proves collaboration and awareness use one authenticated socket;
  - verifies outbound awareness sync plus collaboration hello/catchup on open;
  - verifies inbound awareness and collaboration envelopes are demultiplexed by their own protocol handlers;
  - sends an awareness remove before disconnect close;
  - refreshes JWT auth by reconnecting and re-announcing both multiplexed protocols on the replacement socket.
