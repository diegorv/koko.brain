import { describe, expect, it } from 'vitest';

import { toVaultPath } from '@kokobrain/mod-core/paths';

describe('toVaultPath', () => {
	it('strips the vault prefix', () => {
		expect(toVaultPath('/v', '/v/a/b.md')).toBe('a/b.md');
	});

	it('collapses the double slash a folder setting with an edge slash leaves', () => {
		expect(toVaultPath('/v', '/v/people//Ana.md')).toBe('people/Ana.md');
		expect(toVaultPath('/v', '/v//notes/x.md')).toBe('notes/x.md');
	});

	it('throws outside the vault', () => {
		expect(() => toVaultPath('/v', '/v2/a.md')).toThrow('outside the vault');
		expect(() => toVaultPath('/v', '/x/a.md')).toThrow('outside the vault');
	});
});
