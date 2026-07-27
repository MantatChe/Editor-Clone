# @editor-clone/vue

Vue adapter for `@editor-clone/headless-editor`.

- `EditorCloneVueEditor` mounts a headless editor into a Vue-owned host element.
- `useEditorCloneEditor()` exposes the editor instance, editable ref, ready flag, and error state.
- `useEditorCloneCommand()` mirrors command existence, enabled state, value, and execution.
- Unmount destroys the editor and detaches the host editable.

```ts
import { EditorCloneVueEditor } from '@editor-clone/vue';
```

```vue
<EditorCloneVueEditor
  initial-data="<p>Hello</p>"
  aria-label="Document body"
  @ready="editor => console.log(editor.getData())"
  @change="data => console.log(data)"
/>
```
