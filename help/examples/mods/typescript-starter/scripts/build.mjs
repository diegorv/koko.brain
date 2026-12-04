// node scripts/build.mjs [--watch] [id ...]
// MODS_OUT=<vault>/_system/mods (any empty folder works for a dry run)
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { context } from 'esbuild';
import { checkBundle, checkManifest } from './loader-rules.mjs';

const OUT = process.env.MODS_OUT?.trim();
if (!OUT) throw new Error('Set MODS_OUT to <vault>/_system/mods');
const SRC = fileURLToPath(new URL('../mods/', import.meta.url));
const args = process.argv.slice(2);
const watch = args.includes('--watch');
const named = args.filter((a) => a !== '--watch');
const ids = named.length ? named : (await readdir(SRC)).filter((id) => existsSync(`${SRC}${id}/manifest.json`));

/** Writes through a temp file and a rename; skips identical bytes, because every write reloads the mod. */
async function put(file, content) {
	if (existsSync(file) && (await readFile(file, 'utf8')) === content) return;
	const temp = `${file}.tmp-${process.pid}-${Date.now()}`;
	await writeFile(temp, content);
	await rename(temp, file);
}

/** Checks the bundle and the manifest, then installs both, main.js last. */
const install = (id) => ({
	name: 'install',
	setup(build) {
		build.onEnd(async (result) => {
			if (result.errors.length > 0) return;
			try {
				const code = result.outputFiles[0].text;
				const manifest = await readFile(`${SRC}${id}/manifest.json`, 'utf8');
				checkBundle(code, `${id}/main.js`);
				checkManifest(manifest, id);
				await mkdir(`${OUT}/${id}`, { recursive: true });
				await put(`${OUT}/${id}/manifest.json`, manifest);
				// Last, so the app never runs new code with an old manifest.
				await put(`${OUT}/${id}/main.js`, code);
				console.log(`built ${id}`);
			} catch (err) {
				return { errors: [{ text: err.message }] };
			}
		});
	},
});

let failed = false;
for (const id of ids) {
	const ctx = await context({
		entryPoints: [`${SRC}${id}/src/index.ts`],
		bundle: true,
		format: 'iife',
		globalName: '__mod',
		target: 'safari16',
		keepNames: true,
		legalComments: 'none',
		charset: 'utf8',
		write: false,
		logLevel: 'warning',
		// The loader counts lines that start with "export default": the banner must never be one.
		banner: { js: `// Built from mods/${id}/src. Do not edit: the next build overwrites it.` },
		footer: { js: 'export default __mod.default;' },
		plugins: [install(id)],
	});
	if (watch) {
		await ctx.watch();
		continue;
	}
	const result = await ctx.rebuild().catch(() => ({ errors: [1] }));
	if (result.errors.length > 0) failed = true;
	await ctx.dispose();
}
if (watch) console.log('watching; Ctrl+C stops');
else if (failed) process.exitCode = 1;
