import { describe, expect, it } from 'vitest';

import { noteResolver } from '../../src/notes';
import { fakePage, VAULT } from '../../src/testing';

const pathOf = (page: { file: { path: string } } | undefined) => page?.file.path;

describe('noteResolver', () => {
	const pages = [fakePage('Archive/Alpha.md'), fakePage('Projects/Alpha.md'), fakePage('home/Hub.md'), fakePage('work/Hub.md')];

	it('resolves a target with an extension to the exact file, ignoring alias, heading and case', () => {
		const { resolve } = noteResolver(pages, VAULT);
		expect(pathOf(resolve('[[work/Hub.md#Notes|Work]]'))).toBe(`${VAULT}/work/Hub.md`);
		expect(pathOf(resolve('projects/alpha.MD'))).toBe(`${VAULT}/Projects/Alpha.md`);
	});

	it('resolves an extensionless target by note name, then basename, first page winning', () => {
		const { resolve } = noteResolver(pages, VAULT);
		expect(pathOf(resolve('[[hub]]'))).toBe(`${VAULT}/home/Hub.md`);
		expect(pathOf(resolve('Projects/Alpha'))).toBe(`${VAULT}/Archive/Alpha.md`);
	});

	it('resolves an index link object by its absolute path', () => {
		const { resolve } = noteResolver(pages, VAULT);
		expect(pathOf(resolve({ path: `${VAULT}/work/Hub.md`, display: 'Hub' }))).toBe(`${VAULT}/work/Hub.md`);
	});

	it.each([null, undefined, '', '[[]]', 'Missing', 'missing/Note.md'])('resolves nothing for %j', (raw) => {
		expect(noteResolver(pages, VAULT).resolve(raw)).toBeUndefined();
	});

	it('resolves nothing for an external URL, even one whose basename names a note', () => {
		const { candidates } = noteResolver([fakePage('Projects/page.md')], VAULT);
		for (const raw of ['https://example.com/docs/page.html', '[[https://example.com/page]]', 'mailto:page', 'file:///vault/Projects/page.md']) {
			expect(candidates(raw), raw).toEqual([]);
		}
	});

	it('resolves a note name with a colon, which is not a URL', () => {
		const { resolve } = noteResolver([fakePage('Books/Book:Title.md')], VAULT);
		expect(pathOf(resolve('[[Book:Title]]'))).toBe(`${VAULT}/Books/Book:Title.md`);
	});

	it('builds its lookups once, from the snapshot it was given', () => {
		const snapshot = [fakePage('work/Hub.md')];
		const { resolve } = noteResolver(snapshot, VAULT);
		snapshot.length = 0;
		expect(pathOf(resolve('work/Hub.md'))).toBe(`${VAULT}/work/Hub.md`);
	});

	it('lists every page the host could pick, in index order, the first being what it resolves to', () => {
		const { candidates, resolve } = noteResolver(pages, VAULT);
		const paths = (raw: unknown) => candidates(raw).map(pathOf);
		expect(paths('[[Hub]]')).toEqual([`${VAULT}/home/Hub.md`, `${VAULT}/work/Hub.md`]);
		expect(paths('Projects/Alpha')).toEqual([`${VAULT}/Archive/Alpha.md`, `${VAULT}/Projects/Alpha.md`]);
		expect(paths('hub.md')).toEqual([`${VAULT}/home/Hub.md`, `${VAULT}/work/Hub.md`]);
		expect(paths('[[work/Hub.md#Notes]]')).toEqual([`${VAULT}/work/Hub.md`]);
		expect(paths('Missing')).toEqual([]);
		for (const raw of ['[[Hub]]', 'Projects/Alpha', 'work/Hub.md', 'Missing']) expect(candidates(raw)[0]).toBe(resolve(raw));
	});

	it('calls a root filename ambiguous when another note has that filename, indexed or not', () => {
		const { isAmbiguousRoot } = noteResolver([fakePage('Hub.md'), fakePage('work/hub.md'), fakePage('Solo.md')], VAULT);
		expect(isAmbiguousRoot('Hub.md')).toBe(true);
		expect(isAmbiguousRoot('Solo.md')).toBe(false);
		expect(isAmbiguousRoot('work/hub.md')).toBe(false);
		expect(noteResolver([fakePage('work/Hub.md')], VAULT).isAmbiguousRoot('Hub.md')).toBe(true);
	});
});
