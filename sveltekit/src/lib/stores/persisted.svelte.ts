import { browser } from '$app/environment';

/**
 * Loads `key` from localStorage (if present) and calls `apply` with the
 * parsed value, then subscribes `getSnapshot` to changes and writes them
 * back to localStorage. Mirrors Zustand's `persist` middleware for a
 * Svelte 5 rune-based store class.
 *
 * `migrate` runs on load only, before `apply`, mirroring Zustand persist's
 * `version`/`migrate` option (bump `version` whenever the persisted shape
 * changes incompatibly).
 */
export function persisted<T>(
	key: string,
	version: number,
	getSnapshot: () => T,
	apply: (value: T) => void,
	migrate?: (value: Partial<T> & Record<string, unknown>, fromVersion: number) => T
) {
	if (!browser) return;

	try {
		const raw = localStorage.getItem(key);
		if (raw) {
			const parsed = JSON.parse(raw) as { state: T; version: number };
			const value = migrate ? migrate(parsed.state as never, parsed.version ?? 0) : parsed.state;
			apply(value);
		}
	} catch (err) {
		console.error(`[persisted] failed to load "${key}"`, err);
	}

	$effect.root(() => {
		$effect(() => {
			const snapshot = getSnapshot();
			try {
				localStorage.setItem(key, JSON.stringify({ state: snapshot, version }));
			} catch (err) {
				console.error(`[persisted] failed to save "${key}"`, err);
			}
		});
	});
}
