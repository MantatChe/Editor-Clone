# @editor-clone/cloud-services-client

Clean-room Phase 13 cloud-services client for authenticated collaboration.

The package accepts an integrator-supplied token provider, attaches the token to the WebSocket handshake, refreshes/reconnects before expiry, and multiplexes collaboration plus transient awareness over one physical WebSocket connection.
