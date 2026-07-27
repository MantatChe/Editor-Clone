# @editor-clone/ai-review

Provider-neutral AI document review for the clean-room Editor clone.

`AiReview` asks an `AiProvider` for grammar, style, and clarity issues, then anchors the returned issues in the document through the existing Track Changes and Comments infrastructure. It does **not** ship provider SDKs, API keys, or vendor-specific integrations.

## Features

- `aiReviewRun` command for document review scans.
- AI issues are anchored by exact original-text quotes from the model document.
- Replacement proposals are inserted as Track Changes suggestions.
- Rationale is added as a Comments thread on the affected text.
- `aiReviewAccept` and `aiReviewReject` commands apply or discard each AI review issue.
- JSON response parser accepts raw JSON or fenced JSON and normalizes issue fields.

## Example

```ts
ClassicEditor.create(element, {
  plugins: [Paragraph, TrackChanges, Comments, AiReview],
  aiReview: { provider },
});
```

```ts
const session = await editor.execute('aiReviewRun');
await editor.execute('aiReviewAccept', { issueId: session.issues[0].id });
```

## Clean-room note

No the reference editor vendor implementation, documentation, or generated bundle was used to build this package.
