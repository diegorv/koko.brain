import type { ModContextV1 } from '../contract/mod-api.v1';
import type { RawApp, RawKb } from './raw';

/** Experimental action placement options, outside the stable v1 contract */
export interface ModPlacement {
	/** Opts the action into the command palette */
	palette?: true;
	/** Adds the action to note-list or Files navigator context menus */
	menu?: {
		/** Surfaces that receive the action */
		on: ('note' | 'folder')[];
		/** Note-row filter; defaults to Markdown */
		files?: 'markdown' | 'all';
	};
}

/** What `onload` receives */
export interface ModCtx extends ModContextV1 {
	/** Experimental APIs have no compatibility promise */
	readonly labs: {
		/** Places an already registered action; the host removes placements on unload */
		place: (actionId: string, options: ModPlacement) => () => void;
	};
	readonly app: RawApp;
	readonly kb: () => Promise<RawKb>;
}

/** A mod's default export: `export default { onload(ctx) { ... } } satisfies Mod;` */
export interface Mod {
	onload: (ctx: ModCtx) => unknown;
	onunload?: () => unknown;
}
