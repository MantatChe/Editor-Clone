// SPDX-License-Identifier: MIT

/**
 * Describes a single predefined content template that can be inserted
 * into the editor.
 */
export interface TemplateDefinition {
	/** User-visible title shown in the dropdown. */
	readonly title: string;
	/** Optional longer description displayed beneath the title. */
	readonly description?: string;
	/** Optional icon identifier (CSS class or SVG reference). */
	readonly icon?: string;
	/**
	 * HTML string representing the template content. Parsed via the editor's
	 * data pipeline (upcast) to produce a model fragment before insertion.
	 */
	readonly data: string;
}

/**
 * Configuration consumed by the Template feature.
 *
 * Passed via `editor.config` under the `template` key:
 *
 * ```ts
 * ClassicEditor.create(element, {
 *   template: {
 *     templates: [
 *       { title: 'FAQ', data: '<h2>Question</h2><p>Answer</p>' },
 *     ]
 *   }
 * });
 * ```
 */
export interface TemplateConfig {
	readonly templates: readonly TemplateDefinition[];
}

/**
 * Read and normalise the template configuration from the editor config.
 */
export function readTemplateConfig(editor: { config: { get(key: string): unknown } }): readonly TemplateDefinition[] {
	const raw = editor.config.get('template.templates');
	if (!Array.isArray(raw)) return [];

	const out: TemplateDefinition[] = [];
	for (const item of raw) {
		const def = normalizeTemplateDefinition(item);
		if (def) out.push(def);
	}
	return out;
}

function normalizeTemplateDefinition(raw: unknown): TemplateDefinition | null {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const record = raw as Record<string, unknown>;

	const title = typeof record['title'] === 'string' ? record['title'].trim() : '';
	if (!title) return null;

	const data = typeof record['data'] === 'string' ? record['data'] : '';
	if (!data) return null;

	const description = typeof record['description'] === 'string' ? record['description'].trim() || undefined : undefined;
	const icon = typeof record['icon'] === 'string' ? record['icon'].trim() || undefined : undefined;

	return { title, data, description, icon };
}
