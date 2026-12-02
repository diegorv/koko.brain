import { describe, expect, it } from 'vitest';

import { escapeInline, ownedMarkers, replaceOwnedBlock, reportLink } from '@kokobrain/mod-core/markdown';

describe('escapeInline', () => {
	it('keeps source text on one line, including Unicode line and paragraph separators', () => {
		expect(escapeInline('a\r\nb\nc\u2028d\u2029e\n\n\u2028f')).toBe('a b c d e f');
	});

	it('escapes markdown, HTML and wikilink syntax with backslashes, including embeds and comments', () => {
		expect(escapeInline('[]`*_\\ #<')).toBe('\\[\\]\\`\\*\\_\\\\ \\#\\<');
		expect(escapeInline('#tag _x_ __y__ my_')).toBe('\\#tag \\_x\\_ \\_\\_y\\_\\_ my\\_');
		expect(escapeInline('![[x]] %%c%% ~~s~~ %%% ~~~')).toBe('!\\[\\[x\\]\\] \\%\\%c\\%\\% \\~\\~s\\~\\~ \\%\\%\\% \\~\\~\\~');
		expect(escapeInline('<!-- m -->')).toBe('\\<\\!-- m -->');
	});

	it('escapes highlight runs, every math dollar and a caret after whitespace', () => {
		expect(escapeInline('==x== a === b')).toBe('\\=\\=x\\=\\= a \\=\\=\\= b');
		expect(escapeInline('$x$ costs $5')).toBe('\\$x\\$ costs \\$5');
		expect(escapeInline('^id x ^block-1')).toBe('\\^id x \\^block-1');
	});

	it('leaves plain text and characters that cannot form markup alone', () => {
		expect(escapeInline('Plain text, 1-2 (ok).')).toBe('Plain text, 1-2 (ok).');
		expect(escapeInline('Done! 50% in ~5 min -> Q&A')).toBe('Done! 50% in ~5 min -> Q&A');
		expect(escapeInline('C# and F#: fix my_var_name in a | b')).toBe('C# and F#: fix my_var_name in a | b');
		expect(escapeInline('a = b, 2^10, x^y')).toBe('a = b, 2^10, x^y');
	});
});

describe('reportLink', () => {
	const never = () => false;

	it('links a safe vault path', () => {
		expect(reportLink('notes/a b.md', never)).toBe('[[notes/a b.md]]');
	});

	it('shows a label in place of the path, and refuses an unsafe one', () => {
		expect(reportLink('notes/a b.md', never, 'a b')).toBe('[[notes/a b.md|a b]]');
		expect(reportLink('notes/a.md', never, 'a]b')).toBe('notes/a.md (not linked: unsafe wikilink target)');
	});

	it.each(['a[b].md', 'a|b.md', 'a#b.md', 'a\\b.md', 'a<b>.md', 'a\u0000b.md', 'a\tb.md', 'a\nb.md', 'a\u2028b.md', 'a\u2029b.md', ' a.md', 'a.md '])(
		'refuses the unsafe target %j as literal text',
		(path) => {
			expect(reportLink(path, never)).toBe(`${escapeInline(path)} (not linked: unsafe wikilink target)`);
		},
	);

	it('asks about ambiguity only for root filenames', () => {
		const asked: string[] = [];
		const ambiguous = (path: string) => { asked.push(path); return true; };
		expect(reportLink('Same.md', ambiguous)).toBe('Same.md (not linked: ambiguous root filename)');
		expect(reportLink('dir/Same.md', ambiguous)).toBe('[[dir/Same.md]]');
		expect(asked).toEqual(['Same.md']);
	});
});

describe('replaceOwnedBlock', () => {
	const markers = ownedMarkers('demo-report', 'v1 a%2Fb.md');
	const refusal = 'Cannot update demo: ownership markers are broken.';
	const block = (body: string) => `${markers.start}\n${body}\n${markers.end}`;

	it('builds start and end markers from the owner and key', () => {
		expect(markers).toEqual({ owner: 'demo-report', start: '<!-- demo-report:generated:start v1 a%2Fb.md -->', end: '<!-- demo-report:generated:end -->' });
	});

	it.each(['\n', '\r\n'])('replaces only the block and keeps every exterior byte with %j endings', (eol) => {
		const prefix = `# Title  ${eol}${eol}`;
		const suffix = `${eol}${eol}## Reflections${eol}Mine.${eol}no newline`;
		const old = block('old\nlines').replace(/\n/g, eol);
		const merged = replaceOwnedBlock(prefix + old + suffix, markers, block('new'), refusal);
		expect(merged).toBe(prefix + block('new').replace(/\n/g, eol) + suffix);
		expect(replaceOwnedBlock(merged, markers, block('new'), refusal)).toBe(merged);
	});

	it.each([
		['missing', '# My note'],
		['partial', markers.start],
		['duplicate', `${block('a')}\n${block('b')}`],
		['reversed', `${markers.end}\n${markers.start}`],
		['other key', block('a').replace('v1 a%2Fb.md', 'v2 a%2Fb.md')],
		['inline', `prefix ${block('a')}`],
		['malformed extra', `${block('a')}\n<!-- demo-report:generated:broken`],
		['spaced extra', `${block('a')}\n<!--   demo-report:generated: -->`],
	])('refuses %s markers with the caller message', (_name, text) => {
		expect(() => replaceOwnedBlock(text, markers, block('new'), refusal)).toThrow(refusal);
	});

	it('ignores the markers of another owner', () => {
		const other = ownedMarkers('other', 'v1');
		const text = `${other.start}\n${block('a')}\n${other.end}`;
		expect(replaceOwnedBlock(text, markers, block('b'), refusal)).toBe(`${other.start}\n${block('b')}\n${other.end}`);
	});
});
