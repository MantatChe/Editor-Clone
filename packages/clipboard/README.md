# `@editor-clone/clipboard`

Clipboard, paste sanitization, drag-and-drop, and explicit browser Clipboard API access for Editor Clone.

## Paste toolbar button

Load `Clipboard` and add `paste` to the editor toolbar:

```ts
import { Clipboard } from '@editor-clone/clipboard';

const editor = await ClassicEditor.create(element, {
  plugins: [Clipboard],
  toolbar: ['paste'],
});
```

The button executes the public `paste` command. It calls the modern browser Clipboard API directly from
the user's click, so browsers that support permission prompts can request clipboard-read permission. Rich
`text/html` is preferred and goes through the same sanitization and insertion pipeline as a native paste;
`text/plain` is used when HTML is unavailable.

```ts
const result = await editor.execute('paste');
// { status: 'success', method: 'html' | 'text' }
// { status: 'empty' }
// { status: 'failed', reason: 'permission-denied' | ... }
```

Clipboard permission cannot be bypassed by application code. If access is denied or unsupported, the
toolbar action shows an accessible recovery dialog with site-permission and `Ctrl+V` / `⌘V` instructions
instead of throwing. Integrations can also observe `clipboardAccess:failed`:

```ts
editor.on('clipboardAccess:failed', (_event, data) => {
  console.warn(data.operation, data.reason);
});
```

The command is disabled in read-only mode. Native paste events continue to use `ClipboardPipeline`
without requesting browser permission.

## Clipboard configuration

The `clipboard` configuration supports paste size limits, paste-as-text behavior, and character filtering.
See the exported `ClipboardCharacterFilterOptions` type for the character-filter contract.
