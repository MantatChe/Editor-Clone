# @editor-clone/diagram

Clean-room P19-S04 diagram block package.

- Stores a diagram language and plain source text in the model.
- Serializes as safe fallback HTML: `<pre data-diagram-language="...">source</pre>`.
- Editing view renders a non-editable source/preview split.
- Rendering is injectable through `diagram.renderer`; the package ships no network renderer and no bundled diagram engine.
