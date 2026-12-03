<script lang="ts">
	import { channelLabel } from '#lib/utils/build-info.js';

	/**
	 * Standalone display widget for `__BUILD_INFO__` with a per-channel
	 * pill prefix. Used by:
	 * - Settings → Update → Current version row
	 * - +page.svelte (welcome screen footer)
	 *
	 * The pill reflects the build itself (from `__APP_CHANNEL__`, or ALPHA
	 * when `__BUILD_BADGE__` says so), NOT the user's chosen updater channel — the
	 * two are independent (a Nightly build can be set to follow Stable
	 * updates and vice versa). The pill therefore always shows what
	 * the user is actually running, while the channel toggle in
	 * UpdateSection shows what the auto-updater will check next.
	 *
	 * A run from the Vite dev server (`pnpm tauri dev`) shows DEV instead:
	 * `__APP_CHANNEL__` falls back to `stable` there, which would claim
	 * an official release.
	 *
	 * Variants control surrounding typography:
	 * - `default`: monospace, text-row, muted-foreground (used inside
	 *   SettingItem rows).
	 * - `footer`: monospace, text-meta, muted-foreground/50, absolute
	 *   positioning is supplied by the parent (used by +page.svelte).
	 */
	let { variant = 'default' as 'default' | 'footer' }: { variant?: 'default' | 'footer' } = $props();

	const BADGE_CLASSES = {
		stable: 'bg-success/20 text-success-tint-fg',
		nightly: 'bg-warning/20 text-warning-tint-fg',
		preview: 'bg-type-purple/20 text-type-purple-tint-fg',
		alpha: 'bg-type-orange/20 text-type-orange-tint-fg',
		dev: 'bg-primary/20 text-primary-tint-fg',
	};

	// The Tauri 3 alpha builds ship on the stable updater channel, so the
	// channel alone would label them STABLE. vitest has no Vite defines, hence
	// the typeof guard.
	const isAlphaBuild = typeof __BUILD_BADGE__ !== 'undefined' && __BUILD_BADGE__ === 'ALPHA';

	// All inputs are fixed at build time, so the badge is effectively a
	// compile-time constant. `containerClass` reacts to the `variant` prop
	// via `$derived` so consumers that change the variant at runtime would
	// still re-render correctly.
	const buildKind = import.meta.env.DEV ? 'dev' : isAlphaBuild ? 'alpha' : __APP_CHANNEL__;

	const containerClass = $derived(
		variant === 'footer'
			? 'inline-flex select-text items-center gap-2 rounded-md border border-muted-foreground/10 bg-card px-3 py-1.5 font-mono text-meta text-muted-foreground'
			: 'inline-flex select-text items-center gap-2 font-mono text-row text-muted-foreground',
	);
</script>

<span class={containerClass}>
	<span class="rounded-xs px-1.5 py-0.5 text-label font-semibold uppercase tracking-wider {BADGE_CLASSES[buildKind]}">{channelLabel(buildKind)}</span>
	<span>{__BUILD_INFO__}</span>
</span>
