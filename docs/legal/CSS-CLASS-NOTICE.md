# CSS Class Naming Notice

**Version**: 1.0.0  
**Last updated**: 2026-06-05

## `ck-*` BEM class strings

`@editor-clone/ui` renders DOM elements with BEM class names prefixed `ck-` (for example `ck-button`, `ck-toolbar`, `ck-toolbar__item`). These strings mirror the **public CSS contract** documented in architecture §5.1 and §5.4 so integrators can target chrome widgets with familiar selectors and deferred theme tokens (`--ck-color-*`).

The class names are **not** copied from reference rich-text editor GPL theme source. They are chosen for forward visual parity and compatibility with the independently authored `@editor-clone/theme-lark` package (P0-S12). Theme-lark is the long-term reskin path; until it ships, widgets render unstyled but with stable `ck-*` hooks.

Runtime disambiguators remain namespaced as `data-editor-clone-*` (never bare `data-editor-*`).
