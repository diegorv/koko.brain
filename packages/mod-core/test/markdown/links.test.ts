import { describe, expect, it } from 'vitest';

import { isSafeWikilinkTarget, linkName, linkTarget, wikilink } from '@kokobrain/mod-core/markdown';

describe('links', () => {
	it('builds a wikilink', () => {
		expect(wikilink('Ana')).toBe('[[Ana]]');
	});

	it('linkTarget keeps folders and drops brackets, alias and extension', () => {
		expect(linkTarget('Hub')).toBe('Hub');
		expect(linkTarget('  [[people/Ana.md|Ana]] ')).toBe('people/Ana');
		expect(linkTarget('Hub.md')).toBe('Hub');
		expect(linkTarget('[[Hub#Section]]')).toBe('Hub#Section');
	});

	it('linkTarget keeps the extension before a heading, so a path-qualified link still names that file', () => {
		expect(linkTarget('[[people/Ana.md#Notes|Ana]]')).toBe('people/Ana.md#Notes');
	});

	it('linkTarget accepts anything frontmatter or the index gives', () => {
		expect(linkTarget(null)).toBe('');
		expect(linkTarget(undefined)).toBe('');
		expect(linkTarget('')).toBe('');
		expect(linkTarget({ path: 'a/Ana.md' })).toBe('a/Ana');
		expect(linkTarget({ display: 'Ana' })).toBe('Ana');
		expect(linkTarget(5)).toBe('5');
	});

	it('linkName is the bare note name', () => {
		expect(linkName('[[Ana Silva]]')).toBe('Ana Silva');
		expect(linkName('[[people/Ana Silva|Ana]]')).toBe('Ana Silva');
		expect(linkName('[[Ana.md]]')).toBe('Ana');
		expect(linkName('[[Ana#Notes]]')).toBe('Ana');
		expect(linkName('[[people/Ana.md#Notes|Ana]]')).toBe('Ana');
		expect(linkName({ path: 'a/Ana.md' })).toBe('Ana');
		expect(linkName(null)).toBe('');
	});
});

describe('isSafeWikilinkTarget', () => {
	it.each(['notes/a b.md', 'C tips', 'a^b.md', 'Book:Title'])('accepts %j', (target) => {
		expect(isSafeWikilinkTarget(target)).toBe(true);
	});

	it.each(['C# tips', '[Draft] plan', 'a|b', 'a\\b', 'a<b>', 'a\u0000b', 'a\tb', 'a\nb', 'a\u2028b', 'a\u2029b', ' a', 'a '])(
		'refuses %j, which the host would split, end early or not parse as a link',
		(target) => {
			expect(isSafeWikilinkTarget(target)).toBe(false);
		},
	);
});
