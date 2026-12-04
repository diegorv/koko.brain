import type { KbPage, RawKb } from '../unstable/index';

/** Every Markdown note of the index */
export function notePages(kb: RawKb): KbPage[] {
	return kb
		.pages()
		.array()
		.filter((p) => p.file.name.endsWith('.md'));
}

/**
 * The open inbox, oldest first. Only a literal `_organized: false` is unorganized, a missing key is not.
 * An archived note never counts: Archive sets `_archived` and leaves `_organized` as it was.
 */
export function inboxNotes(pages: KbPage[]): KbPage[] {
	return pages.filter((p) => p._organized === false && !p._archived).sort((a, b) => a.file.ctime - b.file.ctime);
}

/** The note's type as written, or null. The parsers rewrite the `type` alias, so only `_type` needs reading. */
export function noteType(page: KbPage): string | null {
	return typeof page._type === 'string' && page._type !== '' ? page._type : null;
}
