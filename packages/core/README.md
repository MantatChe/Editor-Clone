# @editor-clone/core

Editor / Plugin / Command core (the façade and lifecycle layer).

**Current status**: implemented. This package provides the editor lifecycle, plugin loading, command collection, configuration, keystroke wiring, and base `Plugin` / `Command` abstractions used by the Classic, Headless, and Builder-facing packages.

Primary public surfaces:

- `Editor`, `EditorCreateConfig`, and plugin bootstrap helpers.
- `Plugin` / `PluginCollection` for dependency-aware feature loading.
- `Command` / `CommandCollection` for enabled-state, value, refresh, and execution routing.
- Config and observable integration shared by UI and editing features.

See `docs/architecture/Editor-Clone-Architecture.md` Chapter 4 and `docs/prompts/phase-0-walking-skeleton.md#p0-s09` for the original slice boundary.

License: MIT.
