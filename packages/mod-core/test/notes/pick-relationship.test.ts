import { describe, expect, it } from 'vitest';

import { AmbiguousTargetError, pickRelationship } from '../../src/notes';
import { fakeCtx, fakePage, fakeRun, VAULT } from '../../src/testing';

describe('pickRelationship', () => {
	it.each([[null, null], ['', ''], ['  ', '']])('keeps manual cancellation distinct from blank input (%j)', async (answer, expected) => {
		const ctx = fakeCtx();
		expect(await pickRelationship(ctx, [], 'Relation', '_related_to', fakeRun(undefined, { answers: ['manual', answer] }))).toBe(expected);
	});

	it('rejects with AbortError and opens no manual prompt when stopped while the picker is open', async () => {
		const run = fakeRun(undefined, { answers: [new Promise(() => {}), 'typed'] });
		const picking = pickRelationship(fakeCtx(), [], 'Relation', '_related_to', run);
		await Promise.resolve();
		expect(run.picks).toHaveLength(1);
		run.stop();
		await expect(picking).rejects.toMatchObject({ name: 'AbortError' });
	});

	it('refuses an unindexed manual path when the host could fall back to an ambiguous basename', async () => {
		const pages = [fakePage('home/Hub.md'), fakePage('work/Hub.md')];
		const ctx = fakeCtx();
		await expect(pickRelationship(ctx, pages, 'Relation', '_related_to', fakeRun(undefined, { answers: ['manual', 'missing/Hub'] }))).rejects.toThrow('ambiguous');
	});

	it('qualifies a manually entered indexed path to retain host identity among duplicate basenames', async () => {
		const pages = [fakePage('home/Hub.md'), fakePage('work/Hub.md')];
		const ctx = fakeCtx();
		expect(await pickRelationship(ctx, pages, 'Relation', '_related_to', fakeRun(undefined, { answers: ['manual', 'work/Hub'] }))).toBe('work/Hub.md');
	});

	it.each(['[[work/Hub.md#Notes]]', 'work/Hub#Notes'])('qualifies a manual path with a heading among duplicate basenames (%s)', async (answer) => {
		const pages = [fakePage('home/Hub.md'), fakePage('work/Hub.md')];
		const ctx = fakeCtx();
		expect(await pickRelationship(ctx, pages, 'Relation', '_related_to', fakeRun(undefined, { answers: ['manual', answer] }))).toBe('work/Hub.md#Notes');
	});

	it('distinguishes keeping relationships from cancelling the note', async () => {
		const run = fakeRun(undefined, { answers: ['keep', null] });
		expect(await pickRelationship(fakeCtx(), [], 'Relation', '_related_to', run)).toBe('');
		expect(await pickRelationship(fakeCtx(), [], 'Relation', '_related_to', run)).toBeNull();
	});

	it('accepts manual paths without stripping the exact filename extension', async () => {
		const ctx = fakeCtx();
		expect(await pickRelationship(ctx, [], 'Relation', '_related_to', fakeRun(undefined, { answers: ['manual', '[[work/Hub.md|Hub]]'] }))).toBe('work/Hub.md');
	});

	it('refuses an ambiguous manually entered basename', async () => {
		const pages = [fakePage('home/Hub.md'), fakePage('work/Hub.md')];
		const ctx = fakeCtx({ pages });
		await expect(pickRelationship(ctx, pages, 'Relation', '_related_to', fakeRun(undefined, { answers: ['manual', 'Hub'] }))).rejects.toThrow('ambiguous');
	});

	it('refuses an indexed root filename shared by a nested note', async () => {
		const pages = [fakePage('Hub.md'), fakePage('work/Hub.md')];
		const ctx = fakeCtx({ pages });
		await expect(pickRelationship(ctx, pages, 'Relation', '_related_to', fakeRun(undefined, { answers: ['note:Hub.md'] }))).rejects.toThrow('ambiguous');
	});

	it('leaves the excluded note out of the items but still refuses a root filename it shares', async () => {
		const pages = [fakePage('Hub.md'), fakePage('work/Hub.md')];
		const run = fakeRun(undefined, { answers: ['note:Hub.md'] });
		const picking = pickRelationship(fakeCtx({ pages }), pages, 'Relation', '_related_to', run, `${VAULT}/work/Hub.md`);
		await expect(picking).rejects.toBeInstanceOf(AmbiguousTargetError);
		expect(run.picks[0]?.items.map((item) => item.id)).toEqual(['keep', 'manual', 'note:Hub.md']);
	});
});
