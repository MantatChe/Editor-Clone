<!-- SPDX-License-Identifier: MIT -->

# I-068 · `@editor-clone/html-comment`: comment serializer allows `-->` breakout into live markup

|               |                                                         |
| ------------- | ------------------------------------------------------- |
| Severity      | 🚨 critical (HTML injection via comment close sequence) |
| Status        | open                                                    |
| Discovered by | `docs/audit/per-package/html-md-io.md`                  |
| Affects       | `@editor-clone/html-comment`, `@editor-clone/engine` (writer) |
| Linked spec   | _none yet_                                              |

## Observation

HTML comments round-trip through:

1. `encodeHtmlComments()` — replaces `<!-- body -->` with `<span data-editor-clone-html-comment="${encodeURIComponent(body)}">`.
2. Model `htmlComment` inline object stores decoded body in `htmlComment` attribute.
3. Data downcast → `formatHtmlComment(comment)` in `htmlcommentutils.ts:35-37`:

```ts
export function formatHtmlComment(comment: string): string {
  return `<!--${comment}-->`;
}
```

**No escaping** of `-->` or `--!` sequences inside `comment`. A body of `--><img src=x onerror=alert(1)><!--` serializes to:

```html
<!-- --><img src="x" onerror="alert(1)" /><!-- -->
```

The first `-->` closes the comment; the `<img …>` becomes live HTML.

`decodeHtmlCommentAttribute()` uses bare `decodeURIComponent` with no validation of forbidden substrings.

## Why it matters

Comment nodes are often assumed "inert." Hostile comment bodies — from model API, imported HTML that survived placeholder encoding edge cases, or future editing UI — can inject active markup into `getData()` output. Browsers parse the premature comment close before any sanitizer re-run on egress.

## Audit-side suggestions

1. **Reject or escape** `-->` in comment bodies on encode and before `formatHtmlComment` (e.g. replace with `- - >` or Unicode escapes per HTML spec guidance).
2. **Validate on decode** — return empty or strip forbidden sequences.
3. **Tests:** round-trip `<!-- note -->` (happy), body `--><script>…` (must not emit live script), nested `--` edge cases.
4. **Align with** `encodeHtmlComments` regex — ensure encoder and serializer share one validation module.

## Out of scope

- IE conditional comment preservation policy — already stripped by design.
- Editing UI for comment text — not implemented in this package.

## Promotion path

Small serializer fix + tests; should ship before any user-facing comment editor lands.
