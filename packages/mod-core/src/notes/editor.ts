import { localDate } from '../dates/index';
import { toVaultPath } from '../paths/index';
import { appendLines } from '../markdown/text';
import type { ModCtx } from '../unstable/index';

/**
 * The one range that turns `before` into `after`. A whole-doc replace would rebuild every
 * Live Preview widget, move the caret and put the full note in the undo history.
 */
export function changedRange(before: string, after: string): { from: number; to: number; insert: string } {
	const max = Math.min(before.length, after.length);
	let from = 0;
	while (from < max && before[from] === after[from]) from++;
	let tail = 0;
	while (tail < max - from && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
	return { from, to: before.length - tail, insert: after.slice(from, after.length - tail) };
}

/**
 * Applies `edit` (old text to new text, called exactly once) to the note at an absolute path: through the editor
 * when it shows exactly this note, which keeps unsaved edits and arms autosave; else on disk, which rejects on a
 * dirty background tab instead of losing its edits. Rejects on a missing note and when `edit` throws.
 */
export async function editNote(ctx: Pick<ModCtx, 'app' | 'vault'>, absolutePath: string, edit: (text: string) => string): Promise<void> {
	const { activeTab: tab, editorView: view } = ctx.app.editorStore;
	// A folder setting with an edge slash puts `//` in app paths.
	const normalized = (path: string) => path.replace(/\/{2,}/g, '/');
	if (tab && normalized(tab.path) === normalized(absolutePath) && view?.dom.isConnected) {
		const text = view.state.doc.toString();
		// Compare the text too: an editor that is not showing this note yet must not take the edit,
		// it would land in the active tab. No await from here to the dispatch keeps the check valid.
		if (text === tab.content) {
			const next = edit(text);
			if (next !== text) view.dispatch({ changes: changedRange(text, next) });
			return;
		}
	}
	const path = toVaultPath(ctx.app.vaultStore.path, absolutePath);
	const text = await ctx.vault.read(path);
	const next = edit(text);
	if (next !== text) await ctx.vault.write(path, next);
}

/** Appends `line` at the end of the daily note of `now`. Rejects when the note does not exist: creating it is the caller's choice. */
export async function appendToDailyNote(ctx: Pick<ModCtx, 'app' | 'vault'>, line: string, now: Date = new Date()): Promise<void> {
	const absolutePath = ctx.app.dailyNotePath(now);
	if (!(await ctx.vault.exists(toVaultPath(ctx.app.vaultStore.path, absolutePath)))) {
		throw new Error(`No daily note for ${localDate(now)}`);
	}
	await editNote(ctx, absolutePath, (text) => appendLines(text, [line]));
}
