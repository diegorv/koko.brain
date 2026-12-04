// The app's loader rules for main.js, copied so a bad bundle fails here and
// not in the app: exactly one line starting with "export default", and the
// file must parse as a strict-mode function body. Parse only: nothing runs.
const EXPORT_DEFAULT = /^export\s+default\s+/m;
const EXPORT_DEFAULT_ALL = /^export\s+default\s+/gm;

/** Throws when `source` would not load as a mod's main.js. */
export function checkBundle(source, label) {
	const count = source.match(EXPORT_DEFAULT_ALL)?.length ?? 0;
	if (count !== 1) throw new Error(`${label}: the loader needs exactly one "export default" line, found ${count}`);
	const body = source.replace(EXPORT_DEFAULT, '__kokobrainModExports.default = ');
	try {
		new Function('__kokobrainModExports', `"use strict";${body}`);
	} catch (err) {
		throw new Error(`${label}: ${err.message}`);
	}
}

/** Throws when the manifest would not load (the main rules only). */
export function checkManifest(text, folder) {
	const m = JSON.parse(text);
	if (typeof m.id !== 'string' || m.id.length > 64 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(m.id)) throw new Error(`${folder}: manifest id must be lowercase letters and digits, joined by single hyphens`);
	if (m.id !== folder) throw new Error(`${folder}: manifest id "${m.id}" does not match the folder name`);
	if (typeof m.name !== 'string' || m.name === '') throw new Error(`${folder}: manifest name must be a non-empty string`);
	if (typeof m.version !== 'string' || m.version === '') throw new Error(`${folder}: manifest version must be a non-empty string`);
}
