import type { ModCtx } from '../unstable/index';

/**
 * Where generated report notes go. Out of `vault/_inbox`, the creation folder, where an untyped note is never filed;
 * reports carry no `_organized`, which the host reads as organized, so they stay out of the Inbox too.
 */
export const REPORT_FOLDER = 'vault/work/reports';

/**
 * Creates or overwrites a generated note, resolving to whether it wrote. Skips an identical write, which
 * would still bump the index, invalidate every QueryJS block's page set and add a file history row.
 * `create` and `write` stay split because `create` refuses an existing path and `write` a missing one or a dirty tab.
 */
export async function upsertNote(ctx: Pick<ModCtx, 'vault'>, path: string, text: string): Promise<boolean> {
	if (!(await ctx.vault.exists(path))) await ctx.vault.create(path, text);
	else if ((await ctx.vault.read(path)) !== text) await ctx.vault.write(path, text);
	else return false;
	return true;
}
