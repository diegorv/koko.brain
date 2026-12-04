import { describe, expect, it } from 'vitest';

import { addRelatedLink } from '../../src/markdown';
import type { Property } from '../../src/unstable';

describe('addRelatedLink', () => {
	it('rejects unsupported null and nested values received at the host boundary', () => {
		for (const raw of ['null', '{}', '["[[Keep]]", 42]', '["[[Keep]]", {"path":"Other"}]']) {
			const props: Property[] = [{ key: '_related_to', value: JSON.parse(raw), type: 'text' }];
			expect(() => addRelatedLink(props, 'work/Hub.md')).toThrow('_related_to must be text or a list of text');
		}
	});

	it('is idempotent for the same exact target and preserves aliases, parents and input', () => {
		const props: Property[] = [
			{ key: '_related_to', value: ['[[work/Hub.md|Work hub]]'], type: 'list' },
			{ key: '_belongs_to', value: '[[Project]]', type: 'text' },
		];
		const before = structuredClone(props);
		expect(addRelatedLink(props, 'work/Hub.md')).toBe(props);
		expect(addRelatedLink(props, 'work/Hub.md')).toBe(props);
		expect(props).toEqual(before);
	});

	it('does not conflate exact filenames with extensionless links or duplicate basenames', () => {
		const props: Property[] = [{ key: '_related_to', value: ['[[home/Hub.md]]', '[[work/Hub]]'], type: 'list' }];
		expect(addRelatedLink(props, 'work/Hub.md')).toEqual([
			{ key: '_related_to', value: ['[[home/Hub.md]]', '[[work/Hub]]', '[[work/Hub.md]]'], type: 'list' },
		]);
	});

	it('preserves every existing list entry while appending a secondary link', () => {
		const props: Property[] = [{ key: '_related_to', value: ['', '[[home/Hub.md|Home]]'], type: 'list' }];
		expect(addRelatedLink(props, 'work/Hub.md')).toEqual([
			{ key: '_related_to', value: ['', '[[home/Hub.md|Home]]', '[[work/Hub.md]]'], type: 'list' },
		]);
	});

	it('refuses unsupported existing property values instead of converting them to links', () => {
		const props: Property[] = [{ key: '_related_to', value: true, type: 'boolean' }];
		expect(() => addRelatedLink(props, 'work/Hub.md')).toThrow('_related_to must be text or a list of text');
		expect(props).toEqual([{ key: '_related_to', value: true, type: 'boolean' }]);
	});
});
