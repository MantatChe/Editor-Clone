// SPDX-License-Identifier: MIT

import type { BuilderPreviewSampleDocument } from './types.js';

const PIXEL =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

export const BUILDER_PREVIEW_SAMPLE_DOCUMENTS = [
	{
		id: 'minimal',
		name: 'Minimal',
		description: 'Small paragraph-only smoke document.',
		html: '<p>Start writing in the custom editor preview.</p>',
		requiredFeatureIds: ['paragraph'],
	},
	{
		id: 'article',
		name: 'Article',
		description: 'Headings, inline emphasis, links, quotes, and lists.',
		html: '<h2>Launch notes</h2><p><strong>Clean-room</strong> builder preview with <a href="https://example.com">reference links</a>.</p><blockquote><p>Keep the editor alive while the feature set changes.</p></blockquote><ul><li>Draft</li><li>Review</li><li>Publish</li></ul>',
		requiredFeatureIds: ['paragraph', 'heading', 'basic-styles', 'link', 'block-quote', 'list'],
	},
	{
		id: 'email',
		name: 'Email',
		description: 'Email-oriented content with tables and simple formatting.',
		html: '<h2>Weekly update</h2><p>Hello team, here is the status summary.</p><table><tr><td><p>Area</p></td><td><p>Status</p></td></tr><tr><td><p>Builder</p></td><td><p>Live preview online</p></td></tr></table><p><a href="mailto:team@example.com">Reply to the team</a></p>',
		requiredFeatureIds: ['paragraph', 'heading', 'basic-styles', 'link', 'table'],
	},
	{
		id: 'table-heavy',
		name: 'Table-heavy',
		description: 'Dense tabular content for table schema checks.',
		html: '<h2>Release matrix</h2><table><tr><td><p>Slice</p></td><td><p>Owner</p></td><td><p>Risk</p></td></tr><tr><td><p>P23-S04</p></td><td><p>Builder</p></td><td><p>Low</p></td></tr><tr><td><p>P23-S05</p></td><td><p>Export</p></td><td><p>Medium</p></td></tr></table>',
		requiredFeatureIds: ['paragraph', 'heading', 'table'],
	},
	{
		id: 'image-heavy',
		name: 'Image-heavy',
		description: 'Image document with caption/style controls.',
		html: `<h2>Media brief</h2><p>Hero image and supporting copy.</p><figure class="image"><img src="${PIXEL}" alt="pixel"><figcaption>Generated placeholder asset</figcaption></figure><p>Follow-up notes after the image.</p>`,
		requiredFeatureIds: ['paragraph', 'heading', 'image', 'image-caption'],
	},
	{
		id: 'collaboration-mock',
		name: 'Collaboration mock',
		description: 'Plain-content mock for review and collaboration flows.',
		html: '<h2>Review draft</h2><p>[Comment] Clarify launch timing and assign the owner.</p><p>[Suggestion] Replace passive phrasing before publication.</p><ul><li>Open question</li><li>Waiting for approval</li></ul>',
		requiredFeatureIds: ['paragraph', 'heading', 'list'],
	},
	{
		id: 'technical-writing',
		name: 'Technical Writing',
		description: 'Code-heavy technical documentation sample.',
		html: '<h2>API example</h2><p>Use the resolver before creating a preview.</p><pre class="language-typescript">const config = resolveEditorBuildConfig({ selectedFeatureIds });</pre><table><tr><td><p>Input</p></td><td><p>Output</p></td></tr><tr><td><p>features</p></td><td><p>config</p></td></tr></table>',
		requiredFeatureIds: ['paragraph', 'heading', 'code-block', 'table'],
	},
] as const satisfies readonly BuilderPreviewSampleDocument[];

export function getBuilderPreviewSampleDocument(sampleDocumentId: string): BuilderPreviewSampleDocument | undefined {
	return BUILDER_PREVIEW_SAMPLE_DOCUMENTS.find(sample => sample.id === sampleDocumentId);
}
