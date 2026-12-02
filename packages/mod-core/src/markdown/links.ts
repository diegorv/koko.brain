/** `[[target]]` */
export function wikilink(target: string): string {
	return `[[${target}]]`;
}

/**
 * Whether `target` can sit between `[[` and `]]` as one link to itself. The host reads `#` as a heading or block
 * anchor, `|` as the alias, `]` as the end and `[[[` as no link; backslash, `<>`, control characters, line
 * separators and edge whitespace are refused too.
 */
export function isSafeWikilinkTarget(target: string): boolean {
	return !/[\[\]|#\\<>\u0000-\u001f\u2028\u2029]/.test(target) && target.trim() === target;
}

/** A link in any shape frontmatter or the index gives one: `[[x]]`, plain text, `{ path, display }`, nothing */
function linkText(raw: unknown): string {
	if (raw === null || raw === undefined) return '';
	if (typeof raw !== 'object') return String(raw);
	const { path, display } = raw as { path?: unknown; display?: unknown };
	return String(path ?? display ?? '');
}

/**
 * `"[[people/Ana.md|Ana]]"` -> `"people/Ana"`: no brackets, alias or trailing extension; folders and `#heading` stay.
 * The extension before a heading stays too (`people/Ana.md#Notes`): the host resolves an extensionless
 * path-qualified target by basename, so dropping it would point at another note with the same name.
 */
export function linkTarget(raw: unknown): string {
	const inner = linkText(raw).trim().replace(/^\[\[|\]\]$/g, '');
	return (inner.split('|')[0] ?? '').trim().replace(/\.md$/i, '');
}

/** `"[[people/Ana.md#Notes|Ana]]"` -> `"people/Ana.md"`: the target as the host resolves it, extension kept */
export function linkNoteTarget(raw: unknown): string {
	const inner = linkText(raw).trim().replace(/^\[\[|\]\]$/g, '');
	return inner.split('|')[0]!.split('#')[0]!.trim();
}

/** `"[[people/Ana.md#Notes|Ana]]"` -> `"Ana"`: the bare note name */
export function linkName(raw: unknown): string {
	return (linkTarget(raw).split('#')[0]?.split('/').pop() ?? '').trim().replace(/\.md$/i, '');
}
