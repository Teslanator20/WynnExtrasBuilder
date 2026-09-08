// Modrinth's public project API is CORS-open (access-control-allow-origin: *),
// so this fetches directly from the browser — no proxy needed.
const MODRINTH_PROJECT = 'https://api.modrinth.com/v2/project/wynnextras';

let cached: Promise<number | null> | undefined;

/** Live download count for the WynnExtras mod, or null if the fetch fails. */
export function fetchModrinthDownloads(): Promise<number | null> {
	if (!cached) {
		cached = fetch(MODRINTH_PROJECT)
			.then((res) => {
				if (!res.ok) throw new Error(`Failed to fetch Modrinth project: ${res.status}`);
				return res.json();
			})
			.then((data) => (typeof data.downloads === 'number' ? data.downloads : null))
			.catch(() => {
				cached = undefined;
				return null;
			});
	}
	return cached;
}
