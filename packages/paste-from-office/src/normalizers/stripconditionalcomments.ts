// SPDX-License-Identifier: MIT

/** Removes Office conditional comments such as `<!--[if gte mso 9]>...<![endif]-->`. */
export function stripConditionalComments(html: string): string {
	return html
		.replace(/<!\s*\[if\s+!vml\]>([\s\S]*?)<!\s*\[endif\]>/gi, (_conditional, fallback: string) => fallback)
		.replace(/<!\[if\b[\s\S]*?<!\[endif\]>/gi, conditional => extractVmlImages(conditional))
		.replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, conditional => extractVmlImages(conditional))
		.replace(/<!--\[if[\s\S]*?endif\]-->/gi, conditional => extractVmlImages(conditional));
}

function extractVmlImages(html: string): string {
	const images: string[] = [];
	for (const match of html.matchAll(/<v:imagedata\b([^>]*)\/?>/gi)) {
		const attrs = match[1] ?? '';
		const src = readAttribute(attrs, 'src');
		if (!src) continue;
		const title = readAttribute(attrs, 'o:title') ?? readAttribute(attrs, 'title') ?? '';
		images.push(`<p><img src="${escapeAttribute(src)}" alt="${escapeAttribute(title)}"></p>`);
	}
	return images.join('');
}

function readAttribute(attrs: string, name: string): string | null {
	const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const pattern = new RegExp(`(?:^|\\s)${escapedName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i');
	const match = attrs.match(pattern);
	return match ? (match[1] ?? match[2] ?? match[3] ?? '') : null;
}

function escapeAttribute(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/"/g, '&quot;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}
