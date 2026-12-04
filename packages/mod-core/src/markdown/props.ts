import { linkTarget, wikilink } from './links';
import type { NoteResolver } from '../notes/resolver';
import type { Property } from '../unstable/index';

/**
 * `props` with `key` set. An existing key stays where it is, so a write does not reorder the frontmatter;
 * alias keys need no handling because the writer canonicalizes them when it parses the note.
 */
export function setProp(props: Property[], key: string, value: Property['value'], type: Property['type']): Property[] {
	const entry: Property = { key, value, type };
	if (!props.some((p) => p.key === key)) return [...props, entry];
	return props.map((p) => (p.key === key ? entry : p));
}

const PARENT_KEY = '_belongs_to';

function parentTarget(name: string): string {
	return (name.trim().replace(/^\[\[|\]\]$/g, '').split('|')[0] ?? '').trim();
}

/** Adds a parent, retaining selected filenames so the host resolves the exact note rather than its basename. */
export function addPickedParent(props: Property[], name: string): Property[] {
	const target = parentTarget(name);
	if (!target) return props;
	const current = props.find((p) => p.key === PARENT_KEY)?.value ?? [];
	const parents = (Array.isArray(current) ? current : [String(current)]).filter((value) => value !== '');
	// A target without `.md` matches a link with or without it; a `.md` filename matches only links that keep the
	// extension, as an extensionless link may resolve to another note with that name.
	const compareTarget = /\.md$/i.test(target) ? parentTarget : linkTarget;
	if (parents.some((value) => compareTarget(value).toLowerCase() === target.toLowerCase())) return props;
	const link = wikilink(target);
	return parents.length === 0 ? setProp(props, PARENT_KEY, link, 'text') : setProp(props, PARENT_KEY, [...parents, link], 'list');
}

/**
 * `addPickedParent`, except that `props` stay as they are when an existing parent link, such as an extensionless
 * `[[work/Hub]]`, resolves on the host to the same indexed note as `target`.
 */
export function addResolvedParent(props: Property[], target: string, resolver: NoteResolver): Property[] {
	const note = resolver.resolve(target);
	const current = props.find((p) => p.key === PARENT_KEY)?.value;
	const links = Array.isArray(current) ? current : [current];
	if (note && links.some((link) => resolver.resolve(link) === note)) return props;
	return addPickedParent(props, target);
}

/** Adds a secondary relation without collapsing path-qualified note identities. */
export function addRelatedLink(props: Property[], name: string): Property[] {
	const target = parentTarget(name);
	if (!target) return props;
	const key = '_related_to';
	const property = props.find((p) => p.key === key);
	const current = property ? property.value : [];
	if (typeof current !== 'string' && !(Array.isArray(current) && current.every((value) => typeof value === 'string'))) {
		throw new Error('_related_to must be text or a list of text');
	}
	const links = Array.isArray(current) ? current : current === '' ? [] : [current];
	if (links.some((value) => parentTarget(value).toLowerCase() === target.toLowerCase())) return props;
	const link = wikilink(target);
	return links.length === 0 ? setProp(props, key, link, 'text') : setProp(props, key, [...links, link], 'list');
}
