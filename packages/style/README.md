# @editor-clone/style

Clean-room named and CSS-imported style dropdown feature.

## Importing CSS formats

Simple block class selectors can be imported from inline CSS, existing CSSOM
stylesheets, or `content_css` URLs before the toolbar initializes:

```ts
{
	style: {
		definitions: [
			{ name: 'lead', element: 'p', classes: 'lead', label: 'Lead' }
		],
		importCss: {
			cssText: '.warning { color: #a00 }'
		}
	}
}
```

Imported definitions append by default. Set `style.importCss.append: false` or
the TinyMCE-compatible `importcss_append: false` alias to replace configured
definitions. The aliases `content_css`, `importcss`, and
`importcss_selector_filter` are supported for migrations.

Only simple class selectors for supported block elements are imported. ID,
attribute, combinator, pseudo, and malformed selectors are ignored. Remote
stylesheets must use HTTP(S), pass browser CORS, and load within five seconds;
failure leaves the dropdown usable and is available through
`getStyleImportCssDiagnostics(editor)`.
