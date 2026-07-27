# @editor-clone/collaboration-server

Clean-room Phase 13 collaboration server for the Editor Clone operation protocol.

It provides in-memory `DocumentSession` instances, applies incoming operations through the repository OT transform matrix, replays missed operations during reconnect catch-up, and persists periodic snapshots through an integrator-supplied adapter interface. No database driver is bundled; production deployments can back the adapter with Postgres or another store.
