# @editor-clone/insert-date-time

Locale-aware date and time insertion for Editor Clone.

```ts
import { ClassicEditor } from '@editor-clone/classic-editor';
import { InsertDateTime } from '@editor-clone/insert-date-time';

const editor = await ClassicEditor.create(element, {
  plugins: [InsertDateTime],
  language: { contentLanguage: 'nl-NL' },
  toolbar: { items: ['insertDateTime'] },
  insertDateTime: {
    formats: [
      { label: 'Long date', format: '%A %d %B %Y' },
      { label: 'Time', format: '%H:%M' },
    ],
    timeZone: 'Europe/Amsterdam',
  },
});
```

The `insertDateTime` command inserts plain text at the current selection and
uses `editor.locale.contentLanguage` unless `insertDateTime.locale` or a command
override is provided:

```ts
editor.execute('insertDateTime', {
  value: new Date(),
  format: '%A %d %B %Y',
});
```

## Format tokens

The formatter supports localized weekday/month names (`%a`, `%A`, `%b`, `%B`),
localized date/time forms (`%c`, `%x`, `%X`), calendar fields (`%C`, `%d`,
`%e`, `%j`, `%m`, `%y`, `%Y`), weekday numbers (`%u`, `%w`), time fields
(`%H`, `%I`, `%k`, `%l`, `%M`, `%p`, `%P`, `%S`), Unix seconds (`%s`),
time-zone offset/name (`%z`, `%Z`), and a literal percent (`%%`). Unknown
tokens are preserved.

`timeZone` accepts an IANA zone such as `Europe/Amsterdam`. Invalid locale,
zone, date, or date-provider values are handled without crashing editor
initialization or mutating content.
