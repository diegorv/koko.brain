import { toVaultPath } from '../paths/index';
import type { KbPage } from '../unstable/index';
import { AmbiguousTargetError, RefusedTargetError } from './ambiguous-target';
import { noteResolver } from './resolver';

/** `work/Hub.md#Notes` -> `work/Hub.md`: the note a target names, without its `#heading` */
const notePart = (target: string): string => target.split('#')[0]!;

const baseName = (path: string): string => path.split('/').pop()!.replace(/\.md$/i, '').toLowerCase();

/**
 * Throws AmbiguousTargetError when the host could resolve `target` to a note other than the one meant: unless it is
 * the exact path of an indexed note inside a folder, the host may fall back to its basename, and a root filename is
 * always a basename lookup. `targets` are the vault paths of every indexed note.
 */
export function refuseAmbiguousTarget(target: string, targets: string[]): void {
	const note = notePart(target);
	const exactPath = note.includes('/') && targets.includes(note);
	if (!exactPath && targets.filter((path) => baseName(path) === baseName(note)).length > 1) {
		throw new AmbiguousTargetError(`Relationship target "${target}" is ambiguous. Choose a path-qualified note or rename the root note.`);
	}
}

/**
 * The link target for typed text (`work/Hub`, `[[work/Hub.md#Notes|Work]]`), empty for blank text. When it names
 * an indexed note, extension and case aside, that note's exact vault path is used and any `#heading` kept: the host
 * resolves an extensionless path by basename, which can be another note. Other text stays as typed. Throws
 * AmbiguousTargetError as `refuseAmbiguousTarget` does, and RefusedTargetError when the host would resolve the target
 * to `exclude` (a note's file path). `pages` must be the whole index, as the host links against it.
 */
export function resolveRelationshipInput(text: string, pages: KbPage[], vaultRoot: string, exclude?: string): string {
	const typed = (text.trim().replace(/^\[\[|\]\]$/g, '').split('|')[0] ?? '').trim();
	if (!typed) return '';
	const targets = pages.map((page) => toVaultPath(vaultRoot, page.file.path));
	const note = notePart(typed).replace(/\.md$/i, '').toLowerCase();
	const exact = targets.find((path) => path.replace(/\.md$/i, '').toLowerCase() === note);
	const target = exact ? `${exact}${typed.slice(notePart(typed).length)}` : typed;
	refuseAmbiguousTarget(target, targets);
	if (exclude !== undefined && noteResolver(pages, vaultRoot).resolve(target)?.file.path === exclude) {
		throw new RefusedTargetError(`Cannot link "${toVaultPath(vaultRoot, exclude)}" to itself. Choose another note.`);
	}
	return target;
}
