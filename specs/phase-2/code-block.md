# P2-S04 — Code Block

**Status:** retroactive (reverse-engineered from `packages/code-block/`)

## Behavior

Users convert text blocks to fenced-style code blocks with selectable language. Inside a code block, Enter inserts a newline character (not a new block). Tab / Shift+Tab indent or dedent lines with four spaces.

## Schema additions

- Element: **`codeBlock`**, inherits `$block`, allows `$text` children only.
- Attribute: **`language`** (string, normalized identifier).

## Conversion rules

### Upcast

- `<pre>` (optional inner `<code>`) → `codeBlock` with language from `language-*` class or `plaintext`.

### Downcast

- **Data:** `<pre><code class="language-{lang}">…</code></pre>`
- **Editing:** flat `<pre>` with `class=editor-code-block language-{lang}`, `spellcheck=false`, dark-theme inline styles.
- Editing-only syntax highlighting via CSS Custom Highlight API + Prism when supported; skipped for `plaintext`.

## Commands

- `codeBlock`:
  - args: `{ language?: string }`
  - value: current block's `language`, default `plaintext`.
  - effect: renames selected text blocks to `codeBlock` and sets language on all affected blocks.

## UI surfaces

- Toolbar dropdown: **`codeBlock`**, label `"Code block language"`.
- Skips execute while IME composing.

## Config

```ts
codeBlock: {
  languages: Array<{ language; label }>;
}
```

Default languages include `plaintext`, `javascript`, `typescript`, `html`, `css`, `json`, `bash`, `python`. Invalid language → `plaintext`.

## Edge cases

- Enter: `beforeinput insertParagraph` prevented; inserts `\n` in model text.
- Tab indents selection or current line by 4 spaces; Shift+Tab dedents one tab or up to 4 spaces.
- Selection spanning two code blocks: indent returns false.
- Highlight capped at 2000 ranges; sets `data-code-syntax-highlighting=unsupported` when API missing.

## Out of scope

- Code block line numbers in data output.
- Run/evaluate code.

## References (Class A only)

- Architecture: Ch. 3.2, Ch. 3.7
