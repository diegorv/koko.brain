import type { ModCtx } from '../unstable/index';
import { editNote } from './editor';

/**
 * Creates the report at vault path `path` with `initial`, or applies `merge` (usually `replaceOwnedBlock`) to its
 * current text through `editNote`. Once `stopped()` is true it starts no write and skips the merge.
 * Resolves whether the note changed, so a stopped caller can say that a result was kept.
 */
export async function upsertOwnedReport(ctx: Pick<ModCtx, 'app' | 'vault'>, path: string, initial: string,
	merge: (text: string) => string, stopped: () => boolean): Promise<boolean> {
	const exists = await ctx.vault.exists(path);
	if (stopped()) return false;
	if (!exists) {
		await ctx.vault.create(path, initial);
		return true;
	}
	let changed = false;
	await editNote(ctx, `${ctx.app.vaultStore.path}/${path}`, (text) => {
		if (stopped()) return text;
		const next = merge(text);
		changed = next !== text;
		return next;
	});
	return changed;
}
