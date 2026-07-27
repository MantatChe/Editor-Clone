# @editor-clone/react

React adapter for `@editor-clone/headless-editor`.

- `EditorCloneReactEditor` mounts a headless editor into a React-owned host element.
- `useEditorCloneEditor()` exposes the editor instance, editable ref, ready flag, and error state.
- `useEditorCloneCommand()` mirrors command existence, enabled state, value, and execution.
- Unmount destroys the editor and detaches the host editable.

```ts
import { EditorCloneReactEditor } from '@editor-clone/react';

<EditorCloneReactEditor
	initialData="<p>Hello</p>"
	ariaLabel="Document body"
	onReady={editor => console.log(editor.getData())}
	onChange={data => console.log(data)}
/>;
```
