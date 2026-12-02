/**
 * Vault mods API, contract version 1: what a mod's `main.js` default export
 * implements and the `ctx` its `onload` receives. Hand-written so it
 * constrains the host instead of following it; the host builds `ctx`
 * against these interfaces.
 *
 * Rules for editing this file:
 * - Members are function-typed properties, never method signatures: methods
 *   are checked bivariantly, so a parameter made required or a narrowed union
 *   would still satisfy the interface.
 * - It imports nothing. In particular not `#lib/types/`, `#lib/features/` or
 *   generated IPC bindings, whose changes must not reach mods.
 * - It is a `.ts` file, not a `.d.ts`: `skipLibCheck` would skip type errors
 *   inside a declaration file.
 * - Compatibility: a new `ModContextV1` member is additive; removing or
 *   changing a member is a major change that bumps `apiVersion`. An added
 *   optional parameter, and an added trailing argument to a callback the
 *   host calls, are additive too and need no `apiVersion` bump.
 *   the host's `src/tests/lib/plugins/mods/mod-api-contract.test.ts` freezes the surface.
 */

/** The mod's identity, from its manifest */
export interface ModInfoV1 {
	/** Manifest id, equal to the mod's folder name */
	id: string;
	/** Manifest display name */
	name: string;
	/** Manifest version string */
	version: string;
	/** Vault-relative folder of the mod, e.g. `_system/mods/hello` */
	dir: string;
}

/** Toast style for `ctx.notify` */
export type ModNotifyKindV1 = 'info' | 'success' | 'warning' | 'error';

/** Options for `ctx.notify` */
export interface ModNotifyOptionsV1 {
	/** Toast style; `'info'` when omitted */
	kind?: ModNotifyKindV1;
}

/** One line of text an action asks for before it runs */
export interface ModActionInputV1 {
	/** Placeholder of the text field */
	placeholder?: string;
}

/**
 * What a running action receives as its second argument. The picker shows the
 * run: its progress bar, its log, and Stop.
 */
export interface ModRunV1 {
	/** Clicked menu target; absent from rail and palette invocations. */
	target?: {
		/** Surface the action was selected from */
		on: 'note' | 'folder';
		/** Vault-relative path; an empty string is the vault root */
		path: string;
	};
	/**
	 * Aborted on Stop, when the mod unloads (mods switched off, the mod switched
	 * off or deleted) and when the vault closes; not when the mod reloads after a
	 * save, which waits for its runs to end. Check `signal.aborted` between steps
	 * or pass it to `fetch`: a synchronous loop cannot be stopped.
	 */
	signal: AbortSignal;
	/** Adds a line to the run's log; the run view keeps the last 500 */
	log: (text: string) => void;
	/** Sets the progress bar to `done` of `total`, with an optional label */
	progress: (done: number, total: number, label?: string) => void;
	/**
	 * The dialogs of this run, with the same methods as `ctx.ui`. Use it in
	 * actions, and `ctx.ui` outside them.
	 *
	 * When `signal` aborts (Stop or unload), the run's open and queued dialogs
	 * close and their promises reject with a `DOMException` named `AbortError`,
	 * so the action stops at its next `await`; later calls reject with it at once.
	 * `loading`'s task signal also aborts then, and its promise rejects without
	 * waiting for the task, whose JavaScript may still be running. The user
	 * cancelling a dialog still resolves `undefined` / `false` / `null`.
	 */
	ui: ModUiV1;
}

/**
 * An action a mod adds with `ctx.addAction`; its rail buttons list it in their
 * picker. An action has one live run at a time: starting it again while it runs
 * opens the live run instead of starting another.
 */
export interface ModActionV1 {
	/** Unique within the mod */
	id: string;
	/** Picker row title, also named in the error toast when `run` fails */
	title: string;
	/** Picker row subtitle */
	description?: string;
	/** When set, picking the action shows a text field; Enter runs it with the text, Escape cancels */
	input?: ModActionInputV1;
	/**
	 * Runs the action with the typed text (`''` without `input`) and its run;
	 * may be async. A throw or rejection ends the run failed and shows an error
	 * toast, unless the run's signal was aborted first.
	 */
	run: (input: string, run: ModRunV1) => unknown;
}

/**
 * A rail button a mod adds with `ctx.addRailButton`; a click opens a picker of
 * its actions, or, when it resolves to one action, runs it (or opens its text field)
 */
export interface ModRailButtonV1 {
	/** Unique within the mod */
	id: string;
	/** Button tooltip and picker title */
	title: string;
	/** Icon ref, `pack:name` (e.g. `lucide:sparkles`) or a bare lucide name */
	icon: string;
	/** Action ids the picker lists, in this order; every action of the mod when omitted. Unknown ids are skipped */
	actions?: string[];
}

/** A direct child of a folder, as `ctx.vault.list` returns it */
export interface ModVaultEntryV1 {
	/** File or folder name, e.g. `Idea.md` */
	name: string;
	/** Vault-relative path, e.g. `Ideas/Idea.md` */
	path: string;
	/** Whether the entry is a folder */
	isFolder: boolean;
}

/** One frontmatter property, as `ctx.vault.updateFrontmatter` hands them to `mutate` */
export interface ModPropertyV1 {
	/** The YAML key, e.g. `status` */
	key: string;
	/** The parsed value; a `list` property holds a `string[]` */
	value: string | number | boolean | string[];
	/** The value's type, detected from the YAML on read and used to write it back */
	type: 'text' | 'list' | 'number' | 'date' | 'boolean';
}

/**
 * Vault file access for a mod. Every path is vault-relative (`Ideas/Idea.md`):
 * a path that is empty, starts with `/`, or has an empty, `.` or `..` segment
 * rejects with `Invalid vault path "<path>"`. File system errors reject as they come.
 */
export interface ModVaultV1 {
	/** Resolves to the file's text */
	read: (path: string) => Promise<string>;
	/** Resolves to whether a file or folder exists at `path` */
	exists: (path: string) => Promise<boolean>;
	/** Resolves to the folder's direct children (no recursion, dot entries left out); `''` lists the vault root */
	list: (folder: string) => Promise<ModVaultEntryV1[]>;
	/**
	 * Creates a new file at exactly `path`, creating missing parent folders, and
	 * resolves to `path`. Rejects with `"<path>" already exists; use write` when
	 * something is already there; never renames.
	 */
	create: (path: string, content: string) => Promise<string>;
	/**
	 * Overwrites an existing file; an open tab shows the new content. Rejects
	 * with `"<path>" does not exist; use create` for a missing file, and with
	 * `"<path>" has unsaved changes in an open tab` instead of losing the user's edits.
	 */
	write: (path: string, content: string) => Promise<void>;
	/**
	 * Rewrites the frontmatter of the Markdown note at `path` (`.md`, `.markdown`)
	 * and leaves its body as it is. Any other file rejects with
	 * `Mod "<id>": vault.updateFrontmatter needs a Markdown note`, nothing written;
	 * a missing note rejects with the read error.
	 *
	 * `mutate` gets the current properties in file order and returns the new full
	 * list. It must be pure: it can run twice.
	 *
	 * Nothing is written when the rebuilt note equals the file byte for byte. The
	 * first write may normalize the YAML (a block list becomes a flow list), so
	 * returning the same array does not promise that nothing is written.
	 *
	 * An open tab keeps its unsaved body edits and is saved at once; unlike
	 * `write`, a dirty tab is not refused. A tab whose path holds `//` (a daily
	 * note under a folder setting ending in `/`) is not found, as with `write`.
	 *
	 * A refused or failed write rejects with an `Error` whose `name` is
	 * `FrontmatterWriteError` and whose
	 * `reason` is one of `unparseable`, `nested`, `comments`, `duplicate-keys`,
	 * `alias-collision`, `anchors` (lossy frontmatter, nothing written),
	 * `save-failed` (the editor already showed a toast; show no other),
	 * `vault-changed` or `missing`. `writeFailureText(err)` from
	 * `@kokobrain/mod-core/errors` turns it into text for the user.
	 *
	 * Concurrent calls on one note race and the last write wins: call it one note
	 * at a time. It is a save, so it fires `onNoteSaved`, the mod's own included
	 * unless it subscribed with `ignoreOwnWrites`: a callback that writes the
	 * note it was told about can loop.
	 */
	updateFrontmatter: (path: string, mutate: (props: ModPropertyV1[]) => ModPropertyV1[]) => Promise<void>;
	/** Renames a file or folder within its parent; newName is one name, including any extension. Resolves to the new relative path. */
	rename: (path: string, newName: string) => Promise<string>;
	/** Moves a file or folder into targetFolder ('' for the vault root). Resolves to its relative path, unchanged if already there. */
	move: (path: string, targetFolder: string) => Promise<string>;
	/** Moves a file or folder to Trash, detecting folders and cleaning up their children automatically. */
	delete: (path: string) => Promise<void>;
}

/** The app's workspace, for a mod */
export interface ModWorkspaceV1 {
	/** Opens the note at a vault-relative path in the editor, or switches to its tab; rejects when the note does not exist */
	openNote: (path: string) => Promise<void>;
}

/** Options for `ctx.ui.alert` */
export interface ModAlertOptionsV1 {
	/** Dialog title */
	title: string;
	/** Text under the title */
	message?: string;
	/** Dialog style; `'info'` when omitted */
	kind?: ModNotifyKindV1;
}

/** Options for `ctx.ui.confirm` */
export interface ModConfirmOptionsV1 {
	/** Dialog title */
	title: string;
	/** Text under the title */
	message?: string;
	/** Label of the confirm button; `'OK'` when omitted */
	confirmLabel?: string;
	/** Label of the cancel button; `'Cancel'` when omitted */
	cancelLabel?: string;
	/** Styles the confirm button as destructive */
	destructive?: boolean;
}

/** Options for `ctx.ui.prompt` */
export interface ModPromptOptionsV1 {
	/** Dialog title */
	title: string;
	/** Text under the title */
	message?: string;
	/** Label above the field */
	label?: string;
	/** Placeholder of the field */
	placeholder?: string;
	/** Initial text of the field; `''` when omitted */
	value?: string;
	/** A multi-line field: Cmd+Enter submits, Enter adds a line */
	multiline?: boolean;
}

/** Options for `ctx.ui.loading` */
export interface ModLoadingOptionsV1 {
	/** Adds a Cancel button that aborts the task's signal */
	cancellable?: boolean;
}

/**
 * The app's dialogs, in its theme, with the mod's name as a caption. One
 * shows at a time; a second call waits until the first is closed. When the mod
 * unloads, its dialogs close as cancelled. Each rejects with
 * `Mod "<id>": ...` on bad arguments and `Mod "<id>" is unloaded` after unload.
 * `ctx.ui` dialogs belong to the mod, not to a run, and do not close on Stop;
 * an action uses `run.ui`.
 */
export interface ModUiV1 {
	/** Shows a message; resolves when it is dismissed */
	alert: (options: ModAlertOptionsV1) => Promise<void>;
	/** Asks yes or no; resolves `true` on confirm (Enter), `false` on cancel (Esc) */
	confirm: (options: ModConfirmOptionsV1) => Promise<boolean>;
	/** Asks for text; resolves to it, or to `null` when cancelled */
	prompt: (options: ModPromptOptionsV1) => Promise<string | null>;
	/** Fuzzy-selects an item; returns the original object, or null on cancel. Duplicate ids reject. */
	pick: <T extends { id: string; title: string; description?: string }>(options: {
		/** Dialog title */
		title: string;
		/** Search field hint; defaults to "Search items..." */
		placeholder?: string;
		/** Items with unique ids; all are searchable, with at most 100 matches rendered */
		items: T[];
	}) => Promise<T | null>;
	/**
	 * Runs `task(signal)` at once while a dialog that cannot be dismissed shows
	 * `label` and a spinner, and resolves or rejects with the task. The signal
	 * aborts on Cancel (with `cancellable`) and when the mod unloads.
	 */
	loading: <T>(label: string, task: (signal: AbortSignal) => T | Promise<T>, options?: ModLoadingOptionsV1) => Promise<T>;
}

/**
 * The theme's Global colors, the mod color contract. Each key is a CSS
 * variable on the document (`cardForeground` is `--card-foreground`), which a
 * mod's DOM can use directly; the values here are the resolved ones, in the
 * color syntax the theme uses (`#rrggbb`, `oklch(...)`).
 */
export interface ModThemeColorsV1 {
	/** `--background` */
	background: string;
	/** `--foreground` */
	foreground: string;
	/** `--card` */
	card: string;
	/** `--card-foreground` */
	cardForeground: string;
	/** `--popover` */
	popover: string;
	/** `--popover-foreground` */
	popoverForeground: string;
	/** `--primary` */
	primary: string;
	/** `--primary-foreground` */
	primaryForeground: string;
	/** `--secondary` */
	secondary: string;
	/** `--secondary-foreground` */
	secondaryForeground: string;
	/** `--muted` */
	muted: string;
	/** `--muted-foreground` */
	mutedForeground: string;
	/** `--accent` */
	accent: string;
	/** `--accent-foreground` */
	accentForeground: string;
	/** `--destructive` */
	destructive: string;
	/** `--destructive-foreground` */
	destructiveForeground: string;
	/** `--border` */
	border: string;
	/** `--input` */
	input: string;
	/** `--ring` */
	ring: string;
	/** `--divider` */
	divider: string;
}

/** The applied theme, as `ctx.theme` reports it */
export interface ModThemeStateV1 {
	/** Whether the applied theme is light or dark */
	mode: 'light' | 'dark';
	/** The contract colors, resolved */
	colors: ModThemeColorsV1;
}

/** The app's theme, for a mod that builds its own UI */
export interface ModThemeV1 {
	/** The applied theme, read when accessed */
	readonly current: ModThemeStateV1;
	/**
	 * Calls `callback` with the new theme after every theme change. Returns a
	 * disposer; it is also removed at unload. A throwing callback goes to the
	 * debug log.
	 */
	onChange: (callback: (theme: ModThemeStateV1) => void) => () => void;
}

/**
 * How `ctx.loadData` rejects when `data.json` is not valid JSON. The file was
 * moved aside first, byte for byte, so the next `loadData` resolves to `null`
 * and a later `saveData` cannot overwrite the only copy.
 */
export interface ModDataCorruptErrorV1 extends Error {
	/** Tells this failure from a file system one, which leaves `data.json` in place */
	name: 'ModDataCorruptError';
	/** Vault-relative path of the kept copy, `.kokobrain/mods/<id>/data.corrupt-<timestamp>.json` */
	corruptPath: string;
}

/**
 * Read-only matching with the filter expressions of views and Auto Organize
 * rules. The expression language is the app's and evolves with it: this
 * promises the function shapes and the rules below, not every function name.
 * Paths in and out are vault-relative, but inside an expression `file.path`
 * and `file.folder` are absolute: write `file.inFolder("Ideas")`, not
 * `file.path == "Ideas/A.md"`. Both reject `Mod "<id>": query.<op>: ...`
 * when the expression is empty, does not parse or calls an unknown function,
 * and before the vault's notes are indexed (retry later). An error while
 * evaluating it on one note (an unknown method, a method on a missing
 * property) counts as no match for that note. Results follow the app's
 * index, which lags a write in file times and sizes and after a move.
 */
export interface ModQueryV1 {
	/** Resolves to whether the indexed note at `path` matches `expression`. Also rejects `Invalid vault path "<path>"`, and `"<path>" is not an indexed note` when the index has no record for it (a non-Markdown file, a missing file, a note just moved) */
	matches: (expression: string, path: string) => Promise<boolean>;
	/** Resolves to the sorted paths of the notes matching `expression`, listed like an inline collection block: no system-folder note, `.view` or type definition, and no archived note unless the expression cites `archived` */
	notes: (expression: string) => Promise<string[]>;
}

/** A rename or move the app made */
export interface ModNoteMovedV1 {
	/** Vault-relative path the file or folder left */
	from: string;
	/** Vault-relative path it landed on */
	to: string;
}

/** A note the app created */
export interface ModNoteCreatedV1 {
	/** Vault-relative path of the new note */
	path: string;
}

/** What a mod's `onload` receives. Every function throws once the mod is unloaded or the vault changed. */
export interface ModContextV1 {
	/** Contract version, `1` */
	apiVersion: 1;
	/** The mod's identity */
	mod: ModInfoV1;
	/** Aborted when the mod unloads */
	signal: AbortSignal;
	/** Adds a cleanup that runs at unload, after `onunload`, in reverse order of registration */
	register: (dispose: () => void) => void;
	/** Shows a toast prefixed with the mod's name */
	notify: (message: string, options?: ModNotifyOptionsV1) => void;
	/** Writes to the debug log under the `MOD:<id>` tag */
	log: (...args: unknown[]) => void;
	/** Adds an action; throws on a duplicate id. Returns a disposer; it is also removed at unload */
	addAction: (action: ModActionV1) => () => void;
	/**
	 * Adds a rail button; throws on a duplicate id. Returns a disposer; it is also
	 * removed at unload. Clicking it for an action that is running opens that live
	 * run instead of starting another.
	 */
	addRailButton: (button: ModRailButtonV1) => () => void;
	/**
	 * Tracks `read` and calls `onChange` only when its value changes by Object.is,
	 * not at subscription. Both failures go to the mod's debug log. The handler
	 * is untracked. Returns a disposer; it is also removed at unload.
	 */
	watch: <T>(read: () => T, onChange: (value: T) => void) => () => void;
	/**
	 * In a later timer, after the synchronous save observers, reports a saved
	 * note's vault-relative path and the text that was saved. Callback failures
	 * go to the mod's debug log. Returns a disposer; unload also unsubscribes and
	 * cancels pending callbacks.
	 *
	 * `content` is a snapshot: by the time the callback runs, a later save may
	 * have replaced it. Read `content` to decide; to write, read the note again
	 * right before writing. On an app older than `content` and
	 * `ignoreOwnWrites`, `content` is `undefined` and the option is ignored
	 * (`minAppVersion` is not enforced), so check `typeof content === 'string'`.
	 *
	 * With `ignoreOwnWrites: true`, saves caused by this mod's own
	 * `ctx.vault.write` and `ctx.vault.updateFrontmatter` are not reported; while
	 * an `updateFrontmatter` call is in flight, any save of that note is skipped,
	 * an editor save included. Edits through `ctx.app` or the editor are saves like any other, including
	 * `editNote` on the open tab, which saves through autosave; `editNote` on
	 * disk goes through `ctx.vault.write` and is skipped. The option filters
	 * only this mod's writes: another mod's write, or an Auto Organize rule
	 * running this mod's action, can still start a loop. Without the option a
	 * callback that writes again with `ctx.vault.write` can loop; either way,
	 * switching off the mod in Labs stops it.
	 */
	onNoteSaved: (
		callback: (path: string, content: string) => void,
		options?: { ignoreOwnWrites?: boolean },
	) => () => void;
	/**
	 * In a later timer, reports a file or folder the app renamed or moved, with
	 * vault-relative paths: from the file explorer, drag and drop, Auto Organize,
	 * or `ctx.vault.rename` and `ctx.vault.move` of any mod, this one included.
	 * Callback failures go to the mod's debug log. Returns a disposer; unload
	 * also unsubscribes and cancels pending callbacks.
	 *
	 * It runs once the move is complete: links in other notes are already
	 * rewritten and the file tree already uses `to`. `ctx.query` may not see the
	 * note at `to` until the app's index refreshes, a few seconds later.
	 *
	 * A folder is reported once, for the folder: every path under `from + '/'`
	 * is now under `to + '/'`. Not called for deletes, for moves made outside
	 * the app (Finder, git, sync), or for a Trash restore.
	 *
	 * A callback that renames or moves again can loop; switching off the mod in
	 * Labs stops it.
	 */
	onNoteMoved: (callback: (event: ModNoteMovedV1) => void) => () => void;
	/**
	 * In a later timer, reports a note made by one of the app's note creators
	 * (the file explorer, the command palette, a wikilink, the quick switcher,
	 * periodic notes and templates), with its vault-relative path. Callback
	 * failures go to the mod's debug log. Returns a disposer; unload also
	 * unsubscribes and cancels pending callbacks.
	 *
	 * It runs once the creator is done, including opening the note's tab when
	 * the creator opens one, so a write from the callback reaches the open tab
	 * and is not lost to its autosave.
	 *
	 * Not reported, because they reach mods through `onNoteSaved`: Quick Capture
	 * captures, deep links, a folder note made by the icon picker, and an empty
	 * template file. Not called for notes created outside the app (Finder, git,
	 * sync), for a Trash restore, or for `ctx.vault.create` of a mod; that write
	 * fires `onNoteSaved` where the app notifies for it.
	 *
	 * Writing to the new note from the callback is a save, so it fires
	 * `onNoteSaved`; subscribe there with `ignoreOwnWrites` to skip this mod's
	 * own write.
	 */
	onNoteCreated: (callback: (event: ModNoteCreatedV1) => void) => () => void;
	/** Reads and writes vault files by vault-relative path */
	vault: ModVaultV1;
	/** Read-only queries over the vault's notes */
	query: ModQueryV1;
	/** Opens notes */
	workspace: ModWorkspaceV1;
	/** The app's alert, confirm, prompt and loading dialogs */
	ui: ModUiV1;
	/** The theme's colors */
	theme: ModThemeV1;
	/**
	 * Resolves to what `saveData` last saved, or to `null` when the file is not
	 * there. Rejects with a `ModDataCorruptErrorV1` when it is not valid UTF-8
	 * JSON, and with an `Error` when it cannot be read or moved aside: `saveData`
	 * then refuses until a later load resolves or reports the file as corrupt, or the mod reloads.
	 */
	loadData: () => Promise<unknown>;
	/**
	 * Saves `data` as `<vault>/.kokobrain/mods/<id>/data.json`, atomically, off the
	 * index, search, file history and Auto Move. Calls land in order, so the last
	 * one wins; `data` is read at the call. Rejects `Mod "<id>": ...` when JSON
	 * cannot represent it or the last load could not read or move the file, and with an `Error` when the
	 * write fails. A mod that never loads replaces whatever the file held.
	 */
	saveData: (data: unknown) => Promise<void>;
}

/** The default export of a mod's `main.js` */
export interface ModV1 {
	/** Called once when the mod loads; may be async */
	onload: (ctx: ModContextV1) => unknown;
	/** Called once when the mod unloads, before the registered cleanups */
	onunload?: () => unknown;
}
