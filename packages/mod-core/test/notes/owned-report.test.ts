import { describe, expect, it, vi } from 'vitest';

import { upsertOwnedReport } from '@kokobrain/mod-core/notes';
import { fakeCtx } from '@kokobrain/mod-core/testing';

const REPORT = 'reports/R.md';
const merge = (text: string) => text.replace('old', 'new');
const running = () => false;

describe('upsertOwnedReport', () => {
	it('creates a missing report with its initial text without merging', async () => {
		const ctx = fakeCtx();
		const edit = vi.fn(merge);
		await expect(upsertOwnedReport(ctx, REPORT, 'initial old', edit, running)).resolves.toBe(true);
		expect(ctx.files.get(REPORT)).toBe('initial old');
		expect(edit).not.toHaveBeenCalled();
	});

	it('merges an existing report on disk and reports the change', async () => {
		const ctx = fakeCtx({ files: { [REPORT]: 'mine old mine' } });
		await expect(upsertOwnedReport(ctx, REPORT, 'initial', merge, running)).resolves.toBe(true);
		expect(ctx.files.get(REPORT)).toBe('mine new mine');
	});

	it('merges through the editor that shows the report, keeping unsaved text', async () => {
		const ctx = fakeCtx({ files: { [REPORT]: 'old' } });
		const tab = ctx.openTab(REPORT, { unsaved: 'typed old' });
		await expect(upsertOwnedReport(ctx, REPORT, 'initial', merge, running)).resolves.toBe(true);
		expect(tab.content).toBe('typed new');
		expect(ctx.files.get(REPORT)).toBe('old');
	});

	it('reports no change and writes nothing when the merge is identical', async () => {
		const ctx = fakeCtx({ files: { [REPORT]: 'same' } });
		const write = vi.spyOn(ctx.vault, 'write');
		await expect(upsertOwnedReport(ctx, REPORT, 'initial', merge, running)).resolves.toBe(false);
		expect(write).not.toHaveBeenCalled();
	});

	it('propagates a refused merge without writing', async () => {
		const ctx = fakeCtx({ files: { [REPORT]: 'foreign' } });
		const refuse = () => { throw new Error('ownership markers'); };
		await expect(upsertOwnedReport(ctx, REPORT, 'initial', refuse, running)).rejects.toThrow('ownership markers');
		expect(ctx.files.get(REPORT)).toBe('foreign');
	});

	it.each([[false], [true]])('touches nothing when stopped once the existence check resolves (exists: %j)', async (exists) => {
		const ctx = fakeCtx({ files: exists ? { [REPORT]: 'old' } : {} });
		let stopped = false;
		const check = ctx.vault.exists;
		vi.spyOn(ctx.vault, 'exists').mockImplementation(async (path) => { const result = await check(path); stopped = true; return result; });
		const read = vi.spyOn(ctx.vault, 'read');
		await expect(upsertOwnedReport(ctx, REPORT, 'initial', merge, () => stopped)).resolves.toBe(false);
		expect(read).not.toHaveBeenCalled();
		expect([...ctx.files]).toEqual(exists ? [[REPORT, 'old']] : []);
	});

	it('skips the merge when stopped while reading the report', async () => {
		const ctx = fakeCtx({ files: { [REPORT]: 'old' } });
		let stopped = false;
		const read = ctx.vault.read;
		vi.spyOn(ctx.vault, 'read').mockImplementation(async (path) => { const result = await read(path); stopped = true; return result; });
		const edit = vi.fn(merge);
		await expect(upsertOwnedReport(ctx, REPORT, 'initial', edit, () => stopped)).resolves.toBe(false);
		expect(edit).not.toHaveBeenCalled();
		expect(ctx.files.get(REPORT)).toBe('old');
	});
});
