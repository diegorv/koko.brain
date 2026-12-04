// Pure operations on a note's text and lines.

/** `text` with `lines` on their own lines at the end. Insert-only: what the note ends with stays as it is. */
export function appendLines(text: string, lines: string[]): string {
	if (lines.length === 0) return text;
	return `${text}${text === '' || text.endsWith('\n') ? '' : '\n'}${lines.join('\n')}\n`;
}

/** A section's heading line and the line where it ends (exclusive) */
export interface Section {
	start: number;
	end: number;
}

/** The first section whose heading line matches `heading`. It ends at the next heading of any level or a `---` line. */
export function findSection(lines: string[], heading: RegExp): Section | null {
	const start = lines.findIndex((line) => heading.test(line));
	if (start < 0) return null;
	const next = lines.findIndex((line, i) => i > start && /^(#{1,6}\s|---\s*$)/.test(line));
	return { start, end: next < 0 ? lines.length : next };
}

/**
 * `lines` with `add` after the section's last non-blank line and one blank line before what follows. An empty
 * section is filled right under its heading; pass a leading `''` in `add` to keep a blank line there.
 */
export function insertInSection(lines: string[], section: Section, add: string[]): string[] {
	let at = section.end;
	while (at > section.start + 1 && lines[at - 1]?.trim() === '') at--;
	return [...lines.slice(0, at), ...add, '', ...lines.slice(section.end)];
}

/** An open task line's parts */
export interface OpenTask {
	/** Indent and list marker, with the space after it */
	prefix: string;
	/** The checkbox character: `' '` or `'/'` (in progress) */
	mark: string;
	/** The trimmed task text */
	text: string;
}

// The same list markers as the index's task parsers. `[>]` is the forwarded mark, which the index reads as completed.
// The text must end on a non-space, so `\s*` can only start right after one. With `(\S.*?)\s*$` the lazy text
// stops at every space of a run inside the text and `\s*` rescans the rest of that run, which is quadratic.
const OPEN_TASK = /^(\s*(?:[-*+]|\d+\.) )\[([ /])\]\s+(\S(?:.*\S)?)\s*$/;

/** The parts of a line that is an open task with text, else null */
export function parseOpenTask(line: string): OpenTask | null {
	const match = OPEN_TASK.exec(line);
	return match ? { prefix: match[1] ?? '', mark: match[2] ?? '', text: match[3] ?? '' } : null;
}

/** An open task line marked `[>]`, otherwise unchanged; any other line comes back as it is */
export function forwardTask(line: string): string {
	return parseOpenTask(line) ? line.replace(/\[[ /]\]/, '[>]') : line;
}
