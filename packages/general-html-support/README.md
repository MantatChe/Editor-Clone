# @editor-clone/general-html-support

General HTML Support preserves explicitly allowed HTML and provides controlled
source-input filtering for the Editor Clone data pipeline.

## Content filtering

Filters run before HTML parsing, sanitization, protected-token encoding, and
upcast conversion. The same rules therefore apply to initial data, `setData`,
`insertHtml`, and HTML clipboard input.

```ts
ClassicEditor.create(element, {
  generalHtmlSupport: {
    contentFilter: {
      remove: [/\r?\n/g],
      replace: [{ pattern: /\{\{secret\}\}/g, replacement: '[redacted]' }],
    },
  },
});
```

For TinyMCE configuration compatibility, a top-level `protect` array is treated
as removal rules:

```ts
ClassicEditor.create(element, {
  protect: [/\r?\n/g],
});
```

This differs intentionally from `generalHtmlSupport.protect`, which preserves
narrowly matched trusted server/template tokens as atomic editor objects:

```ts
ClassicEditor.create(element, {
  generalHtmlSupport: {
    protect: [/<\?server[\s\S]*?\?>/g],
  },
});
```

Regular expressions are integrator-owned executable configuration. Keep them
bounded and avoid expressions with catastrophic backtracking. At most 100
normalized filter rules are installed.

License: MIT.
