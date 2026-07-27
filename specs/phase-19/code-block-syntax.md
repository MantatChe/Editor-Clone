# P19-S01 — Code Block Syntax Highlighting

Status: implemented inside `@editor-clone/code-block`.

## Goal

Add syntax-aware editing decoration for code blocks while keeping code text as
plain model text and preserving semantic data output.

## Scope

- Language is stored on the `codeBlock` model element as `language`.
- Data output remains semantic:
  `<pre><code class="language-js-or-alias">...</code></pre>`.
- Editing output keeps the code as direct text children of the editable
  `<pre>` and uses the browser CSS Highlight API for decoration.
- Prism is used through a small `src/syntax` adapter. No new syntax dependency
  is introduced in this slice.

## Supported highlighting grammars

- `javascript` / `js`
- `typescript` / `ts`
- `html` / `markup`
- `css`
- `json`
- `bash` / `shell` / `sh`
- `python` / `py`

Unknown languages and plaintext are valid code-block languages but are not
highlighted.

## Acceptance criteria

- The language dropdown applies the model `language` attribute.
- Editing view highlights supported languages without injecting token spans or
  mutating editable code text nodes.
- Data output remains semantic
  `<pre><code class="language-javascript">...</code></pre>`.
- Unsupported languages, such as `language-rust`, round-trip the semantic class
  and fall back to undecorated plain text.
- Browser smoke covers typing after highlighted tokens so text offsets remain
  stable after CSS Highlight ranges are present.
- Clean-room note: no the reference editor vendor source, docs, or generated bundle was
  inspected for this slice.
