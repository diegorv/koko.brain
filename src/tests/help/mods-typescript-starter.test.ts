import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The starter's own tests and types run through vitest.config.ts and `pnpm check`;
// this file keeps it in step with the guide that explains it.
const STARTER = join('help', 'examples', 'mods', 'typescript-starter');
const GUIDE = readFileSync(join('help', 'documentation', 'mods', '12-types-build-and-test.md'), 'utf8');

/** The first js code block after `marker` in the guide */
function guideBlock(marker: string): string {
	const at = GUIDE.indexOf(marker);
	expect(at, marker).toBeGreaterThan(-1);
	const block = /```js\n([\s\S]*?)```/.exec(GUIDE.slice(at));
	if (!block?.[1]) throw new Error(`no js block after ${marker}`);
	return block[1];
}

describe('TypeScript mod starter', () => {
	it.each([
		['loader-rules.mjs', '`scripts/loader-rules.mjs` copies'],
		['check-bundle.mjs', '`scripts/check-bundle.mjs` runs the guard'],
		['build.mjs', '`scripts/build.mjs` builds every mod'],
	])('ships scripts/%s exactly as the guide prints it', (file, marker) => {
		expect(readFileSync(join(STARTER, 'scripts', file), 'utf8')).toBe(guideBlock(marker));
	});

	it('pins @kokobrain/mod-core to a full commit of the public repository', () => {
		const pkg = JSON.parse(readFileSync(join(STARTER, 'package.json'), 'utf8'));
		expect(pkg.devDependencies['@kokobrain/mod-core']).toMatch(
			/^github:diegorv\/koko\.brain#[0-9a-f]{40}&path:\/packages\/mod-core$/,
		);
	});
});
