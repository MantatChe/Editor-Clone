# @editor-clone/engine

The Model / View / Editing tri-layer engine. This package owns Schema, Operations, Differ, Conversion, DataController, EditingController, the View tree, DomConverter, Renderer, and the OT transform pipeline.

**Current status**: implemented through the current roadmap gates. The Phase 0 engine slices shipped the model, operation algebra, differ/history, view/rendering layer, conversion pipeline, data controller, and editing controller. Later phases extend the same engine with marker-aware snapshots, selection bridges, schema regressions, and collaboration/OT coverage.

Key areas:

- Model tree, positions/ranges/selections, schema, markers, writer, differ, history, and versioned snapshots.
- Operation serialization, reversal, factory hydration, and transform coverage used by local editing and collaboration foundations.
- View document, DOM conversion, native selection bridge, renderer, and observers for keyboard/input/composition/focus/mouse flows.
- Upcast/downcast conversion plus data/editing controllers used by ClassicEditor, HeadlessEditor, static rendering, clipboard, and feature packages.
- Ordered `HtmlDataProcessor.filterContent()` source transformations shared by
  every HTML ingest path; active filters automatically disable parsing bypasses.

See `docs/architecture/Editor-Clone-Architecture.md` Chapter 3.

License: MIT.
