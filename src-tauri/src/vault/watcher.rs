//! Native Rust file watcher (Phase 9).
//!
//! Replaces the TS `fs.watcher.ts` flow that wrapped Tauri's
//! `@tauri-apps/plugin-fs::watch`. The detection layer (`notify` crate)
//! is the same one Tauri's plugin uses internally — we just move the
//! orchestration (debounce, hidden-dir filter, ancestor filter, event
//! emit) into Rust so the JS main thread doesn't run it.
//!
//! Design:
//! - `notify::recommended_watcher` runs on its own kernel-fed thread.
//! - A bridge thread receives raw events, applies the hidden-dir + path
//!   filter, and accumulates into a `HashSet<String>`.
//! - When the bridge sees `mpsc::recv_timeout(500ms)` time out AND the
//!   buffer is non-empty, it filters ancestor paths and emits a single
//!   `vault-files-changed` event with the deduplicated path list. This
//!   matches the TS 500 ms debounce shape exactly.
//! - `replace_watcher` / `stop_watcher` own the `VaultWatcherState`
//!   lifecycle and take the emit as a callback, so tests can substitute it
//!   with a channel. The app's IPC commands (`commands/watcher.rs`) are thin
//!   wrappers that pass a callback emitting `vault-files-changed`.

use crate::utils::logger::debug_log;
use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::collections::HashSet;
use std::path::Path;
use std::sync::mpsc;
use std::sync::Mutex;
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

/// Debounce window — must match the TS watcher's 500 ms behaviour to
/// preserve the existing batch-rebuild semantics.
const DEBOUNCE_MS: u64 = 500;

/// Payload emitted with `vault-files-changed`. Mirrors the TS-side
/// `WatcherChangedPayload` introduced in the FE-migration commit.
#[derive(Debug, Clone, Serialize, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct VaultFilesChangedPayload {
	pub paths: Vec<String>,
}

// ============================================================================
// Pure-logic helpers (testable without spawning notify or tokio)
// ============================================================================

/// Returns `true` when any segment of `path` relative to `vault_prefix`
/// starts with `.`. The vault prefix MUST end with `/` —
/// `start_watcher_inner` constructs it that way.
///
/// Audit 2026-05-22 (#121): the watcher's filter previously checked only
/// the FIRST segment relative to the vault prefix, plus a small explicit
/// noise list (`.git`, `.svn`, `.hg`, `.backup`, `.DS_Store`). The vault
/// scan (`utils::fs::walk_dir`) has always skipped ANY dot-prefixed
/// segment at any depth, so a deeply nested `.archive/foo.md` would fire
/// watcher events that drove `update_note_in_index` but never appear in
/// `scan_vault_v2`. The index drifted across save vs full rebuild. The
/// fix unifies both sides on the broader scan rule — dot-prefixed at any
/// depth is filtered everywhere. The narrower nested-noise list (which
/// was a strict subset of this rule) is gone.
///
/// Examples:
///   - `/vault/.git/foo` → `true`
///   - `/vault/.kokobrain/db` → `true`
///   - `/vault/notes/.archive/x.md` → `true` (was `false` before #121)
///   - `/vault/notes/repo/.git/HEAD` → `true`
///   - `/vault/notes/foo.md` → `false`
///   - paths outside `vault_prefix` → `false` (defensive; should never happen)
pub fn is_inside_hidden_dir(path: &str, vault_prefix: &str) -> bool {
	if !path.starts_with(vault_prefix) {
		return false;
	}
	let relative = &path[vault_prefix.len()..];
	relative
		.split('/')
		.any(|segment| segment.starts_with('.'))
}

/// Returns `true` when the last segment of `path` is a `write_atomic` temp
/// file: `<name>.tmp-<pid>-<seq>` (see `utils::fs::write_atomic`). Those
/// files live for one write and are renamed over `<name>`, so the rename's
/// target path already carries the change.
pub fn is_write_atomic_temp(path: &str) -> bool {
	let name = path.rsplit('/').next().unwrap_or(path);
	let Some((stem, suffix)) = name.rsplit_once(".tmp-") else {
		return false;
	};
	let Some((pid, seq)) = suffix.split_once('-') else {
		return false;
	};
	let all_digits = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
	!stem.is_empty() && all_digits(pid) && all_digits(seq)
}

/// Returns the input minus paths that are ancestors of other paths in
/// the same set. macOS FSEvents reports parent directories on child
/// changes (metadata propagation); keeping only the deepest paths
/// avoids redundant `scan_vault` calls for intermediate directories.
///
/// Order is preserved (stable filter). O(n²) — acceptable for the
/// typical burst size of <50 paths.
pub fn filter_ancestor_paths(paths: &[String]) -> Vec<String> {
	paths
		.iter()
		.filter(|p| {
			let prefix = format!("{}/", p);
			!paths
				.iter()
				.any(|other| other != *p && other.starts_with(&prefix))
		})
		.cloned()
		.collect()
}

// ============================================================================
// Watcher state + lifecycle
// ============================================================================

/// Inner watcher handle. Holds the `notify` watcher (drop = stop watching),
/// a stop signal for the bridge thread and the bridge thread's handle. The
/// bridge thread also exits when the `mpsc::Sender` (held inside the watcher
/// closure) is dropped, so the explicit stop signal is a backstop for a
/// notify backend that keeps its closure alive after the drop.
///
/// Dropping a `VaultWatcher` does not wait for the bridge thread; use
/// `shutdown` (via `replace_watcher` / `stop_watcher`) when no emit may
/// arrive after the call returns.
pub struct VaultWatcher {
	watcher: RecommendedWatcher,
	stop_tx: mpsc::Sender<()>,
	bridge: JoinHandle<()>,
}

impl VaultWatcher {
	/// Stops watching and blocks until the bridge thread has exited, so
	/// its final flush (if any) has already run when this returns. Can
	/// block up to one debounce window when the notify closure outlives
	/// the drop and the thread only sees the stop signal on its next wakeup.
	fn shutdown(self) {
		let VaultWatcher {
			watcher,
			stop_tx,
			bridge,
		} = self;
		let _ = stop_tx.send(());
		drop(watcher);
		// The bridge body runs under `catch_unwind`, so `join` only errs on
		// a panic in the panic logging itself; nothing to recover there.
		let _ = bridge.join();
	}
}

/// App-managed watcher state: `Option<VaultWatcher>` behind a `Mutex`.
/// `replace_watcher` stops any existing watcher before installing a new one
/// (mirrors `fs.watcher.ts::startWatching`'s `await stopWatching()`
/// precondition).
pub type VaultWatcherState = Mutex<Option<VaultWatcher>>;

/// Pure-logic version of the bridge thread's event loop, exposed for
/// tests. Receives raw paths via `event_rx` and stop signals via
/// `stop_rx`. Calls `on_emit` once per debounced burst with the filtered
/// path list. Returns when `event_rx` disconnects OR `stop_rx` fires.
///
/// `vault_prefix` MUST end with `/`. Paths not strictly inside the vault
/// (the vault root itself included) and the hidden-dir and `write_atomic`
/// temp-file filters are applied before paths enter the buffer.
pub fn run_debounce_loop<F>(
	event_rx: mpsc::Receiver<String>,
	stop_rx: mpsc::Receiver<()>,
	vault_prefix: String,
	on_emit: F,
) where
	F: Fn(Vec<String>) + Send + 'static,
{
	let mut buffer: HashSet<String> = HashSet::new();
	let mut last_event = Instant::now();
	let debounce = Duration::from_millis(DEBOUNCE_MS);

	loop {
		// Cooperative stop check — the watcher's drop also closes
		// `event_rx`, so this is a defensive double-bottom.
		if let Ok(()) = stop_rx.try_recv() {
			return;
		}

		// Wait only until the debounce window measured from the LAST REAL
		// event elapses. With an empty buffer there is nothing pending, so
		// block a full window (this also paces the stop check above).
		//
		// Audit 2026-06-01 (P1): `recv_timeout(debounce)` restarts a fresh
		// window on every call and returns `Ok` the instant ANY event
		// arrives — including hidden-dir events that are dropped below
		// without touching the buffer. The flush used to live only in the
		// `Timeout` arm, so a hidden-dir stream arriving faster than the
		// debounce window (a nested `.git`, a sync client, or our own
		// `.kokobrain/` DB-WAL writes during indexing) kept the loop in the
		// `Ok` arm forever, the `Timeout` arm never ran, and a buffered
		// real edit was never emitted until the stream paused for a full
		// window. Shrinking the wait to the remaining deadline (and
		// flushing after EVERY wakeup, below) makes a buffered change emit
		// on schedule regardless of ongoing hidden noise.
		let wait = if buffer.is_empty() {
			debounce
		} else {
			debounce.saturating_sub(last_event.elapsed())
		};

		match event_rx.recv_timeout(wait) {
			Ok(path) => {
				// Only paths strictly inside the vault. macOS FSEvents reports
				// the vault root alone when only hidden content under it
				// changed (mod data in `.kokobrain/`), and notify 9 reports it
				// when the root is renamed or removed; the root never starts
				// with `vault_prefix`, so it would otherwise reach the
				// frontend and force a full rebuild.
				if path.starts_with(&vault_prefix)
					&& !is_inside_hidden_dir(&path, &vault_prefix)
					&& !is_write_atomic_temp(&path)
				{
					buffer.insert(path);
					last_event = Instant::now();
				}
			}
			Err(mpsc::RecvTimeoutError::Timeout) => {}
			Err(mpsc::RecvTimeoutError::Disconnected) => {
				// Watcher dropped. Final flush, then exit.
				if !buffer.is_empty() {
					let raw: Vec<String> = buffer.drain().collect();
					let filtered = filter_ancestor_paths(&raw);
					if !filtered.is_empty() {
						on_emit(filtered);
					}
				}
				return;
			}
		}

		// Emit once the debounce window since the last real event has
		// elapsed. Checked after EVERY wakeup (real event, dropped hidden
		// event, or timeout) so a buffered change flushes on schedule even
		// while filtered events keep waking the loop early. A real event
		// resets `last_event` and so extends the window (matches the TS
		// shape — a single late real edit folds into the same burst).
		// Flushing empties the buffer, so the next iteration blocks a full
		// window again — no busy-spin.
		if !buffer.is_empty() && last_event.elapsed() >= debounce {
			let raw: Vec<String> = buffer.drain().collect();
			let filtered = filter_ancestor_paths(&raw);
			if !filtered.is_empty() {
				on_emit(filtered);
			}
		}
	}
}

/// Starts a native file watcher rooted at `vault_path`. The `on_change`
/// callback fires once per debounced burst with the filtered path list.
/// Returns the watcher handle — drop it (or send `()` on `stop_tx`) to
/// stop watching.
///
/// `vault_path` should be absolute. The function appends `/` to derive
/// the prefix used by `is_inside_hidden_dir`. Returns `Err` when the
/// underlying `notify` watcher fails to initialise OR `vault_path` is
/// not a watchable directory.
pub fn start_watcher_inner<F>(vault_path: &str, on_change: F) -> Result<VaultWatcher, String>
where
	F: Fn(Vec<String>) + Send + 'static,
{
	let vault_prefix = if vault_path.ends_with('/') {
		vault_path.to_string()
	} else {
		format!("{}/", vault_path)
	};
	let (event_tx, event_rx) = mpsc::channel::<String>();
	let (stop_tx, stop_rx) = mpsc::channel::<()>();

	let mut watcher: RecommendedWatcher = notify::recommended_watcher(
		move |res: notify::Result<notify::Event>| match res {
			Ok(event) => {
				for path in event.paths {
					let path_str = path.to_string_lossy().to_string();
					// Send is best-effort; if the bridge thread is gone
					// the watcher will stop being polled and dropped.
					let _ = event_tx.send(path_str);
				}
			}
			Err(e) => debug_log("WATCHER", format!("notify error: {:?}", e)),
		},
	)
	.map_err(|e| format!("notify init: {}", e))?;
	watcher
		.watch(Path::new(vault_path), RecursiveMode::Recursive)
		.map_err(|e| format!("watch start: {}", e))?;

	let bridge = thread::spawn(move || {
		if let Err(e) = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
			run_debounce_loop(event_rx, stop_rx, vault_prefix, on_change);
		})) {
			debug_log("WATCHER", format!("bridge thread panicked: {:?}", e));
		}
	});

	Ok(VaultWatcher {
		watcher,
		stop_tx,
		bridge,
	})
}

// ============================================================================
// State lifecycle
// ============================================================================

/// Starts (or replaces) the watcher held in `state`, rooted at `path`.
///
/// Audit Tier 2 #7 (2026-04-29): the old watcher must be gone before the
/// new one is installed, or the old bridge thread's final flush (the
/// `Disconnected` arm, triggered by dropping the notify watcher) can emit
/// paths from the OLD vault after the new watcher is live. The TS handler
/// cannot attribute such an event to the old vault and would queue stale
/// paths through the new vault's update pipeline. So the old watcher is
/// shut down inside the lock and its bridge thread JOINED before the new
/// watcher is built: when this returns, no old-vault emit can follow.
///
/// When starting the new watcher fails, `state` is left empty.
pub fn replace_watcher<F>(state: &VaultWatcherState, path: &str, on_change: F) -> Result<(), String>
where
	F: Fn(Vec<String>) + Send + 'static,
{
	let mut guard = state
		.lock()
		.map_err(|e| format!("watcher state lock poisoned: {}", e))?;
	if let Some(old) = guard.take() {
		old.shutdown();
	}

	let watcher = start_watcher_inner(path, on_change)?;
	*guard = Some(watcher);
	Ok(())
}

/// Stops the watcher held in `state` (if any) and joins its bridge thread,
/// so no emit reaches the callback after this returns. No-op when no
/// watcher is running.
pub fn stop_watcher(state: &VaultWatcherState) -> Result<(), String> {
	let mut guard = state
		.lock()
		.map_err(|e| format!("watcher state lock poisoned: {}", e))?;
	if let Some(existing) = guard.take() {
		existing.shutdown();
	}
	Ok(())
}

#[cfg(test)]
mod tests {
	use super::*;

	// ---------- is_inside_hidden_dir ----------

	#[test]
	fn hidden_filter_rejects_dotgit() {
		assert!(is_inside_hidden_dir("/vault/.git/HEAD", "/vault/"));
	}

	#[test]
	fn hidden_filter_rejects_dotkokobrain() {
		assert!(is_inside_hidden_dir("/vault/.kokobrain/db.sqlite", "/vault/"));
	}

	#[test]
	fn hidden_filter_rejects_dotobsidian() {
		assert!(is_inside_hidden_dir(
			"/vault/.obsidian/workspace.json",
			"/vault/"
		));
	}

	#[test]
	fn hidden_filter_rejects_dotclaude() {
		assert!(is_inside_hidden_dir("/vault/.claude/settings.json", "/vault/"));
	}

	#[test]
	fn hidden_filter_rejects_dotarchive_at_depth() {
		// Audit 2026-05-22 (#121): pre-fix this returned `false` because
		// only the first segment (`notes`) was checked. Now matches the
		// vault scan, which has always skipped any dot-prefixed segment.
		assert!(is_inside_hidden_dir("/vault/notes/.archive/x.md", "/vault/"));
	}

	#[test]
	fn hidden_filter_rejects_dotgit_at_depth() {
		// Real-world case from Audit 2026-05-11: a vault containing
		// `Reading list/lennysnewsletter/.git/objects/*` triggered a
		// watcher loop because the first-segment check let these pass.
		// Under the unified any-segment rule, nested `.git` is rejected.
		assert!(is_inside_hidden_dir(
			"/vault/Reading list/lennysnewsletter/.git/HEAD",
			"/vault/",
		));
	}

	#[test]
	fn hidden_filter_rejects_dotbackup_at_depth() {
		assert!(is_inside_hidden_dir(
			"/vault/Reading list/pragmaticengineer-substack/.backup/2026-05.zip",
			"/vault/",
		));
	}

	#[test]
	fn hidden_filter_rejects_dotsvn_at_depth() {
		assert!(is_inside_hidden_dir("/vault/proj/.svn/entries", "/vault/"));
	}

	#[test]
	fn hidden_filter_rejects_dothg_at_depth() {
		assert!(is_inside_hidden_dir("/vault/proj/.hg/store/data", "/vault/"));
	}

	#[test]
	fn hidden_filter_rejects_dotdsstore_file_at_depth() {
		// `.DS_Store` is a FILE, not a dir, but the segment scan treats it
		// the same way — any `/path/.DS_Store` is filtered.
		assert!(is_inside_hidden_dir(
			"/vault/notes/folder/.DS_Store",
			"/vault/",
		));
	}

	#[test]
	fn hidden_filter_rejects_dotgitconfig_at_depth() {
		// `.gitconfig` segment starts with `.` and is therefore filtered
		// under the unified rule, even though it does not equal `.git`.
		assert!(is_inside_hidden_dir("/vault/notes/.gitconfig", "/vault/"));
	}

	#[test]
	fn hidden_filter_passes_normal_path() {
		assert!(!is_inside_hidden_dir("/vault/notes/foo.md", "/vault/"));
	}

	#[test]
	fn hidden_filter_outside_prefix_is_false() {
		// Defensive: the watcher's notify only fires inside the watched
		// dir, but if a stray path slips through we don't want to claim
		// it's hidden when it doesn't belong to us.
		assert!(!is_inside_hidden_dir("/other/.git/HEAD", "/vault/"));
	}

	#[test]
	fn hidden_filter_dotfile_at_root_is_hidden() {
		// `/vault/.dotfile` → first segment is `.dotfile` → hidden.
		assert!(is_inside_hidden_dir("/vault/.dotfile", "/vault/"));
	}

	// ---------- is_write_atomic_temp ----------

	#[test]
	fn temp_filter_drops_write_atomic_temp() {
		assert!(is_write_atomic_temp("/vault/note.md.tmp-123-4"));
		assert!(is_write_atomic_temp("/vault/dir/board.kanban.tmp-98765-0"));
	}

	#[test]
	fn temp_filter_keeps_regular_and_lookalike_names() {
		assert!(!is_write_atomic_temp("/vault/note.md"));
		assert!(!is_write_atomic_temp("/vault/note.tmp"));
		assert!(!is_write_atomic_temp("/vault/a.tmp-x"));
		assert!(!is_write_atomic_temp("/vault/a.tmp-1"));
		assert!(!is_write_atomic_temp("/vault/a.tmp-1-"));
		assert!(!is_write_atomic_temp("/vault/a.tmp--2"));
		assert!(!is_write_atomic_temp("/vault/.tmp-1-2"));
		assert!(!is_write_atomic_temp("/vault/a.tmp-1-2/child.md"));
	}

	// ---------- filter_ancestor_paths ----------

	#[test]
	fn ancestor_filter_single_path_unchanged() {
		let paths = vec!["/v/a.md".to_string()];
		assert_eq!(filter_ancestor_paths(&paths), paths);
	}

	#[test]
	fn ancestor_filter_keeps_deepest_when_parent_present() {
		let paths = vec!["/v/dir".to_string(), "/v/dir/file.md".to_string()];
		assert_eq!(
			filter_ancestor_paths(&paths),
			vec!["/v/dir/file.md".to_string()]
		);
	}

	#[test]
	fn ancestor_filter_keeps_unrelated_paths() {
		let paths = vec!["/v/a.md".to_string(), "/v/b.md".to_string()];
		assert_eq!(filter_ancestor_paths(&paths), paths);
	}

	#[test]
	fn ancestor_filter_three_level_nest() {
		let paths = vec![
			"/v".to_string(),
			"/v/a".to_string(),
			"/v/a/b.md".to_string(),
		];
		assert_eq!(filter_ancestor_paths(&paths), vec!["/v/a/b.md".to_string()]);
	}

	#[test]
	fn ancestor_filter_siblings_both_kept() {
		let paths = vec![
			"/v/dir/a.md".to_string(),
			"/v/dir/b.md".to_string(),
		];
		assert_eq!(filter_ancestor_paths(&paths), paths);
	}

	#[test]
	fn ancestor_filter_does_not_match_substring_only() {
		// `/v/foo` is NOT an ancestor of `/v/foobar` — the trailing `/`
		// guard prevents that false positive.
		let paths = vec!["/v/foo".to_string(), "/v/foobar".to_string()];
		assert_eq!(filter_ancestor_paths(&paths), paths);
	}

	// ---------- run_debounce_loop ----------

	#[test]
	fn debounce_emits_after_quiet_period() {
		let (event_tx, event_rx) = mpsc::channel::<String>();
		let (_stop_tx, stop_rx) = mpsc::channel::<()>();
		let (emit_tx, emit_rx) = mpsc::channel::<Vec<String>>();

		let handle = thread::spawn(move || {
			run_debounce_loop(event_rx, stop_rx, "/v/".to_string(), move |paths| {
				let _ = emit_tx.send(paths);
			});
		});

		event_tx.send("/v/a.md".to_string()).unwrap();
		event_tx.send("/v/b.md".to_string()).unwrap();
		// Drop the sender; loop will see Disconnected, do final flush, exit.
		drop(event_tx);

		let emitted = emit_rx
			.recv_timeout(Duration::from_secs(2))
			.expect("expected emit");
		let mut sorted = emitted.clone();
		sorted.sort();
		assert_eq!(sorted, vec!["/v/a.md".to_string(), "/v/b.md".to_string()]);
		handle.join().unwrap();
	}

	#[test]
	fn debounce_filters_hidden_dir() {
		let (event_tx, event_rx) = mpsc::channel::<String>();
		let (_stop_tx, stop_rx) = mpsc::channel::<()>();
		let (emit_tx, emit_rx) = mpsc::channel::<Vec<String>>();

		let handle = thread::spawn(move || {
			run_debounce_loop(event_rx, stop_rx, "/v/".to_string(), move |paths| {
				let _ = emit_tx.send(paths);
			});
		});

		event_tx.send("/v/.git/HEAD".to_string()).unwrap();
		event_tx.send("/v/note.md".to_string()).unwrap();
		drop(event_tx);

		let emitted = emit_rx
			.recv_timeout(Duration::from_secs(2))
			.expect("expected emit");
		assert_eq!(emitted, vec!["/v/note.md".to_string()]);
		handle.join().unwrap();
	}

	#[test]
	fn debounce_drops_vault_root_and_outside_paths() {
		// FSEvents reports the vault root itself when only hidden content
		// under it changed, and notify 9 reports it again when the root is
		// renamed or removed. Neither names a vault file.
		let (event_tx, event_rx) = mpsc::channel::<String>();
		let (_stop_tx, stop_rx) = mpsc::channel::<()>();
		let (emit_tx, emit_rx) = mpsc::channel::<Vec<String>>();

		let handle = thread::spawn(move || {
			run_debounce_loop(event_rx, stop_rx, "/v/".to_string(), move |paths| {
				let _ = emit_tx.send(paths);
			});
		});

		event_tx.send("/v".to_string()).unwrap();
		event_tx.send("/v/.kokobrain/mods/habits/data.json".to_string()).unwrap();
		event_tx.send("/elsewhere/note.md".to_string()).unwrap();
		drop(event_tx);

		handle.join().unwrap();
		assert!(
			emit_rx.try_recv().is_err(),
			"vault root or outside path reached the emit"
		);
	}

	#[test]
	fn debounce_filters_write_atomic_temp() {
		let (event_tx, event_rx) = mpsc::channel::<String>();
		let (_stop_tx, stop_rx) = mpsc::channel::<()>();
		let (emit_tx, emit_rx) = mpsc::channel::<Vec<String>>();

		let handle = thread::spawn(move || {
			run_debounce_loop(event_rx, stop_rx, "/v/".to_string(), move |paths| {
				let _ = emit_tx.send(paths);
			});
		});

		event_tx.send("/v/note.md.tmp-123-4".to_string()).unwrap();
		event_tx.send("/v/note.md".to_string()).unwrap();
		drop(event_tx);

		let emitted = emit_rx
			.recv_timeout(Duration::from_secs(2))
			.expect("expected emit");
		assert_eq!(emitted, vec!["/v/note.md".to_string()]);
		handle.join().unwrap();
	}

	#[test]
	fn debounce_filters_nested_noise_dotgit() {
		// Integration check: a vault with a nested `.git` working copy
		// pumps churn through the watcher. The loop must drop them so the
		// downstream rebuild pipeline doesn't enter an infinite cycle.
		let (event_tx, event_rx) = mpsc::channel::<String>();
		let (_stop_tx, stop_rx) = mpsc::channel::<()>();
		let (emit_tx, emit_rx) = mpsc::channel::<Vec<String>>();

		let handle = thread::spawn(move || {
			run_debounce_loop(event_rx, stop_rx, "/v/".to_string(), move |paths| {
				let _ = emit_tx.send(paths);
			});
		});

		event_tx
			.send("/v/Reading list/repo/.git/objects/abc".to_string())
			.unwrap();
		event_tx
			.send("/v/Reading list/repo/.git/HEAD".to_string())
			.unwrap();
		event_tx.send("/v/note.md".to_string()).unwrap();
		drop(event_tx);

		let emitted = emit_rx
			.recv_timeout(Duration::from_secs(2))
			.expect("expected emit");
		assert_eq!(emitted, vec!["/v/note.md".to_string()]);
		handle.join().unwrap();
	}

	#[test]
	fn debounce_filters_ancestor_paths() {
		let (event_tx, event_rx) = mpsc::channel::<String>();
		let (_stop_tx, stop_rx) = mpsc::channel::<()>();
		let (emit_tx, emit_rx) = mpsc::channel::<Vec<String>>();

		let handle = thread::spawn(move || {
			run_debounce_loop(event_rx, stop_rx, "/v/".to_string(), move |paths| {
				let _ = emit_tx.send(paths);
			});
		});

		event_tx.send("/v/dir".to_string()).unwrap();
		event_tx.send("/v/dir/file.md".to_string()).unwrap();
		drop(event_tx);

		let emitted = emit_rx
			.recv_timeout(Duration::from_secs(2))
			.expect("expected emit");
		assert_eq!(emitted, vec!["/v/dir/file.md".to_string()]);
		handle.join().unwrap();
	}

	#[test]
	fn debounce_no_emit_when_buffer_empty() {
		let (event_tx, event_rx) = mpsc::channel::<String>();
		let (_stop_tx, stop_rx) = mpsc::channel::<()>();
		let (emit_tx, emit_rx) = mpsc::channel::<Vec<String>>();

		let handle = thread::spawn(move || {
			run_debounce_loop(event_rx, stop_rx, "/v/".to_string(), move |paths| {
				let _ = emit_tx.send(paths);
			});
		});

		// Send only hidden paths — buffer never accumulates anything.
		event_tx.send("/v/.git/HEAD".to_string()).unwrap();
		drop(event_tx);

		// 1s should be plenty for the loop to time out + exit without emitting.
		assert!(
			emit_rx.recv_timeout(Duration::from_secs(1)).is_err(),
			"should NOT have emitted"
		);
		handle.join().unwrap();
	}

	#[test]
	fn debounce_stop_signal_exits_loop() {
		let (_event_tx, event_rx) = mpsc::channel::<String>();
		let (stop_tx, stop_rx) = mpsc::channel::<()>();
		let (emit_tx, _emit_rx) = mpsc::channel::<Vec<String>>();

		let handle = thread::spawn(move || {
			run_debounce_loop(event_rx, stop_rx, "/v/".to_string(), move |paths| {
				let _ = emit_tx.send(paths);
			});
		});

		// Give the loop a moment to enter the recv_timeout state.
		thread::sleep(Duration::from_millis(100));
		stop_tx.send(()).unwrap();
		// Wait for the loop to see the signal on its next tick.
		handle
			.join()
			.expect("loop should exit after stop signal");
	}

	#[test]
	fn debounce_hidden_events_do_not_delay_real_files() {
		let (event_tx, event_rx) = mpsc::channel::<String>();
		let (_stop_tx, stop_rx) = mpsc::channel::<()>();
		let (emit_tx, emit_rx) = mpsc::channel::<Vec<String>>();

		let handle = thread::spawn(move || {
			run_debounce_loop(event_rx, stop_rx, "/v/".to_string(), move |paths| {
				let _ = emit_tx.send(paths);
			});
		});

		// Real file enters buffer first
		event_tx.send("/v/note.md".to_string()).unwrap();
		// Burst of hidden events — should NOT reset debounce timer
		for i in 0..20 {
			thread::sleep(Duration::from_millis(30));
			event_tx
				.send(format!("/v/.git/objects/{}", i))
				.unwrap();
		}
		drop(event_tx);

		// Real file should emit within ~1s despite hidden event burst
		let emitted = emit_rx
			.recv_timeout(Duration::from_secs(2))
			.expect("real file should emit without being delayed by hidden events");
		assert!(emitted.contains(&"/v/note.md".to_string()));
		handle.join().unwrap();
	}

	#[test]
	fn debounce_sustained_hidden_stream_does_not_starve_real_file() {
		// Regression (Audit 2026-06-01, P1): a hidden-dir event stream
		// arriving faster than the debounce window used to keep
		// `recv_timeout` returning `Ok` before it ever timed out, so the
		// only flush path (the old `Timeout` arm) never ran and a buffered
		// real edit was never emitted until the stream stopped. A nested
		// `.git`, a sync client, or our own `.kokobrain/` DB-WAL writes
		// during indexing reproduce this. The loop must now flush on a
		// deadline measured from the last REAL event, regardless of the
		// ongoing hidden noise.
		//
		// Unlike `debounce_hidden_events_do_not_delay_real_files`, the
		// sender here is kept ALIVE past the assertion (a background pump
		// thread keeps streaming), so the emit cannot come from the
		// `Disconnected` final flush — it must come from the debounce
		// deadline. Against the pre-fix loop this test times out and fails.
		let (event_tx, event_rx) = mpsc::channel::<String>();
		let (stop_tx, stop_rx) = mpsc::channel::<()>();
		let (emit_tx, emit_rx) = mpsc::channel::<Vec<String>>();

		let handle = thread::spawn(move || {
			run_debounce_loop(event_rx, stop_rx, "/v/".to_string(), move |paths| {
				let _ = emit_tx.send(paths);
			});
		});

		// Real edit enters the buffer first.
		event_tx.send("/v/note.md".to_string()).unwrap();

		// Pump hidden-dir events every 100 ms (< 500 ms debounce) WITHOUT
		// ever stopping or dropping the sender — models a `.git`/sync/
		// DB-WAL churn loop. Stops when the loop's receiver goes away.
		let pump_tx = event_tx.clone();
		let pump = thread::spawn(move || {
			for i in 0..30 {
				if pump_tx
					.send(format!("/v/.kokobrain/kokobrain.db-wal-{}", i))
					.is_err()
				{
					break;
				}
				thread::sleep(Duration::from_millis(100));
			}
		});

		// With the bug this times out (the real file is starved). Fixed:
		// `note.md` flushes ~500 ms after it entered while hidden events
		// are still streaming.
		let emitted = emit_rx
			.recv_timeout(Duration::from_secs(2))
			.expect("real file must emit while a hidden stream is still active");
		assert!(emitted.contains(&"/v/note.md".to_string()));

		// Cleanup: stop the loop, drop our sender; the pump exits once the
		// loop's receiver is gone (its sends start failing).
		let _ = stop_tx.send(());
		drop(event_tx);
		pump.join().unwrap();
		handle.join().unwrap();
	}

	// ---------- payload serialization ----------

	#[test]
	fn payload_serializes_with_camel_case() {
		let payload = VaultFilesChangedPayload {
			paths: vec!["/v/a.md".to_string()],
		};
		let json = serde_json::to_string(&payload).unwrap();
		// The payload itself only has one field but rename_all=camelCase
		// is in place defensively for future fields. The current `paths`
		// is already lowercase.
		assert!(json.contains("\"paths\""));
		assert!(json.contains("/v/a.md"));
	}
}
