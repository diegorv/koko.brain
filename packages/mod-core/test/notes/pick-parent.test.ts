import { describe, expect, it } from 'vitest';

import { AmbiguousTargetError, pickParent } from '@kokobrain/mod-core/notes';
import { addPickedParent } from '@kokobrain/mod-core/markdown';
import { fakeCtx, fakePage, fakeRun, VAULT } from '@kokobrain/mod-core/testing';
import type { Property } from '@kokobrain/mod-core/unstable';

describe('parent picker', () => {
	it.each([['keep', ''], [null, null]])('distinguishes %s from cancellation with no indexed notes', async (answer, expected) => {
		expect(await pickParent(fakeCtx(), [], 'Parent', fakeRun(undefined, { answers: [answer] }))).toBe(expected);
	});

	it.each([[' [[Future Hub.md]] ', 'Future Hub.md'], [null, null]])('normalizes manual text without changing cancellation', async (answer, expected) => {
		expect(await pickParent(fakeCtx(), [], 'Parent', fakeRun(undefined, { answers: ['manual', answer] }))).toBe(expected);
	});

	it('rejects with AbortError and opens no manual prompt when stopped while the picker is open', async () => {
		const run = fakeRun(undefined, { answers: [new Promise(() => {}), 'typed'] });
		const picking = pickParent(fakeCtx(), [], 'Parent', run);
		await Promise.resolve();
		expect(run.picks).toHaveLength(1);
		run.stop();
		await expect(picking).rejects.toMatchObject({ name: 'AbortError' });
	});

	it('leaves the excluded note out of the items but still refuses a root filename it shares', async () => {
		const pages = [fakePage('home/Hub.md'), fakePage('Hub.md')];
		const run = fakeRun(undefined, { answers: ['note:Hub.md'] });
		const picking = pickParent(fakeCtx(), pages, 'Parent', run, `${VAULT}/home/Hub.md`);
		await expect(picking).rejects.toBeInstanceOf(AmbiguousTargetError);
		await expect(picking).rejects.toThrow('Cannot select root note "Hub.md"');
		expect(run.picks[0]?.items.map((item) => item.id)).toEqual(['keep', 'manual', 'note:Hub.md']);
	});
});

describe('picked parent mutation', () => {
	it('keeps different same-basename parents and is pure when called twice', () => {
		const props: Property[] = [{ key: '_belongs_to', value: '[[home/Hub]]', type: 'text' }];
		const expected = [{ key: '_belongs_to', value: ['[[home/Hub]]', '[[work/Hub]]'], type: 'list' }];
		expect(addPickedParent(props, 'work/Hub')).toEqual(expected);
		expect(addPickedParent(props, 'work/Hub')).toEqual(expected);
		expect(props).toEqual([{ key: '_belongs_to', value: '[[home/Hub]]', type: 'text' }]);
	});

	it('retains an exact selected filename even when an extensionless link already exists', () => {
		const props: Property[] = [{ key: '_belongs_to', value: '[[work/Hub]]', type: 'text' }];
		expect(addPickedParent(props, 'work/Hub.md')[0]?.value).toEqual(['[[work/Hub]]', '[[work/Hub.md]]']);
		const exact: Property[] = [{ key: '_belongs_to', value: '[[work/Hub.md|Hub]]', type: 'text' }];
		expect(addPickedParent(exact, 'work/Hub.md')).toBe(exact);
	});

	it('deduplicates the same path without conflating a root note and a nested note', () => {
		const props: Property[] = [{ key: '_belongs_to', value: ['[[home/Hub.md|Hub]]'], type: 'list' }];
		expect(addPickedParent(props, 'home/Hub')).toBe(props);
		expect(addPickedParent(props, 'Hub')[0]?.value).toEqual(['[[home/Hub.md|Hub]]', '[[Hub]]']);
		expect(addPickedParent(props, '')).toBe(props);
	});
});
