import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { localDate } from '@kokobrain/mod-core/dates';
import { fakeCtx, fakeRun } from '@kokobrain/mod-core/testing';

import mod from '../mods/daily-log/src/index';
import { logToToday } from '../mods/daily-log/src/log-to-today';

const NOW = new Date(2026, 10, 6, 9, 5);
// fakeCtx keeps daily notes at daily/<YYYY-MM-DD>.md.
const TODAY = `daily/${localDate(NOW)}.md`;
const ENTRY = '- 09:05 shipped it\n';
/** Leaves the editor as it is, so the entry takes the route the test sets up */
const OPEN_NOTHING = { openOrCreateDailyNote: async () => {} };

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterEach(() => {
	vi.useRealTimers();
});

describe('logToToday', () => {
	it('opens the note and appends through the editor, at the end', async () => {
		const ctx = fakeCtx({ files: { [TODAY]: '# Today\n' } });
		await logToToday(ctx, '  shipped it  ', fakeRun());
		expect(ctx.app.editorStore.activeTab?.content).toBe(`# Today\n${ENTRY}`);
		expect(ctx.notices).toEqual([{ message: 'Logged', kind: undefined }]);
	});

	it('creates a missing note from its template', async () => {
		const ctx = fakeCtx({ dailyTemplate: '# Today\n' });
		await logToToday(ctx, 'shipped it', fakeRun());
		expect(ctx.app.editorStore.activeTab?.content).toBe(`# Today\n${ENTRY}`);
	});

	it('writes to disk when the editor does not show the note', async () => {
		const ctx = fakeCtx({ files: { [TODAY]: 'text\n' }, app: OPEN_NOTHING });
		await logToToday(ctx, 'shipped it', fakeRun());
		expect(ctx.files.get(TODAY)).toBe(`text\n${ENTRY}`);
	});

	it('does nothing on blank input', async () => {
		const ctx = fakeCtx({ files: { [TODAY]: 'text\n' } });
		await logToToday(ctx, '   ', fakeRun());
		expect(ctx.files.get(TODAY)).toBe('text\n');
		expect(ctx.notices).toEqual([]);
	});

	it('rejects, writing nothing, when the note has unsaved edits in a tab the editor does not show', async () => {
		const ctx = fakeCtx({ files: { [TODAY]: 'text\n', 'other.md': '' }, app: OPEN_NOTHING });
		ctx.openBackgroundTab(TODAY, { unsaved: 'text\ntyped\n' });
		ctx.openTab('other.md');
		await expect(logToToday(ctx, 'shipped it', fakeRun())).rejects.toThrow('unsaved changes');
		expect(ctx.files.get(TODAY)).toBe('text\n');
	});

	it('writes nothing when stopped while the note opens', async () => {
		const run = fakeRun();
		const ctx = fakeCtx({ files: { [TODAY]: 'text\n' }, app: { openOrCreateDailyNote: async () => run.stop() } });
		await logToToday(ctx, 'shipped it', run);
		expect(ctx.files.get(TODAY)).toBe('text\n');
		expect(ctx.notices).toEqual([]);
	});
});

describe('onload', () => {
	it('registers the action and puts it in the palette', () => {
		const ctx = fakeCtx();
		mod.onload(ctx);
		expect([...ctx.actions.keys()]).toEqual(['log']);
		expect(ctx.placements).toEqual([{ actionId: 'log', options: { palette: true } }]);
	});
});
