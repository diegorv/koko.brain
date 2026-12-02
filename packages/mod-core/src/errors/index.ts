/** The text of anything thrown. A Tauri rejection is not always an Error. */
export function errorMessage(err: unknown): string {
	const message = (err as { message?: unknown } | null | undefined)?.message;
	return typeof message === 'string' ? message : String(err);
}

/** The app's words for `FrontmatterWriteError.reason`; its own table is not on `ctx.app`. */
const WRITE_FAILURES: Record<string, string> = {
	unparseable: "The note's frontmatter could not be parsed; fix it in the note",
	nested: "The note's frontmatter has nested values; it cannot be rewritten without losing them",
	comments: "The note's frontmatter has comments; it cannot be rewritten without losing them",
	'duplicate-keys': "The note's frontmatter repeats a key; it cannot be rewritten without losing one",
	'alias-collision': "The note's frontmatter has two keys for one property; it cannot be rewritten without losing one",
	anchors: "The note's frontmatter uses YAML anchors; it cannot be rewritten without expanding them",
	'vault-changed': 'The vault changed before the note was saved',
	missing: 'The note was moved or deleted',
};

/**
 * What to tell the user about a failed `ctx.vault.updateFrontmatter` or `ctx.app.updateNoteFrontmatter`.
 * Null for `save-failed`: the editor already showed a toast, and the writer's contract says the caller must
 * not show another.
 */
export function writeFailureText(err: unknown): string | null {
	const reason = (err as { reason?: unknown } | null | undefined)?.reason;
	if (reason === 'save-failed') return null;
	return (typeof reason === 'string' && WRITE_FAILURES[reason]) || errorMessage(err);
}
