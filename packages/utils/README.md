# @editor-clone/utils

Cross-cutting utilities for the Editor Clone project.

**Current status**: implemented. This package provides the shared event, observable, locale, focus, keystroke, priority, collection, UID, delay, keyboard, and error helpers used throughout the monorepo.

Primary public surfaces:

- `EmitterMixin`, event delegation, priorities, and listener lifecycle helpers.
- `ObservableMixin`, bind/unbind helpers, and observable collections/maps.
- `Locale`, keyboard helpers, `KeystrokeHandler`, `FocusTracker`, and `FocusCycler`.
- General utilities such as `uid`, `toArray`, `toMap`, `delay`, `mix`, and `EditorCloneError`.

See `docs/architecture/Editor-Clone-Architecture.md` Chapter 2 and `docs/prompts/phase-0-walking-skeleton.md#p0-s02` for the original slice boundary.

License: MIT.
