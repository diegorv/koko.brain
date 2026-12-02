import type { ModRunV1 } from '../contract/mod-api.v1';
import { toVaultPath } from '../paths/index';
import type { KbPage, ModCtx } from '../unstable/index';
import { refuseAmbiguousTarget, resolveRelationshipInput } from './relationship-input';

const MANUAL = 'manual';

/**
 * Picks a relationship target, empty to keep existing links, or null to cancel the note. `exclude` (a note's
 * file path) is left out of the offered items but still counts when checking a target for ambiguity; typed by
 * hand, it is refused.
 */
export async function pickRelationship(ctx: ModCtx, pages: KbPage[], title: string, key: '_related_to' | '_belongs_to', run: ModRunV1, exclude?: string): Promise<string | null> {
	const items = pages.map((page) => {
		const path = toVaultPath(ctx.app.vaultStore.path, page.file.path);
		return { id: `note:${path}`, title: page.file.basename, description: path, target: path };
	});
	const hidden = exclude === undefined ? undefined : `note:${toVaultPath(ctx.app.vaultStore.path, exclude)}`;
	const selected = await run.ui.pick({ title, placeholder: `Search ${key} notes...`, items: [
		{ id: 'keep', title: 'Keep current relationships', description: `Leave ${key} unchanged`, target: '' },
		{ id: MANUAL, title: 'Enter relationship manually', description: 'Type a note path or wikilink', target: '' },
		...items.filter((item) => item.id !== hidden),
	] });
	if (selected === null) return null;
	if (selected.id !== MANUAL) {
		refuseAmbiguousTarget(selected.target, items.map((item) => item.target));
		return selected.target;
	}
	const name = await run.ui.prompt({ title, label: key, placeholder: 'Note path or wikilink' });
	if (name === null) return null;
	return resolveRelationshipInput(name, pages, ctx.app.vaultStore.path, exclude);
}
