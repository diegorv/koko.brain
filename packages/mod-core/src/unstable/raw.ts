// The ctx a mod receives: the stable contract plus raw app access. RawApp and RawKb are hand-written and list
// only what mods use, because importing the app's types pulls its whole graph. They have no compatibility
// promise (src/lib/plugins/mods/mod-app.service.ts in the brain repo): when the app changes, fix them here
// and tsc points at the callers.

import type { ModPropertyV1 } from '../contract/mod-api.v1';

/** One frontmatter property, as `updateNoteFrontmatter` hands them to `mutate`; the stable writer's shape */
export type Property = ModPropertyV1;

/** An open tab of the editor */
export interface EditorTab {
	/** Absolute path */
	path: string;
	name: string;
	/** Current text, which may hold unsaved edits */
	content: string;
	/** Last saved text; a tab is dirty when it differs from `content` */
	savedContent: string;
	/** `undefined` means Markdown */
	fileType?: string;
}

/** The CodeMirror view, only the members mods touch */
export interface RawEditorView {
	dom: { isConnected: boolean };
	state: {
		doc: { toString: () => string };
		replaceSelection: (text: string) => unknown;
	};
	dispatch: (spec: unknown) => void;
	focus: () => void;
}

/** A person from the app's 1:1 picker */
export interface OneOnOnePerson {
	name: string;
	/** Absolute path of the person's note */
	path: string;
}

/** The members of `ctx.app` mods use */
export interface RawApp {
	/** Folder settings used by the app's person picker */
	settingsStore: {
		/** Vault-relative work and personal people folders */
		readonly oneOnOne: { peopleFolder: string; workPeopleFolder: string };
	};
	/** Live mod commands, including actions not exposed in the palette */
	modCommandsStore: {
		/** Look up rows at invocation time; reload replaces their callbacks */
		readonly list: readonly { id: string; label: string; run: () => void; palette: boolean }[];
	};
	editorStore: {
		readonly tabs: EditorTab[];
		readonly activeTab: EditorTab | null;
		readonly editorView: RawEditorView | null;
	};
	vaultStore: {
		/** Absolute vault path; never null while a mod runs, because a mod lives inside an open vault */
		readonly path: string;
		requestPromptIndexRefresh: () => void;
	};
	openFileInEditor: (absolutePath: string) => Promise<void>;
	/** Creates a note of a type and resolves to its absolute path */
	createTypedNote: (options: { typeName: string; title: string }) => Promise<string>;
	createOneOnOneNote: (personName: string) => Promise<void>;
	/** Resolves when the picker opens, not when a person is picked */
	openOneOnOnePicker: (onSelect?: (person: OneOnOnePerson) => void | Promise<void>) => Promise<void>;
	/** Absolute path of a day's daily note, today by default; the note may not exist */
	dailyNotePath: (date?: Date) => string;
	/** Opens today's daily note, creating it from its template when missing */
	openOrCreateDailyNote: () => Promise<void>;
	/** `mutate` must be pure: it runs a second time when a tab opens during the read. Resolves to the written text */
	updateNoteFrontmatter: (absolutePath: string, mutate: (props: Property[]) => Property[]) => Promise<string>;
	typeDefinitionsStore: {
		getTypeMetadata: (name: string) => { name: string } | undefined;
		readonly typeMetadataMap: ReadonlyMap<string, { name: string }>;
		/** By the types' `_order` */
		readonly sortedTypes: { name: string }[];
	};
}

/** One task of a note, as the index parsed it */
export interface KbTask {
	text: string;
	/** True for any checkbox character but a space, so `[/]` and `[>]` count as completed */
	completed: boolean;
}

/** A resolved link of a note */
export interface KbLink {
	path: string;
	display?: string;
}

/** A note in the index. Frontmatter properties are spread onto the page root. */
export interface KbPage {
	file: {
		/** Absolute path */
		path: string;
		name: string;
		basename: string;
		/** Birth time in ms; 0 for a note the index has not recorded yet */
		ctime: number;
		tags: string[];
		tasks: KbTask[];
		outlinks: KbLink[];
	};
	[property: string]: unknown;
}

/** The members of the object `ctx.kb()` resolves to that mods use */
export interface RawKb {
	pages: (source?: string) => { array: () => KbPage[] };
}
