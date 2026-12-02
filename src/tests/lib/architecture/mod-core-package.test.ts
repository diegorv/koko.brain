import { readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { describe, expect, it } from 'vitest';

import { extractImports } from '../../../../scripts/import-graph.mjs';

/**
 * Mods install `packages/mod-core` from Git and get only that folder, while the
 * host's `pnpm check` and vitest resolve through the repo root. A host package,
 * a `#lib/` path or a relative path out of the folder would pass both here and
 * break every mod that adopts the commit, so these checks keep it standalone.
 */

const PKG = 'packages/mod-core';
const SELF = '@kokobrain/mod-core';

/** Repo-relative paths of every `.ts` file under `dir` */
function tsFiles(dir: string): string[] {
	return readdirSync(dir, { recursive: true, encoding: 'utf8' })
		.filter((name) => name.endsWith('.ts'))
		.map((name) => posix.join(dir, name.split('\\').join('/')))
		.sort();
}

/**
 * Lists the specifiers of one file that a Git consumer of the package could
 * not resolve: anything but a relative path inside the package, the package's
 * own entries, and `extra` (bare names allowed for this file).
 */
function outsideImports(file: string, text: string, extra: string[] = []): string[] {
	return extractImports(file, text)
		.map(({ spec }) => spec)
		.filter((spec) => {
			if (spec === null) return true;
			if (spec.startsWith('.')) return !posix.join(posix.dirname(file), spec).startsWith(`${PKG}/`);
			if (spec === SELF || spec.startsWith(`${SELF}/`)) return false;
			return !extra.includes(spec);
		})
		.map((spec) => `${file}: ${spec}`);
}

describe('packages/mod-core stays installable on its own', () => {
	it('flags host packages, #lib paths and relative paths out of the folder', () => {
		const text = [
			"import { EditorState } from '@codemirror/state';",
			"import type { X } from '#lib/types/x.js';",
			"import { y } from '../../../src/lib/y.js';",
			"import { ok } from './ok.js';",
			"import type { ModV1 } from '@kokobrain/mod-core/contract';",
		].join('\n');
		expect(outsideImports(`${PKG}/src/notes/a.ts`, text)).toEqual([
			`${PKG}/src/notes/a.ts: @codemirror/state`,
			`${PKG}/src/notes/a.ts: #lib/types/x.js`,
			`${PKG}/src/notes/a.ts: ../../../src/lib/y.js`,
		]);
	});

	it('has source files that import only the package itself', () => {
		const files = tsFiles(`${PKG}/src`);
		expect(files.length).toBeGreaterThan(0);
		expect(files.flatMap((file) => outsideImports(file, readFileSync(file, 'utf8')))).toEqual([]);
	});

	it('has tests that import only the package itself and vitest', () => {
		const files = tsFiles(`${PKG}/test`);
		expect(files.length).toBeGreaterThan(0);
		expect(files.flatMap((file) => outsideImports(file, readFileSync(file, 'utf8'), ['vitest']))).toEqual([]);
	});

	it('declares no dependencies and no lifecycle or build scripts', () => {
		const pkg = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8'));
		expect(pkg.name).toBe(SELF);
		for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies', 'scripts']) {
			expect(pkg[field], field).toBeUndefined();
		}
	});
});
