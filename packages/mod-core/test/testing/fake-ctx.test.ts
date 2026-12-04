import { describe, expect, it, vi } from 'vitest';

import { fakeCtx, fakeRun } from '@kokobrain/mod-core/testing';

describe('fakeCtx picker', () => {
	it('returns the original item selected by id and records the offered choices', async () => {
		const ctx = fakeCtx({ answers: ['notes/b.md'] });
		const item = { id: 'notes/b.md', title: 'B', description: 'notes/b.md', value: 42 };
		const options = { title: 'Choose a note', items: [item] };
		expect(await ctx.ui.pick(options)).toBe(item);
		expect(ctx.picks).toEqual([options]);
	});

	it('returns null when cancelled, including an empty list', async () => {
		const ctx = fakeCtx({ answers: [null] });
		expect(await ctx.ui.pick({ title: 'Choose a note', items: [] })).toBeNull();
	});

	it('rejects answers that are not offered instead of inventing a selection', async () => {
		const ctx = fakeCtx({ answers: ['missing'] });
		await expect(ctx.ui.pick({ title: 'Choose', items: [{ id: 'one', title: 'One' }] })).rejects.toThrow('missing');
	});

	it('rejects duplicate ids like the host', async () => {
		const ctx = fakeCtx({ answers: ['one'] });
		await expect(ctx.ui.pick({ title: 'Choose', items: [{ id: 'one', title: 'One' }, { id: 'one', title: 'Other' }] })).rejects.toThrow('duplicate');
	});
});

const action = (id: string) => ({ id, title: id, run: () => {} });

describe('fakeCtx placements', () => {
	it('records placement options and removes them through the disposer', () => {
		const ctx = fakeCtx();
		ctx.addAction(action('organize'));
		const dispose = ctx.labs.place('organize', { palette: true, menu: { on: ['note'] } });
		expect(ctx.placements).toEqual([{ actionId: 'organize', options: { palette: true, menu: { on: ['note'] } } }]);
		dispose();
		expect(ctx.placements).toEqual([]);
	});

	// Host: mods-host.service.ts labs.place
	it('rejects an unknown action id like the host', () => {
		expect(() => fakeCtx().labs.place('missing', { palette: true })).toThrow('Mod "fake": unknown action id "missing"');
	});

	it.each([
		['labs.place needs palette: true or menu', {}],
		['labs.place needs palette: true', { palette: false, menu: { on: ['note'] } }],
		['labs.place needs menu.on to list note or folder', { menu: { on: ['tab'] } }],
		['labs.place needs menu.files to be markdown or all', { menu: { on: ['note'], files: 'images' } }],
	])('rejects a placement like the host: %s', (message, options) => {
		const ctx = fakeCtx();
		ctx.addAction(action('organize'));
		expect(() => ctx.labs.place('organize', options as never)).toThrow(`Mod "fake": ${message}`);
		expect(ctx.placements).toEqual([]);
	});
});

describe('fakeCtx actions and unload', () => {
	it('records actions and forgets one once its disposer runs', () => {
		const ctx = fakeCtx();
		const organize = action('organize');
		const dispose = ctx.addAction(organize);
		expect(ctx.actions.get('organize')).toBe(organize);
		dispose();
		expect(ctx.actions.has('organize')).toBe(false);
	});

	// Host: mods-host.service.ts addAction, whose disposer also disposes the action's placements
	it('removes the placements of an action once its disposer runs', () => {
		const ctx = fakeCtx();
		ctx.addAction(action('keep'));
		const dispose = ctx.addAction(action('organize'));
		ctx.labs.place('organize', { palette: true });
		ctx.labs.place('organize', { menu: { on: ['note'] } });
		ctx.labs.place('keep', { palette: true });
		dispose();
		expect(ctx.placements).toEqual([{ actionId: 'keep', options: { palette: true } }]);
		ctx.unload();
		expect(ctx.disposers).toEqual([]);
	});

	// Host: mods-host.service.ts addAction
	it('rejects a duplicate action id like the host', () => {
		const ctx = fakeCtx();
		ctx.addAction(action('organize'));
		expect(() => ctx.addAction(action('organize'))).toThrow('Mod "fake": duplicate action id "organize"');
	});

	// Host: mods-host.service.ts unloadMod aborts the signal, then runs every cleanup in reverse.
	it('unload() aborts ctx.signal, then runs every disposer once in reverse order', () => {
		const ctx = fakeCtx();
		const order: string[] = [];
		ctx.register(() => order.push(`first, aborted=${ctx.signal.aborted}`));
		ctx.addAction(action('organize'));
		const unplace = ctx.labs.place('organize', { palette: true });
		ctx.addRailButton({ id: 'main', title: 'Main', icon: 'lucide:star' });
		ctx.register(() => order.push('last'));
		unplace();
		ctx.unload();
		expect(order).toEqual(['last', 'first, aborted=true']);
		expect(ctx.actions.size).toBe(0);
		expect(ctx.placements).toEqual([]);
		expect(ctx.disposers).toEqual([]);
	});
});

describe('fakeCtx vault', () => {
	// Host: mods.logic.ts assertVaultPath, called by every ctx.vault path and workspace.openNote
	it.each(['', '/a.md', 'a//b.md', 'a/', 'a/../b.md', './a.md'])('rejects the path %j like the host', async (path) => {
		const ctx = fakeCtx({ files: { 'a.md': 'x' } });
		const message = `Invalid vault path "${path}"`;
		await expect(ctx.vault.read(path)).rejects.toThrow(message);
		await expect(ctx.vault.exists(path)).rejects.toThrow(message);
		await expect(ctx.vault.create(path, 'x')).rejects.toThrow(message);
		await expect(ctx.vault.write(path, 'x')).rejects.toThrow(message);
		await expect(ctx.workspace.openNote(path)).rejects.toThrow(message);
	});

	it('treats a folder holding a file as existing', async () => {
		const ctx = fakeCtx({ files: { 'Reports/2026/a.md': 'x' } });
		expect(await ctx.vault.exists('Reports')).toBe(true);
		expect(await ctx.vault.exists('Reports/2026')).toBe(true);
		expect(await ctx.vault.exists('Rep')).toBe(false);
	});

	// Host: mod-vault.service.ts create checks exists, which sees folders
	it('create refuses a path that is a folder like the host', async () => {
		const ctx = fakeCtx({ files: { 'Reports/a.md': 'x' } });
		await expect(ctx.vault.create('Reports', 'x')).rejects.toThrow('"Reports" already exists; use write');
		expect(ctx.files.has('Reports')).toBe(false);
	});

	// Host: mod-vault.service.ts delete, through applyPathChange, which closes the tabs at or under the path
	it('delete removes a file and closes its tab', async () => {
		const ctx = fakeCtx({ files: { 'a.md': 'x', 'b.md': 'y' } });
		ctx.openBackgroundTab('a.md', { unsaved: 'x2' });
		ctx.openTab('a.md');
		await ctx.vault.delete('a.md');
		expect([...ctx.files]).toEqual([['b.md', 'y']]);
		expect(ctx.app.editorStore.tabs).toEqual([]);
		expect(ctx.app.editorStore.activeTab).toBeNull();
	});

	it('delete removes a folder with everything under it and nothing beside it', async () => {
		const ctx = fakeCtx({ files: { 'Reports/a.md': 'x', 'Reports/2026/b.md': 'y', 'Reports2/c.md': 'z' } });
		const kept = ctx.openTab('Reports2/c.md');
		await ctx.vault.delete('Reports');
		expect([...ctx.files]).toEqual([['Reports2/c.md', 'z']]);
		expect(ctx.app.editorStore.activeTab).toBe(kept);
	});

	it('delete rejects a missing or invalid path', async () => {
		const ctx = fakeCtx({ files: { 'a.md': 'x' } });
		await expect(ctx.vault.delete('b.md')).rejects.toThrow('"b.md" does not exist');
		await expect(ctx.vault.delete('/a.md')).rejects.toThrow('Invalid vault path "/a.md"');
		expect(ctx.files.get('a.md')).toBe('x');
	});

	it('updateFrontmatter is not modelled until a test assigns it', async () => {
		const ctx = fakeCtx();
		expect(() => ctx.vault.updateFrontmatter('a.md', (p) => p)).toThrow('fakeCtx: vault.updateFrontmatter is not modelled');
		ctx.vault.updateFrontmatter = async () => {};
		await expect(ctx.vault.updateFrontmatter('a.md', (p) => p)).resolves.toBeUndefined();
	});
});

describe('fakeCtx query', () => {
	it('matches and notes are not modelled by default', () => {
		const ctx = fakeCtx();
		expect(() => ctx.query.matches('x', 'a.md')).toThrow('fakeCtx: query.matches is not modelled');
		expect(() => ctx.query.notes('x')).toThrow('fakeCtx: query.notes is not modelled');
	});

	it('the query option replaces only the members it names', async () => {
		const ctx = fakeCtx({ query: { notes: async () => ['a.md'] } });
		await expect(ctx.query.notes('x')).resolves.toEqual(['a.md']);
		expect(() => ctx.query.matches('x', 'a.md')).toThrow('fakeCtx: query.matches is not modelled');
	});
});

describe('fakeCtx onNoteMoved', () => {
	it('is not modelled', () => {
		expect(() => fakeCtx().onNoteMoved(() => {})).toThrow('fakeCtx: onNoteMoved is not modelled');
	});
});

describe('fakeCtx onNoteCreated', () => {
	it('is not modelled', () => {
		expect(() => fakeCtx().onNoteCreated(() => {})).toThrow('fakeCtx: onNoteCreated is not modelled');
	});
});

describe('fakeCtx data', () => {
	it('loadData returns the last saved value as a fresh copy', async () => {
		const ctx = fakeCtx({ data: { count: 1 } });
		expect(await ctx.loadData()).toEqual({ count: 1 });
		const state = { count: 2 };
		await ctx.saveData(state);
		state.count = 3;
		const loaded = await ctx.loadData();
		expect(loaded).toEqual({ count: 2 });
		expect(loaded).not.toBe(await ctx.loadData());
		expect(ctx.saved).toEqual([{ count: 2 }]);
	});

	it('loadData resolves to null before anything was saved', async () => {
		expect(await fakeCtx().loadData()).toBeNull();
	});

	// Host: mod-vault.service.ts saveData over mods.logic.ts serializeModData
	it.each([
		['NaN at "n"', { n: Number.NaN }],
		['Infinity at "n"', { n: Infinity }],
		['a Map at "at"', { at: new Map() }],
		['function at "run"', { run: () => {} }],
		['undefined at "0"', [undefined]],
		['undefined', undefined],
	])('saveData rejects like the host and saves nothing: %s', async (why, data) => {
		const ctx = fakeCtx();
		await expect(ctx.saveData(data)).rejects.toThrow(`Mod "fake": saveData needs a value JSON can represent: ${why}`);
		expect(ctx.saved).toEqual([]);
		expect(await ctx.loadData()).toBeNull();
	});
});

describe('fakeRun target', () => {
	it('preserves the clicked target including the vault root', () => {
		expect(fakeRun({ on: 'folder', path: '' }).target).toEqual({ on: 'folder', path: '' });
	});

	it('has no target for palette and rail runs', () => {
		expect(fakeRun().target).toBeUndefined();
	});
});

describe('fakeRun log and progress', () => {
	// Host: mods-host.service.ts run.progress
	it.each([[Number.NaN, 1], [1, Infinity]])('progress(%s, %s) throws like the host', (done, total) => {
		const run = fakeRun();
		expect(() => run.progress(done, total)).toThrow('Mod "fake": run.progress needs numbers done and total');
		expect(run.progressed).toEqual([]);
	});

	// Host: run.log drops text once the run is no longer running.
	it('drops logs after stop()', () => {
		const run = fakeRun();
		run.log('before');
		run.stop();
		run.log('after');
		expect(run.logs).toEqual(['before']);
	});
});

describe('fakeRun ui', () => {
	const abortError = { name: 'AbortError' };

	it('answers its dialogs from its own script and records alerts and pickers', async () => {
		const run = fakeRun(undefined, { answers: [true, 'text', null, 'b'] });
		const item = { id: 'b', title: 'B' };
		const options = { title: 'Choose', items: [{ id: 'a', title: 'A' }, item] };
		await run.ui.alert({ title: 'Hello' });
		expect(await run.ui.confirm({ title: 'Sure?' })).toBe(true);
		expect(await run.ui.prompt({ title: 'Name' })).toBe('text');
		expect(await run.ui.prompt({ title: 'Again' })).toBeNull();
		expect(await run.ui.pick(options)).toBe(item);
		expect(run.alerts).toEqual([{ title: 'Hello' }]);
		expect(run.picks).toEqual([options]);
	});

	it('rejects a dialog the test did not answer', async () => {
		await expect(fakeRun().ui.confirm({ title: 'Sure?' })).rejects.toThrow('fakeRun: a dialog asked more than the test answered');
	});

	it('waits on a pending answer until it settles', async () => {
		let answer!: (value: string) => void;
		const run = fakeRun(undefined, { answers: [new Promise((resolve) => { answer = resolve; })] });
		const asking = run.ui.prompt({ title: 'Name' });
		answer('late');
		expect(await asking).toBe('late');
	});

	it.each([
		['confirm', (run: ReturnType<typeof fakeRun>) => run.ui.confirm({ title: 'Sure?' })],
		['prompt', (run: ReturnType<typeof fakeRun>) => run.ui.prompt({ title: 'Name' })],
		['pick', (run: ReturnType<typeof fakeRun>) => run.ui.pick({ title: 'Choose', items: [{ id: 'a', title: 'A' }] })],
	])('stop() rejects a pending %s with an AbortError DOMException', async (_name, ask) => {
		const run = fakeRun(undefined, { answers: [new Promise(() => {})] });
		const asking = ask(run);
		run.stop();
		await expect(asking).rejects.toBeInstanceOf(DOMException);
		await expect(asking).rejects.toMatchObject(abortError);
	});

	it('stop() rejects every pending call together', async () => {
		const run = fakeRun(undefined, { answers: [new Promise(() => {}), new Promise(() => {})] });
		const first = run.ui.confirm({ title: 'Sure?' });
		const second = run.ui.prompt({ title: 'Name' });
		run.stop();
		await expect(first).rejects.toMatchObject(abortError);
		await expect(second).rejects.toMatchObject(abortError);
	});

	it('rejects every call after stop() at once without recording it', async () => {
		const run = fakeRun(undefined, { answers: [true] });
		run.stop();
		await expect(run.ui.alert({ title: 'Hello' })).rejects.toMatchObject(abortError);
		await expect(run.ui.confirm({ title: 'Sure?' })).rejects.toMatchObject(abortError);
		await expect(run.ui.prompt({ title: 'Name' })).rejects.toMatchObject(abortError);
		await expect(run.ui.pick({ title: 'Choose', items: [] })).rejects.toMatchObject(abortError);
		const task = vi.fn();
		await expect(run.ui.loading('Working', task)).rejects.toMatchObject(abortError);
		expect(task).not.toHaveBeenCalled();
		expect(run.alerts).toEqual([]);
	});

	it('loading resolves with its task and gives it a signal that aborts on stop', async () => {
		const run = fakeRun();
		expect(await run.ui.loading('Working', () => 42)).toBe(42);
		let taskSignal!: AbortSignal;
		const loading = run.ui.loading('Working', (signal) => {
			taskSignal = signal;
			return new Promise(() => {});
		});
		expect(taskSignal.aborted).toBe(false);
		run.stop();
		expect(taskSignal.aborted).toBe(true);
		await expect(loading).rejects.toMatchObject(abortError);
	});
});
