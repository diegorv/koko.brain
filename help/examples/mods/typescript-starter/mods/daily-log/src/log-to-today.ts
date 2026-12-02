import { localTime } from '@kokobrain/mod-core/dates';
import { appendToDailyNote } from '@kokobrain/mod-core/notes';
import type { ModCtx } from '@kokobrain/mod-core/unstable';
import type { ModRunV1 } from '@kokobrain/mod-core/contract';

/** Appends "- HH:mm text" to the end of today's daily note, opening it first and creating it when missing. */
export async function logToToday(ctx: ModCtx, input: string, run: ModRunV1): Promise<void> {
	const text = input.trim();
	if (!text) return;
	const now = new Date();
	// Open, through the editor: works even when the tab has unsaved edits,
	// which ctx.vault.write refuses. Autosave persists it.
	await ctx.app.openOrCreateDailyNote();
	if (run.signal.aborted) return;
	await appendToDailyNote(ctx, `- ${localTime(now)} ${text}`, now);
	ctx.notify('Logged');
}
