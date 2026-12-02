import { describe, expect, it } from 'vitest';

import { addPickedParent, setProp } from '@kokobrain/mod-core/markdown';
import type { Property } from '@kokobrain/mod-core/unstable';

describe('setProp', () => {
	const props: Property[] = [
		{ key: 'a', value: 1, type: 'number' },
		{ key: '_organized', value: false, type: 'boolean' },
		{ key: 'c', value: 'x', type: 'text' },
	];

	it('keeps an existing key where it is', () => {
		const next = setProp(props, '_organized', true, 'boolean');
		expect(next.map((p) => p.key)).toEqual(['a', '_organized', 'c']);
		expect(next[1]).toEqual({ key: '_organized', value: true, type: 'boolean' });
	});

	it('appends a missing key', () => {
		expect(setProp(props, 'd', 'y', 'text').map((p) => p.key)).toEqual(['a', '_organized', 'c', 'd']);
	});

	it('does not mutate its input', () => {
		setProp(props, '_organized', true, 'boolean');
		expect(props[1]?.value).toBe(false);
		expect(props).toHaveLength(3);
	});
});

describe('addPickedParent', () => {
	const belongs = (value: Property['value'], type: Property['type'] = 'text'): Property[] => [{ key: '_belongs_to', value, type }];

	it('adds the first link as text', () => {
		expect(addPickedParent([], 'Hub')).toEqual(belongs('[[Hub]]'));
	});

	it('normalizes what was typed, keeping the extension', () => {
		expect(addPickedParent([], ' [[Hub.md|Hub]] ')).toEqual(belongs('[[Hub.md]]'));
	});

	it('keeps an existing link and writes a list', () => {
		expect(addPickedParent(belongs('[[A]]'), 'B')).toEqual(belongs(['[[A]]', '[[B]]'], 'list'));
	});

	it('adds to an existing list', () => {
		expect(addPickedParent(belongs(['[[A]]', '[[B]]'], 'list'), 'C')).toEqual(belongs(['[[A]]', '[[B]]', '[[C]]'], 'list'));
	});

	it('returns the same list when the path is already linked, whatever the case or alias', () => {
		const props = belongs(['[[people/A|Ana]]', '[[B]]'], 'list');
		expect(addPickedParent(props, 'People/a')).toBe(props);
	});

	it('adds a parent whose folder differs from an existing parent with the same basename', () => {
		expect(addPickedParent(belongs('[[Archive/Hub]]'), 'Projects/Hub')).toEqual(belongs(['[[Archive/Hub]]', '[[Projects/Hub]]'], 'list'));
	});

	it('keeps a plain value next to the link', () => {
		expect(addPickedParent(belongs('Old'), 'B')).toEqual(belongs(['Old', '[[B]]'], 'list'));
	});

	it('replaces an empty value', () => {
		expect(addPickedParent(belongs(''), 'B')).toEqual(belongs('[[B]]'));
		expect(addPickedParent(belongs([], 'list'), 'B')).toEqual(belongs('[[B]]'));
	});

	it('keeps the key where it is', () => {
		const props: Property[] = [...belongs('[[A]]'), { key: 'z', value: 1, type: 'number' }];
		expect(addPickedParent(props, 'B').map((p) => p.key)).toEqual(['_belongs_to', 'z']);
	});

	it('changes nothing for an empty name', () => {
		const props = belongs('[[A]]');
		expect(addPickedParent(props, ' [[]] ')).toBe(props);
	});
});
