# @editor-clone/static-renderer

Deterministic static renderer facade. It renders editor data through the headless runtime and never mounts a live contenteditable view unless the caller does so separately.

```ts
import { renderHtml } from '@editor-clone/static-renderer';

const html = await renderHtml('<p><strong>Hello</strong></p>');
```
