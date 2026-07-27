# @editor-clone/json-data

Versioned JSON document data facade over the engine snapshot format.

```ts
import { documentFromJson, documentToJson } from '@editor-clone/json-data';

const json = documentToJson(editor.model);
const document = documentFromJson(json);
```
