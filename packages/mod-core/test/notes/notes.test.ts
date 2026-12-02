import { describe, expect, it } from 'vitest';

import { inboxNotes, notePages, noteType } from '@kokobrain/mod-core/notes';
import type { KbPage } from '@kokobrain/mod-core/unstable';

describe('notes', () => {
	const page = (name: string, ctime: number, properties: Record<string, unknown> = {}): KbPage => ({
		file: { path: `/v/${name}`, name, basename: name.replace(/\.md$/, ''), ctime, tags: [], tasks: [], outlinks: [] },
		...properties,
	});

	it('notePages lists Markdown notes only', () => {
		const kb = { pages: () => ({ array: () => [page('a.md', 1), page('b.canvas', 2)] }) };
		expect(notePages(kb).map((p) => p.file.name)).toEqual(['a.md']);
	});

	it('inboxNotes keeps only open notes, oldest first', () => {
		const pages = [
			page('new.md', 30, { _organized: false }),
			page('old.md', 10, { _organized: false }),
			page('archived.md', 5, { _organized: false, _archived: true }),
			page('done.md', 1, { _organized: true }),
			page('untouched.md', 2),
			page('string.md', 3, { _organized: 'false' }),
		];
		expect(inboxNotes(pages).map((p) => p.file.name)).toEqual(['old.md', 'new.md']);
		expect(inboxNotes([])).toEqual([]);
	});

	it('noteType reads a non-empty _type only', () => {
		expect(noteType(page('a.md', 1, { _type: 'Task' }))).toBe('Task');
		expect(noteType(page('a.md', 1, { _type: '' }))).toBeNull();
		expect(noteType(page('a.md', 1, { _type: 5 }))).toBeNull();
		expect(noteType(page('a.md', 1))).toBeNull();
	});
});
