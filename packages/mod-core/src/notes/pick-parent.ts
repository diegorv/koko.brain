import type { ModRunV1 } from '../contract/mod-api.v1';

import { toVaultPath } from '../paths/index';
import type { KbPage, ModCtx } from '../unstable/index';
import { AmbiguousTargetError } from './ambiguous-target';
import { resolveRelationshipInput } from './relationship-input';

const MANUAL = 'manual';

/**
 * Picks a parent target, empty to keep existing parents, or null to skip the note. `exclude` (a note's file
 * path) is left out of the offered items but still counts when checking a root filename for ambiguity; typed
 * by hand, it is refused.
 */
export async function pickParent(ctx: ModCtx, pages: KbPage[], title: string, run: ModRunV1, exclude?: string): Promise<string | null> {
	const items = [
		{ id: 'keep', title: 'Keep current parent', description: 'Leave existing parent links unchanged', target: '' },
		{ id: MANUAL, title: 'Enter parent manually', description: 'Type a note name or wikilink', target: '' },
		...pages.map((page) => {
			const path = toVaultPath(ctx.app.vaultStore.path, page.file.path);
			return { id: `note:${path}`, title: page.file.basename, description: path, target: path };
		}),
	];
	const hidden = exclude === undefined ? undefined : `note:${toVaultPath(ctx.app.vaultStore.path, exclude)}`;
	const selected = await run.ui.pick({ title, placeholder: 'Search parent notes...', items: items.filter((item) => item.id !== hidden) });
	if (selected === null) return null;
	if (selected.id !== MANUAL) {
		// The host cannot disambiguate a root filename from a nested note with that filename.
		if (selected.target && !selected.target.includes('/') && items.some((item) =>
			item.id !== selected.id && item.target.split('/').pop()?.toLowerCase() === selected.target.toLowerCase())) {
			throw new AmbiguousTargetError(`Cannot select root note "${selected.target}": another note has the same filename. Rename it or choose another parent.`);
		}
		return selected.target;
	}
	const name = await run.ui.prompt({ title, label: '_belongs_to', placeholder: 'Parent note name, empty to keep it as it is' });
	return name === null ? null : resolveRelationshipInput(name, pages, ctx.app.vaultStore.path, exclude);
}
