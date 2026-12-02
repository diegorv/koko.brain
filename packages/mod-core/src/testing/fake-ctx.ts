// An in-memory ctx for service tests. It rejects what the host rejects, with the host's messages: the vault
// follows the contract's rules (path rule, create refuses an existing path, write refuses a missing one or a
// dirty tab), actions and placements are validated, and saved data must be JSON. The editor applies
// dispatched changes to the open tab.

import type { ModActionV1, ModAlertOptionsV1, ModNotifyKindV1, ModQueryV1, ModRunV1, ModUiV1 } from '../contract/mod-api.v1';

import { localDate } from '../dates/index';
import type { EditorTab, KbPage, ModCtx, ModPlacement, RawApp, RawEditorView } from '../unstable/index';

export const VAULT = '/vault';

const MOD_ID = 'fake';
const invalid = (message: string) => new Error(`Mod "${MOD_ID}": ${message}`);

/** The host's path rule (brain mods.logic.ts assertVaultPath) */
function assertVaultPath(path: string): void {
	if (path === '' || !path.split('/').every((s) => s !== '' && s !== '.' && s !== '..')) throw new Error(`Invalid vault path "${path}"`);
}

/** Why JSON cannot represent `value`, or null when it can (brain mods.logic.ts) */
function unrepresentable(value: unknown, inArray: boolean): string | null {
	if (typeof value === 'function' || typeof value === 'symbol') return typeof value;
	if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
	if (value === undefined && inArray) return 'undefined';
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null ? null : `a ${(value as object).constructor?.name ?? 'class instance'}`;
}

/** The host's `saveData` serialization (brain mods.logic.ts serializeModData): throws on what JSON would change */
function serializeModData(value: unknown): string {
	const text = JSON.stringify(value, function (this: unknown, key: string, current: unknown) {
		const problem = unrepresentable(current, Array.isArray(this));
		if (problem !== null) throw new Error(key === '' ? problem : `${problem} at "${key}"`);
		return current;
	});
	if (text === undefined) throw new Error('undefined');
	return text;
}

/** A scripted dialog answer: confirm's boolean, prompt's text, pick's item id, or null for cancel */
type FakeAnswer = string | boolean | null;

export interface FakeCtxOptions {
	/** Vault-relative path to text */
	files?: Record<string, string>;
	/** What `kb().pages().array()` gives */
	pages?: KbPage[];
	/** Text of a daily note `openOrCreateDailyNote` creates */
	dailyTemplate?: string;
	/** Answers for prompt, confirm and pick (an item id or null), in dialog order */
	answers?: FakeAnswer[];
	/** What `loadData` resolves to until `saveData` saves something; stored as JSON like the host's data.json */
	data?: unknown;
	/** Replaces members of `ctx.app`, e.g. `updateNoteFrontmatter` */
	app?: Partial<RawApp>;
	/** Replaces members of `ctx.query`; both throw `not modelled` otherwise */
	query?: Partial<ModQueryV1>;
}

export interface FakeCtx extends ModCtx {
	files: Map<string, string>;
	notices: { message: string; kind: ModNotifyKindV1 | undefined }[];
	alerts: ModAlertOptionsV1[];
	/** Every picker and its offered items */
	picks: Parameters<ModUiV1['pick']>[0][];
	/** Current action placements, recorded for onload wiring assertions */
	placements: { actionId: string; options: ModPlacement }[];
	/** Every spec passed to the editor's `dispatch` */
	dispatched: unknown[];
	/** Paths `workspace.openNote` opened */
	opened: string[];
	/** A JSON copy of every value `saveData` saved */
	saved: unknown[];
	/** Registered actions by id; a disposed action is removed */
	actions: Map<string, ModActionV1>;
	/** Cleanups the unload runs: `register`'s, and the disposers of actions, rail buttons and placements not yet disposed */
	disposers: (() => void)[];
	/** Unloads like the host: aborts `ctx.signal`, then runs every disposer in reverse order */
	unload: () => void;
	/** Opens a note from `files` in a new active tab. `unsaved` makes it dirty; `viewText` makes the editor show other text than the tab. */
	openTab: (path: string, options?: { unsaved?: string; viewText?: string }) => EditorTab;
	/** Opens a note in a tab and leaves the editor on what it was showing */
	openBackgroundTab: (path: string, options?: { unsaved?: string }) => EditorTab;
}

/** A page as the index gives it, from a vault-relative path */
export function fakePage(path: string, props: Record<string, unknown> = {}, ctime = 1): KbPage {
	const name = path.split('/').pop() ?? path;
	return { file: { path: `${VAULT}/${path}`, name, basename: name.replace(/\.[^.]+$/, ''), ctime, tags: [], tasks: [], outlinks: [] }, ...props };
}

/** Applies one `{ from, to?, insert? }` change; enough for what the mods dispatch */
function applyChange(text: string, change: { from: number; to?: number; insert?: string }): string {
	return `${text.slice(0, change.from)}${change.insert ?? ''}${text.slice(change.to ?? change.from)}`;
}

/** Builds a fake ctx. Anything not modelled here throws when it is used. */
export function fakeCtx(options: FakeCtxOptions = {}): FakeCtx {
	const files = new Map(Object.entries(options.files ?? {}));
	const answers = [...(options.answers ?? [])];
	const tabs: EditorTab[] = [];
	const notices: FakeCtx['notices'] = [];
	const alerts: ModAlertOptionsV1[] = [];
	const picks: FakeCtx['picks'] = [];
	const placements: FakeCtx['placements'] = [];
	const dispatched: unknown[] = [];
	const opened: string[] = [];
	const saved: unknown[] = [];
	const actions = new Map<string, ModActionV1>();
	/** Each action's placement disposers, run by the action's disposer like the host's */
	const actionPlacements = new Map<string, (() => void)[]>();
	const disposers: (() => void)[] = [];
	let data = JSON.stringify(options.data ?? null);
	let active: EditorTab | null = null;
	let viewDoc: string | null = null;

	const view: RawEditorView = {
		dom: { isConnected: true },
		state: {
			doc: { toString: () => viewDoc ?? '' },
			replaceSelection: (text) => ({ changes: { from: (viewDoc ?? '').length, insert: text } }),
		},
		dispatch: (spec) => {
			dispatched.push(spec);
			viewDoc = applyChange(viewDoc ?? '', (spec as { changes: { from: number; to?: number; insert?: string } }).changes);
			if (active) active.content = viewDoc;
		},
		focus: () => {},
	};

	const absolute = (path: string) => `${VAULT}/${path}`;
	// The vault's calls check the path first, so it rejects before anything else, like the host.
	const checked = <A extends unknown[], R>(call: (path: string, ...args: A) => Promise<R>) => async (path: string, ...args: A): Promise<R> => {
		assertVaultPath(path);
		return call(path, ...args);
	};
	const exists = (path: string) => files.has(path) || [...files.keys()].some((file) => file.startsWith(`${path}/`));
	const read = (path: string) => {
		const text = files.get(path);
		if (text === undefined) throw new Error(`"${path}" does not exist`);
		return text;
	};
	const addTab = (path: string, unsaved?: string) => {
		const text = read(path);
		const tab: EditorTab = { path: absolute(path), name: path.split('/').pop() ?? path, content: unsaved ?? text, savedContent: text };
		tabs.push(tab);
		return tab;
	};
	const openTab: FakeCtx['openTab'] = (path, tabOptions = {}) => {
		active = addTab(path, tabOptions.unsaved);
		viewDoc = tabOptions.viewText ?? active.content;
		return active;
	};

	const notModelled = (name: string) => () => {
		throw new Error(`fakeCtx: ${name} is not modelled`);
	};
	const app: RawApp = {
		settingsStore: {
			get oneOnOne(): never {
				throw new Error('fakeCtx: oneOnOne settings are not modelled');
			},
		},
		modCommandsStore: { list: [] },
		editorStore: {
			tabs,
			get activeTab() {
				return active;
			},
			get editorView() {
				return active ? view : null;
			},
		},
		vaultStore: { path: VAULT, requestPromptIndexRefresh: () => {} },
		openFileInEditor: async (path) => {
			openTab(path.slice(VAULT.length + 1));
		},
		createTypedNote: notModelled('createTypedNote'),
		createOneOnOneNote: notModelled('createOneOnOneNote'),
		openOneOnOnePicker: notModelled('openOneOnOnePicker'),
		dailyNotePath: (date = new Date()) => `${VAULT}/daily/${localDate(date)}.md`,
		openOrCreateDailyNote: async () => {
			const path = `daily/${localDate(new Date())}.md`;
			if (!files.has(path)) files.set(path, options.dailyTemplate ?? '');
			openTab(path);
		},
		updateNoteFrontmatter: notModelled('updateNoteFrontmatter'),
		typeDefinitionsStore: {
			getTypeMetadata: notModelled('typeDefinitionsStore'),
			get typeMetadataMap(): never {
				throw new Error('fakeCtx: typeDefinitionsStore is not modelled');
			},
			get sortedTypes(): never {
				throw new Error('fakeCtx: typeDefinitionsStore is not modelled');
			},
		},
		...options.app,
	};

	const controller = new AbortController();
	/** Like the host's: the cleanup runs once, whether the mod calls it or the unload does */
	const disposable = (dispose: () => void) => {
		let done = false;
		const once = () => {
			if (done) return;
			done = true;
			const index = disposers.indexOf(once);
			if (index !== -1) disposers.splice(index, 1);
			dispose();
		};
		disposers.push(once);
		return once;
	};

	return {
		apiVersion: 1,
		mod: { id: MOD_ID, name: 'Fake', version: '0.0.0', dir: '_system/mods/fake' },
		signal: controller.signal,
		register: (dispose) => {
			disposers.push(dispose);
		},
		notify: (message, notifyOptions) => {
			notices.push({ message, kind: notifyOptions?.kind });
		},
		log: () => {},
		addAction: (action) => {
			if (actions.has(action.id)) throw invalid(`duplicate action id "${action.id}"`);
			actions.set(action.id, action);
			return disposable(() => {
				if (actions.get(action.id) === action) actions.delete(action.id);
				for (const off of actionPlacements.get(action.id) ?? []) off();
				actionPlacements.delete(action.id);
			});
		},
		addRailButton: () => disposable(() => {}),
		watch: notModelled('watch'),
		onNoteSaved: notModelled('onNoteSaved'),
		onNoteMoved: notModelled('onNoteMoved'),
		onNoteCreated: notModelled('onNoteCreated'),
		labs: {
			place: (actionId, placementOptions) => {
				if (!actions.has(actionId)) throw invalid(`unknown action id "${actionId}"`);
				const { palette, menu } = placementOptions;
				if (palette !== true && menu === undefined) throw invalid('labs.place needs palette: true or menu');
				if (palette !== undefined && palette !== true) throw invalid('labs.place needs palette: true');
				if (menu !== undefined && !menu.on.every((on) => on === 'note' || on === 'folder')) throw invalid('labs.place needs menu.on to list note or folder');
				if (menu?.files !== undefined && menu.files !== 'markdown' && menu.files !== 'all') throw invalid('labs.place needs menu.files to be markdown or all');
				const placement = { actionId, options: placementOptions };
				placements.push(placement);
				const off = disposable(() => {
					const index = placements.indexOf(placement);
					if (index !== -1) placements.splice(index, 1);
				});
				actionPlacements.set(actionId, [...(actionPlacements.get(actionId) ?? []), off]);
				return off;
			},
		},
		vault: {
			read: checked(async (path) => read(path)),
			exists: checked(async (path) => exists(path)),
			list: notModelled('vault.list'),
			rename: notModelled('vault.rename'),
			move: notModelled('vault.move'),
			delete: checked(async (path) => {
				if (!exists(path)) throw new Error(`"${path}" does not exist`);
				const gone = (file: string) => file === path || file.startsWith(`${path}/`);
				for (const file of [...files.keys()]) if (gone(file)) files.delete(file);
				for (let i = tabs.length - 1; i >= 0; i--) if (gone(tabs[i]!.path.slice(VAULT.length + 1))) tabs.splice(i, 1);
				if (active && !tabs.includes(active)) {
					active = null;
					viewDoc = null;
				}
			}),
			create: checked(async (path, content: string) => {
				if (exists(path)) throw new Error(`"${path}" already exists; use write`);
				files.set(path, content);
				return path;
			}),
			write: checked(async (path, content: string) => {
				if (!files.has(path)) throw new Error(`"${path}" does not exist; use create`);
				const tab = tabs.find((t) => t.path === absolute(path));
				if (tab && tab.content !== tab.savedContent) throw new Error(`"${path}" has unsaved changes in an open tab`);
				files.set(path, content);
				if (tab) {
					tab.content = content;
					tab.savedContent = content;
					if (tab === active) viewDoc = content;
				}
			}),
			updateFrontmatter: notModelled('vault.updateFrontmatter'),
		},
		query: { matches: notModelled('query.matches'), notes: notModelled('query.notes'), ...options.query },
		workspace: {
			openNote: checked(async (path) => {
				read(path);
				opened.push(path);
			}),
		},
		ui: scriptedUi('fakeCtx', answers, alerts, picks, controller.signal),
		theme: {
			get current(): never {
				throw new Error('fakeCtx: theme is not modelled');
			},
			onChange: notModelled('theme.onChange'),
		},
		loadData: async () => JSON.parse(data),
		saveData: async (value) => {
			let text: string;
			try {
				text = serializeModData(value);
			} catch (err) {
				throw invalid(`saveData needs a value JSON can represent: ${(err as Error).message}`);
			}
			data = text;
			saved.push(JSON.parse(text));
		},
		app,
		kb: async () => ({ pages: () => ({ array: () => [...(options.pages ?? [])] }) }),
		files,
		notices,
		alerts,
		picks,
		placements,
		dispatched,
		opened,
		saved,
		actions,
		disposers,
		unload: () => {
			controller.abort();
			for (const dispose of disposers.splice(0).reverse()) dispose();
		},
		openTab,
		openBackgroundTab: (path, tabOptions = {}) => addTab(path, tabOptions.unsaved),
	};
}

/** Dialogs answered from `answers` in call order; alerts and pickers are recorded */
function scriptedUi(owner: string, answers: (FakeAnswer | Promise<FakeAnswer>)[], alerts: ModAlertOptionsV1[], picks: FakeCtx['picks'], taskSignal: AbortSignal): ModUiV1 {
	const nextAnswer = async () => {
		if (answers.length === 0) throw new Error(`${owner}: a dialog asked more than the test answered`);
		return answers.shift();
	};
	return {
		alert: async (alert) => {
			alerts.push(alert);
		},
		confirm: async () => (await nextAnswer()) as boolean,
		prompt: async () => (await nextAnswer()) as string | null,
		pick: async (pickOptions) => {
			picks.push(pickOptions);
			const ids = pickOptions.items.map((item) => item.id);
			if (new Set(ids).size !== ids.length) throw new Error(`${owner}: duplicate picker ids`);
			const answer = await nextAnswer();
			if (answer === null) return null;
			const item = pickOptions.items.find((candidate) => candidate.id === answer);
			if (!item) throw new Error(`${owner}: picker answer "${answer}" is not an offered id`);
			return item;
		},
		loading: async (_label, task) => task(taskSignal),
	};
}

export interface FakeRunOptions {
	/** Answers for `run.ui` prompt, confirm and pick, in dialog order. A promise answer waits until it settles, so a test can `stop()` while a dialog is open. */
	answers?: (FakeAnswer | Promise<FakeAnswer>)[];
}

export interface FakeRun extends ModRunV1 {
	logs: string[];
	progressed: [number, number, string?][];
	/** Every `run.ui.alert` */
	alerts: ModAlertOptionsV1[];
	/** Every `run.ui` picker and its offered items */
	picks: FakeCtx['picks'];
	/** Aborts the run: pending `run.ui` calls reject with an `AbortError`, and so does every later one */
	stop: () => void;
}

/** The second argument of an action's `run`, recording what it receives. `stop()` aborts it. */
export function fakeRun(target?: ModRunV1['target'], options: FakeRunOptions = {}): FakeRun {
	const controller = new AbortController();
	const { signal } = controller;
	const logs: string[] = [];
	const progressed: [number, number, string?][] = [];
	const alerts: ModAlertOptionsV1[] = [];
	const picks: FakeCtx['picks'] = [];
	const ui = scriptedUi('fakeRun', [...(options.answers ?? [])], alerts, picks, signal);
	const stopped = () => new DOMException('The run was stopped', 'AbortError');
	// Like the host: a call after stop rejects before it records or answers anything, and stop rejects a pending one.
	const untilStop = <A extends unknown[], R>(call: (...args: A) => Promise<R>) => (...args: A): Promise<R> => {
		if (signal.aborted) return Promise.reject(stopped());
		return new Promise<R>((resolve, reject) => {
			const onStop = () => reject(stopped());
			signal.addEventListener('abort', onStop, { once: true });
			call(...args).then(resolve, reject).finally(() => signal.removeEventListener('abort', onStop));
		});
	};
	return {
		target,
		signal,
		// The host shows no text once the run stopped.
		log: (text) => {
			if (!signal.aborted) logs.push(text);
		},
		progress: (done, total, label) => {
			if (!Number.isFinite(done) || !Number.isFinite(total)) throw invalid('run.progress needs numbers done and total');
			progressed.push([done, total, label]);
		},
		ui: {
			alert: untilStop(ui.alert),
			confirm: untilStop(ui.confirm),
			prompt: untilStop(ui.prompt),
			pick: untilStop(ui.pick),
			loading: untilStop(ui.loading),
		},
		logs,
		progressed,
		alerts,
		picks,
		stop: () => controller.abort(),
	};
}
