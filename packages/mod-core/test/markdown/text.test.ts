import { describe, expect, it } from 'vitest';

import { appendLines, findSection, forwardTask, insertInSection, parseOpenTask } from '@kokobrain/mod-core/markdown';

describe('appendLines', () => {
	it('adds no blank first line to an empty note', () => {
		expect(appendLines('', ['x'])).toBe('x\n');
	});

	it('adds the missing newline', () => {
		expect(appendLines('a', ['x'])).toBe('a\nx\n');
		expect(appendLines('a\n', ['x'])).toBe('a\nx\n');
	});

	it('keeps the blank lines the note ends with', () => {
		expect(appendLines('a\n\n', ['x', 'y'])).toBe('a\n\nx\ny\n');
	});

	it('changes nothing without lines', () => {
		expect(appendLines('a', [])).toBe('a');
	});
});

describe('findSection', () => {
	const heading = /^#{2,4}\s+Tasks\b/;

	it('runs from the heading to the next heading of any level', () => {
		expect(findSection(['# T', '### Tasks #to-list', 'a', '', '# Other', 'b'], heading)).toEqual({ start: 1, end: 4 });
	});

	it('ends at a --- line', () => {
		expect(findSection(['## Tasks', 'a', '---', 'b'], heading)).toEqual({ start: 0, end: 2 });
		expect(findSection(['## Tasks', 'a', '---  ', 'b'], heading)).toEqual({ start: 0, end: 2 });
	});

	it('reaches the end of the note when nothing closes it', () => {
		expect(findSection(['## Tasks', 'a'], heading)).toEqual({ start: 0, end: 2 });
	});

	it('returns null without the heading', () => {
		expect(findSection(['# T', 'a'], heading)).toBeNull();
		expect(findSection([], heading)).toBeNull();
	});

	it('takes the first match', () => {
		expect(findSection(['## Tasks Archive', 'a', '## Tasks', 'b'], heading)).toEqual({ start: 0, end: 2 });
	});
});

describe('insertInSection', () => {
	const insert = (lines: string[], end: number, add: string[]) => insertInSection(lines, { start: 0, end }, add);

	it('goes after the last line of the section, one blank line before what follows', () => {
		expect(insert(['## S', 'a', '', '## N'], 3, ['b'])).toEqual(['## S', 'a', 'b', '', '## N']);
	});

	it('adds the blank line when the next heading touches the section', () => {
		expect(insert(['## S', 'a', '## N'], 2, ['b'])).toEqual(['## S', 'a', 'b', '', '## N']);
	});

	it('does not stack blank lines', () => {
		expect(insert(['## S', 'a', '', '', '## N'], 4, ['b'])).toEqual(['## S', 'a', 'b', '', '## N']);
	});

	it('keeps blank lines inside the section', () => {
		expect(insert(['## S', '', 'a', '', 'c', '', '## N'], 6, ['b'])).toEqual(['## S', '', 'a', '', 'c', 'b', '', '## N']);
	});

	it('fills an empty section right under its heading', () => {
		expect(insert(['## S', '', '## N'], 2, ['b'])).toEqual(['## S', 'b', '', '## N']);
	});

	it('ends the note with one newline when the section is last', () => {
		expect(insert(['## S', 'a', ''], 3, ['b']).join('\n')).toBe('## S\na\nb\n');
		expect(insert(['## S', 'a'], 2, ['b']).join('\n')).toBe('## S\na\nb\n');
	});
});

describe('parseOpenTask', () => {
	it('reads the parts of an open task', () => {
		expect(parseOpenTask('  - [ ]  Call bank  ')).toEqual({ prefix: '  - ', mark: ' ', text: 'Call bank' });
	});

	it('takes every list marker the index takes', () => {
		for (const prefix of ['- ', '* ', '+ ', '1. ', '12. ']) expect(parseOpenTask(`${prefix}[ ] x`)?.prefix).toBe(prefix);
	});

	it('counts [/] as open', () => {
		expect(parseOpenTask('- [/] x')?.mark).toBe('/');
	});

	it('rejects closed and forwarded tasks', () => {
		expect(parseOpenTask('- [x] x')).toBeNull();
		expect(parseOpenTask('- [X] x')).toBeNull();
		expect(parseOpenTask('- [>] x')).toBeNull();
	});

	it('rejects an empty task and anything that is no task', () => {
		expect(parseOpenTask('- [ ] ')).toBeNull();
		expect(parseOpenTask('- [ ]')).toBeNull();
		expect(parseOpenTask('- plain')).toBeNull();
		expect(parseOpenTask('[ ] x')).toBeNull();
		expect(parseOpenTask('')).toBeNull();
	});

	// A pattern whose text group and trailing `\s*` can both take the same whitespace backtracks
	// quadratically on this line (CodeQL js/polynomial-redos) and takes over a second.
	it('reads a task with a long run of spaces inside its text in linear time', () => {
		const text = `a${' '.repeat(50_000)}b`;
		const start = performance.now();
		const task = parseOpenTask(`- [ ] ${text}`);
		expect(performance.now() - start).toBeLessThan(100);
		expect(task?.text).toBe(text);
	});
});

describe('forwardTask', () => {
	it('marks an open task forwarded and keeps the rest of the line', () => {
		expect(forwardTask('- [ ] a')).toBe('- [>] a');
		expect(forwardTask('  * [/]  a [link] ')).toBe('  * [>]  a [link] ');
		expect(forwardTask('1. [ ] a')).toBe('1. [>] a');
	});

	it('leaves any other line alone', () => {
		expect(forwardTask('- [x] a')).toBe('- [x] a');
		expect(forwardTask('- [ ] ')).toBe('- [ ] ');
		expect(forwardTask('plain [ ] text')).toBe('plain [ ] text');
	});
});
