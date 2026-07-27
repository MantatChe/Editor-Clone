# @editor-clone/headless-editor

Headless runtime for host-provided UI and editable mounts.

- Creates the core editor/data/conversion/command stack without Classic UI.
- Defaults to editing/data plugins only; no toolbar or component factory is created.
- Hosts can call `attachEditable(element)` when they want live contenteditable rendering and browser input observers.
- `detachEditable()` removes observers/listeners, detaches the renderer, restores editor-managed attributes, and prevents later model changes from mutating the old host.

```ts
import { HeadlessEditor } from '@editor-clone/headless-editor';

const editor = await HeadlessEditor.create('<p>Hello</p>');
editor.execute('bold');

const mount = document.querySelector('[data-editor]') as HTMLElement;
const attachment = editor.attachEditable(mount, { ariaLabel: 'Document body' });

attachment.destroy();
await editor.destroy();
```
