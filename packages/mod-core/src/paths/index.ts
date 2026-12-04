/**
 * The vault-relative form of an absolute path; throws outside the vault. Collapses `//` and drops a
 * leading `/`: a folder setting with an edge slash produces them in app paths, and `ctx.vault` rejects both.
 */
export function toVaultPath(vaultRoot: string, absolute: string): string {
	const prefix = `${vaultRoot}/`;
	if (!absolute.startsWith(prefix)) throw new Error(`"${absolute}" is outside the vault`);
	return absolute.slice(prefix.length).replace(/\/{2,}/g, '/').replace(/^\//, '');
}
