# @editor-clone/engine

## 0.1.0

### Minor Changes

- c184831: Route clipboard HTML through DataController insertHtml with DOMPurify allowlist sanitization for P7-S01.

### Patch Changes

- Add bounded, deterministic `HtmlDataProcessor` content filters and prevent the
  simple-paragraph fast path from bypassing active source transformations.
- 8aff3da: Add Office HTML detection, MSO list reconstruction tracer, and clipboard prepareOfficeHtml hook for P7-S02.
- bd1092a: Add Google Docs HTML detection, wrapper normalization, and prepareGoogleDocsHtml clipboard hook for P7-S03 tracer.
- 9941917: Add P8-S01 General HTML Support tracer with allow-list preservation and RawElement data serialization.
- fed1a3a: Add P8-S03 HTML comment preservation with htmlComment inline model nodes and HtmlDataProcessor placeholder encoding.
- 638c404: Add P8-S04 GFM Markdown I/O with MarkdownDataProcessor and markdownIo editor configuration.
