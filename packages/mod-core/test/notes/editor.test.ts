import { describe, expect, it } from 'vitest';

import { appendToDailyNote, changedRange, editNote } from '@kokobrain/mod-core/notes';
import { upsertNote } from '@kokobrain/mod-core/notes';
import { fakeCtx, VAULT } from '@kokobrain/mod-core/testing';

describe('changedRange', () => {
	const apply = (before: string, after: string) => {
		const { from, to, insert } = changedRange(before, after);
		return `${before.slice(0, from)}${insert}${before.slice(to)}`;
	};

	it('finds the smallest range', () => {
		expect(changedRange('abc', 'abXc')).toEqual({ from: 2, to: 2, insert: 'X' });
		expect(changedRange('abc', 'abcd')).toEqual({ from: 3, to: 3, insert: 'd' });
		expect(changedRange('bc', 'abc')).toEqual({ from: 0, to: 0, insert: 'a' });
		expect(changedRange('aa', 'aaa')).toEqual({ from: 2, to: 2, insert: 'a' });
		expect(changedRange('abcd', 'aXd')).toEqual({ from: 1, to: 3, insert: 'X' });
	});

	it('is empty for identical text', () => {
		expect(changedRange('abc', 'abc')).toEqual({ from: 3, to: 3, insert: '' });
		expect(changedRange('', '')).toEqual({ from: 0, to: 0, insert: '' });
	});

	it('always rebuilds the new text', () => {
		const samples = ['', 'a', 'aa', 'aba', 'abc', 'cab', 'a\nb\n', 'a\n\nb', '- [ ] x\n', '📅 x', 'x 📅'];
		for (const before of samples) for (const after of samples) expect(apply(before, after)).toBe(after);
	});
});

describe('editNote', () => {
	const NOTE = 'daily/today.md';
	const ABS = `${VAULT}/${NOTE}`;
	const add = (text: string) => `${text}more\n`;

	it('dispatches only the change when the editor shows this note', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: 'a\n' } });
		ctx.openTab(NOTE);
		await editNote(ctx, ABS, add);
		expect(ctx.dispatched).toEqual([{ changes: { from: 2, to: 2, insert: 'more\n' } }]);
		expect(ctx.app.editorStore.activeTab?.content).toBe('a\nmore\n');
		expect(ctx.files.get(NOTE)).toBe('a\n');
	});

	it('keeps unsaved edits through the editor', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: 'a\n' } });
		ctx.openTab(NOTE, { unsaved: 'a\ntyped\n' });
		await editNote(ctx, ABS, add);
		expect(ctx.app.editorStore.activeTab?.content).toBe('a\ntyped\nmore\n');
	});

	it('goes through the editor when the path has a doubled slash from a folder setting', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: 'a\n' } });
		ctx.openTab(NOTE, { unsaved: 'a\ntyped\n' });
		await editNote(ctx, `${VAULT}/daily//today.md`, add);
		expect(ctx.app.editorStore.activeTab?.content).toBe('a\ntyped\nmore\n');
		expect(ctx.files.get(NOTE)).toBe('a\n');
	});

	it('dispatches nothing when the edit changes nothing', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: 'a\n' } });
		ctx.openTab(NOTE);
		await editNote(ctx, ABS, (text) => text);
		expect(ctx.dispatched).toEqual([]);
	});

	it('goes through the disk when another note is active', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: 'a\n', 'other.md': 'x' } });
		ctx.openTab('other.md');
		await editNote(ctx, ABS, add);
		expect(ctx.files.get(NOTE)).toBe('a\nmore\n');
		expect(ctx.dispatched).toEqual([]);
	});

	it('does not match a note whose path only ends the same', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: 'a\n', [`Archive/${NOTE}`]: 'a\n' } });
		ctx.openTab(`Archive/${NOTE}`);
		await editNote(ctx, ABS, add);
		expect(ctx.dispatched).toEqual([]);
		expect(ctx.files.get(NOTE)).toBe('a\nmore\n');
	});

	it('does not trust an editor that is not showing the tab yet', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: 'a\n' } });
		ctx.openTab(NOTE, { viewText: 'text of the previous note' });
		await editNote(ctx, ABS, add);
		expect(ctx.dispatched).toEqual([]);
		expect(ctx.files.get(NOTE)).toBe('a\nmore\n');
	});

	it('does not trust a view that left the page', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: 'a\n' } });
		ctx.openTab(NOTE);
		const view = ctx.app.editorStore.editorView;
		if (view) view.dom.isConnected = false;
		await editNote(ctx, ABS, add);
		expect(ctx.dispatched).toEqual([]);
		expect(ctx.files.get(NOTE)).toBe('a\nmore\n');
	});

	it('rejects on a dirty background tab and writes nothing', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: 'a\n', 'other.md': 'x' } });
		ctx.openBackgroundTab(NOTE, { unsaved: 'a\ntyped\n' });
		ctx.openTab('other.md');
		await expect(editNote(ctx, ABS, add)).rejects.toThrow('unsaved changes');
		expect(ctx.files.get(NOTE)).toBe('a\n');
	});

	it('does not touch the disk when the edit changes nothing', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: 'a\n' } });
		ctx.openBackgroundTab(NOTE, { unsaved: 'a\ntyped\n' });
		await expect(editNote(ctx, ABS, (text) => text)).resolves.toBeUndefined();
	});

	it('writes nothing when the edit throws', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: 'a\n' } });
		ctx.openTab(NOTE);
		const refuse = () => {
			throw new Error('no heading');
		};
		await expect(editNote(ctx, ABS, refuse)).rejects.toThrow('no heading');
		expect(ctx.dispatched).toEqual([]);
	});

	it('rejects on a missing note', async () => {
		await expect(editNote(fakeCtx(), ABS, add)).rejects.toThrow('does not exist');
	});

	it('rejects a path outside the vault', async () => {
		await expect(editNote(fakeCtx(), '/elsewhere/a.md', add)).rejects.toThrow('outside the vault');
	});
});

describe('appendToDailyNote', () => {
	const now = new Date(2026, 10, 6, 14, 2);
	const NOTE = 'daily/2026-11-06.md';

	it('appends at the end of the note on disk, keeping a trailing blank line', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: 'a\n\n' } });
		await appendToDailyNote(ctx, '- 14:02 x', now);
		expect(ctx.files.get(NOTE)).toBe('a\n\n- 14:02 x\n');
	});

	it('gives the same text through the editor as on disk', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: 'a\n\n' } });
		ctx.openTab(NOTE);
		await appendToDailyNote(ctx, '- 14:02 x', now);
		expect(ctx.app.editorStore.activeTab?.content).toBe('a\n\n- 14:02 x\n');
	});

	it('adds no blank first line to an empty note', async () => {
		const ctx = fakeCtx({ files: { [NOTE]: '' } });
		await appendToDailyNote(ctx, '- 14:02 x', now);
		expect(ctx.files.get(NOTE)).toBe('- 14:02 x\n');
	});

	it('rejects, creating nothing, when the note does not exist', async () => {
		const ctx = fakeCtx();
		await expect(appendToDailyNote(ctx, '- 14:02 x', now)).rejects.toThrow('No daily note for 2026-11-06');
		expect(ctx.files.size).toBe(0);
	});
});

describe('upsertNote', () => {
	const PATH = 'vault/_inbox/Report.md';

	it('creates a missing note and says it wrote', async () => {
		const ctx = fakeCtx();
		await expect(upsertNote(ctx, PATH, 'x')).resolves.toBe(true);
		expect(ctx.files.get(PATH)).toBe('x');
	});

	it('updates a changed note and says it wrote', async () => {
		const ctx = fakeCtx({ files: { [PATH]: 'old' } });
		await expect(upsertNote(ctx, PATH, 'x')).resolves.toBe(true);
		expect(ctx.files.get(PATH)).toBe('x');
	});

	it('leaves an unchanged note alone, even with a dirty tab, and says it wrote nothing', async () => {
		const ctx = fakeCtx({ files: { [PATH]: 'x' } });
		ctx.openBackgroundTab(PATH, { unsaved: 'typed' });
		await expect(upsertNote(ctx, PATH, 'x')).resolves.toBe(false);
	});

	it('rejects on a dirty tab when the note changed', async () => {
		const ctx = fakeCtx({ files: { [PATH]: 'old' } });
		ctx.openBackgroundTab(PATH, { unsaved: 'typed' });
		await expect(upsertNote(ctx, PATH, 'x')).rejects.toThrow('unsaved changes');
	});
});
