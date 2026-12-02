import { linkNoteTarget } from '../markdown/links';
import { toVaultPath } from '../paths/index';
import type { KbPage } from '../unstable/index';

/** Link lookups over one index snapshot */
export interface NoteResolver {
	/** The page a relationship value or typed target links to, as the host resolves it; undefined when none */
	resolve: (raw: unknown) => KbPage | undefined;
	/**
	 * Every page the host could resolve the link to, in index order, so `resolve` returns the first: the exact path
	 * alone, or all pages sharing the filename or note name it was looked up by. More than one means the result
	 * depends on index order. Empty when nothing matches.
	 */
	candidates: (raw: unknown) => readonly KbPage[];
	/**
	 * Whether a root-level vault path (`Hub.md`) cannot be linked reliably: another page has its filename, and the
	 * host resolves a root filename to whichever comes first in the index. False for a path inside a folder.
	 */
	isAmbiguousRoot: (path: string) => boolean;
}

// The host would look `https://…/page.html` up by its basename; metadata holding a URL is not a note link.
// Only `scheme://` or `mailto:` counts, so a note named `Book:Title` still resolves by name.
const URL_SCHEME = /^(?:[a-z][a-z0-9+.-]*:\/\/|mailto:)/i;

const fileName = (path: string): string => path.split('/').pop() ?? path;

/** The file name without its last extension; a dotfile keeps its name */
function noteName(path: string): string {
	const name = fileName(path);
	const dot = name.lastIndexOf('.');
	return dot > 0 ? name.slice(0, dot) : name;
}

/**
 * Resolves links against `pages` the way the host's `resolveWikilinkCached` does: a target whose filename has an
 * extension takes the exact file (its vault-relative path first, then a path suffix, then the first page with that
 * filename); otherwise, or on a miss, the first page by note name, then by the target's basename. All matching
 * ignores case, a `.view` is never a target, and a URL (`https://`, `mailto:`) resolves to nothing. A `./` or
 * `../` prefix is not interpreted: the target falls back by name as above. An absolute path inside the vault, as
 * index links carry, is made vault-relative first. The lookups are built here, once, so each resolution is constant time.
 *
 * `pages` must be the full index snapshot, as the host resolves against every file: with a filtered list a link,
 * even an index `{ path }` whose page was left out, can resolve to another note, and `isAmbiguousRoot` misses
 * duplicates.
 */
export function noteResolver(pages: KbPage[], vaultRoot: string): NoteResolver {
	const byNoteName = new Map<string, KbPage[]>();
	const byFileName = new Map<string, KbPage[]>();
	const add = (map: Map<string, KbPage[]>, key: string, page: KbPage): void => {
		const same = map.get(key);
		if (same) same.push(page);
		else map.set(key, [page]);
	};
	for (const page of pages) {
		if (/\.view$/i.test(page.file.path)) continue;
		add(byNoteName, noteName(page.file.path).toLowerCase(), page);
		add(byFileName, fileName(page.file.path).toLowerCase(), page);
	}

	const exactFile = (exact: string): readonly KbPage[] => {
		const sameName = byFileName.get(fileName(exact)) ?? [];
		if (!exact.includes('/')) return sameName;
		const vaultPath = `${vaultRoot}/${exact}`.toLowerCase();
		const hit = sameName.find((page) => page.file.path.toLowerCase() === vaultPath);
		return hit ? [hit] : sameName.filter((page) => page.file.path.toLowerCase().endsWith(`/${exact}`));
	};

	const candidates = (raw: unknown): readonly KbPage[] => {
		let target = linkNoteTarget(raw);
		if (target.startsWith(`${vaultRoot}/`)) target = toVaultPath(vaultRoot, target);
		if (!target || URL_SCHEME.test(target)) return [];
		const lower = target.toLowerCase();
		const hit = noteName(target) !== fileName(target) ? exactFile(lower) : [];
		return hit.length ? hit : byNoteName.get(lower) ?? byNoteName.get(noteName(lower)) ?? [];
	};

	const resolve = (raw: unknown): KbPage | undefined => candidates(raw)[0];

	const isAmbiguousRoot = (path: string): boolean => {
		if (path.includes('/')) return false;
		const own = `${vaultRoot}/${path}`.toLowerCase();
		return (byFileName.get(path.toLowerCase()) ?? []).some((page) => page.file.path.toLowerCase() !== own);
	};

	return { resolve, candidates, isAmbiguousRoot };
}
