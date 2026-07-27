# @editor-clone/ui

UI primitives: `View`, `Template`, `ButtonView`, `ToggleButtonView`, `ToolbarView`, `BalloonPanelView`, `IconView`, `ComponentFactory`, `TooltipManager`, `AriaLiveAnnouncer`.

**Current status**: implemented. The package contains the reusable view/template/component primitives used by the Classic toolbar, dialogs, buttons, dropdowns, contextual UI, and accessibility helpers.

Primary public surfaces:

- View rendering and template binding utilities.
- Button, toggle button, toolbar, balloon panel, icon, dropdown, and form-row primitives.
- Component factory registration and lookup for editor UI plugins.
- Tooltip and ARIA live-announcement helpers for keyboard/pointer-accessible surfaces.

See `docs/architecture/Editor-Clone-Architecture.md` Chapter 5 and the P0-S10 UI slice notes.

License: MIT.
