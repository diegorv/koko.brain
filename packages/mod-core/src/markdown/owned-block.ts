import { isSafeWikilinkTarget } from './links';

/**
 * Source text rendered inside a generated block, never at the start of a line: one line, with markup, HTML, wikilinks
 * and embeds inert. Uses CommonMark backslash escapes, whose `\` the host's Live Preview hides; the host shows HTML
 * entities literally. A backslash goes only where markup could start, by the host's rules: `#` starts a tag or closes
 * a heading only after whitespace; `_` between two letters or digits cannot open or close emphasis; `%`, `~` and `=`
 * form markup only in pairs (`%%`, `~~`, `==`); `!` matters only as `![` (inert once `[` is escaped) or `<!`, where
 * `\<!--` would still look like an owned-block marker to `replaceOwnedBlock`. Every `$` is escaped, since a lone one
 * can pair with another `$` elsewhere on the line as inline math. `^` after whitespace would end the line as a hidden
 * block reference (` ^id`), which the host matches on the raw line, so the `\` must sit between the space and `^`.
 */
export function escapeInline(text: string): string {
	return text.replace(/[\r\n\u2028\u2029]+/g, ' ')
		.replace(/[\\`*[\]<$]|(?<=^|\s)[#^]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])|%(?=%)|(?<=%)%|~(?=~)|(?<=~)~|=(?==)|(?<==)=|(?<=<)!/gu, '\\$&');
}

/**
 * A wikilink to a vault path, shown as `label` when given, or the escaped path with the reason it is not linked:
 * the target or label holds a character a wikilink cannot carry, or the target is a root filename that
 * `isAmbiguousRoot` says resolves elsewhere.
 */
export function reportLink(path: string, isAmbiguousRoot: (path: string) => boolean, label?: string): string {
	if (!isSafeWikilinkTarget(path) || (label !== undefined && !isSafeWikilinkTarget(label))) {
		return `${escapeInline(path)} (not linked: unsafe wikilink target)`;
	}
	if (!path.includes('/') && isAmbiguousRoot(path)) return `${escapeInline(path)} (not linked: ambiguous root filename)`;
	return label === undefined ? `[[${path}]]` : `[[${path}|${label}]]`;
}

export interface OwnedMarkers {
	owner: string;
	start: string;
	end: string;
}

/** The marker pair of a block that `owner` (a mod id) regenerates inside a note; `key` names its version and subject. */
export function ownedMarkers(owner: string, key: string): OwnedMarkers {
	return { owner, start: `<!-- ${owner}:generated:start ${key} -->`, end: `<!-- ${owner}:generated:end -->` };
}

/**
 * Replaces the owned block with `block` (a `\n`-joined text from `markers.start` to `markers.end`) and keeps all exterior
 * text byte for byte, in the note's line endings. Throws `refusal` unless the note holds exactly this start and end
 * marker, each on its own line, and no other text that looks like one of this owner's markers.
 */
export function replaceOwnedBlock(text: string, markers: OwnedMarkers, block: string, refusal: string): string {
	const owner = markers.owner.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const found = [...text.matchAll(new RegExp(`^<!-- ${owner}:generated:[^\\r\\n]* -->\\r?$`, 'gm'))];
	if ((text.match(new RegExp(`<!--\\s*${owner}:generated:`, 'g'))?.length ?? 0) !== 2 || found.length !== 2 ||
		found[0]![0].replace(/\r$/, '') !== markers.start || found[1]![0].replace(/\r$/, '') !== markers.end) {
		throw new Error(refusal);
	}
	const eol = text.match(/\r?\n/)?.[0] ?? '\n';
	// The end marker's line ending belongs to the exterior, including its CR byte.
	return text.slice(0, found[0]!.index) + block.replace(/\n/g, eol) + text.slice(found[1]!.index + markers.end.length);
}
