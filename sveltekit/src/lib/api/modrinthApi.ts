// Modrinth's public project API is CORS-open (access-control-allow-origin: *),
// so this fetches directly from the browser — no proxy needed.
const MODRINTH_PROJECT = 'https://api.modrinth.com/v2/project/wynnextras';

export interface ModrinthProject {
	downloads: number | null;
	/** First listed mod loader, capitalized (e.g. "Fabric"). */
	loader: string | null;
	/** Newest supported Minecraft version (e.g. "1.21.11"). */
	gameVersion: string | null;
}

let cached: Promise<ModrinthProject | null> | undefined;

/** Download count, loader and latest game version of the WynnExtras mod, or null if the fetch fails. */
export function fetchModrinthProject(): Promise<ModrinthProject | null> {
	if (!cached) {
		cached = fetch(MODRINTH_PROJECT)
			.then((res) => {
				if (!res.ok) throw new Error(`Failed to fetch Modrinth project: ${res.status}`);
				return res.json();
			})
			.then((data) => {
				const loader = Array.isArray(data.loaders) ? data.loaders[0] : undefined;
				const version = Array.isArray(data.game_versions) ? data.game_versions.at(-1) : undefined;
				return {
					downloads: typeof data.downloads === 'number' ? data.downloads : null,
					loader: typeof loader === 'string' ? loader[0].toUpperCase() + loader.slice(1) : null,
					gameVersion: typeof version === 'string' ? version : null
				};
			})
			.catch(() => {
				cached = undefined;
				return null;
			});
	}
	return cached;
}
