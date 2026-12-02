import { describe, expect, it } from 'vitest';

import { AmbiguousTargetError, pickParent, pickRelationship, RefusedTargetError, resolveRelationshipInput } from '@kokobrain/mod-core/notes';
import { fakeCtx, fakePage, fakeRun, VAULT } from '@kokobrain/mod-core/testing';

const HUBS = [fakePage('home/Hub.md'), fakePage('work/Hub.md')];
const AMBIGUOUS = 'Relationship target "Hub" is ambiguous. Choose a path-qualified note or rename the root note.';

describe('resolveRelationshipInput', () => {
	it.each([
		['work/Hub', 'work/Hub.md'],
		['WORK/hub.md', 'work/Hub.md'],
		[' [[work/Hub.md|Work]] ', 'work/Hub.md'],
		['work/Hub#Notes', 'work/Hub.md#Notes'],
	])('takes the exact path of the indexed note %j names', (text, expected) => {
		expect(resolveRelationshipInput(text, HUBS, VAULT)).toBe(expected);
	});

	it.each([['Future Hub.md', 'Future Hub.md'], ['[[Future Hub]]', 'Future Hub'], ['  ', '']])('keeps unindexed text %j as typed', (text, expected) => {
		expect(resolveRelationshipInput(text, HUBS, VAULT)).toBe(expected);
	});

	it.each(['Hub', 'Hub.md', 'missing/Hub'])('refuses %j, which the host would resolve to the first of several notes', (text) => {
		expect(() => resolveRelationshipInput(text, HUBS, VAULT)).toThrow(AmbiguousTargetError);
	});

	it('refuses a root note that shares its filename with a nested note', () => {
		expect(() => resolveRelationshipInput('Hub.md', [fakePage('Hub.md'), fakePage('work/Hub.md')], VAULT)).toThrow(AmbiguousTargetError);
	});
});

describe('typed ambiguous input', () => {
	it('is refused with the same message by the parent and relationship pickers', async () => {
		const parent = pickParent(fakeCtx(), HUBS, 'Parent', fakeRun(undefined, { answers: ['manual', 'Hub'] }));
		const related = pickRelationship(fakeCtx(), HUBS, 'Relation', '_related_to', fakeRun(undefined, { answers: ['manual', 'Hub'] }));
		await expect(parent).rejects.toThrow(new AmbiguousTargetError(AMBIGUOUS));
		await expect(related).rejects.toThrow(new AmbiguousTargetError(AMBIGUOUS));
	});
});

describe('typed excluded note', () => {
	const IDEA = fakePage('inbox/Idea.md');
	const pages = [IDEA, ...HUBS];
	const SELF = 'Cannot link "inbox/Idea.md" to itself. Choose another note.';

	it.each(['inbox/Idea', '[[inbox/Idea.md|Idea]]', 'Idea', 'INBOX/idea.md#Notes'])('is refused for %j by the parent and relationship pickers', async (text) => {
		const parent = pickParent(fakeCtx(), pages, 'Parent', fakeRun(undefined, { answers: ['manual', text] }), IDEA.file.path);
		const related = pickRelationship(fakeCtx(), pages, 'Relation', '_related_to', fakeRun(undefined, { answers: ['manual', text] }), IDEA.file.path);
		await expect(parent).rejects.toThrow(new RefusedTargetError(SELF));
		await expect(related).rejects.toThrow(new RefusedTargetError(SELF));
	});

	it('is accepted when no note is excluded', async () => {
		expect(await pickParent(fakeCtx(), pages, 'Parent', fakeRun(undefined, { answers: ['manual', 'Idea'] }))).toBe('Idea');
		expect(await pickRelationship(fakeCtx(), pages, 'Relation', '_related_to', fakeRun(undefined, { answers: ['manual', 'Idea'] }))).toBe('Idea');
	});
});
