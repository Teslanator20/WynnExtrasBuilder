import type { Action } from 'svelte/action';

/** Calls the given callback when Escape is pressed while `node` is mounted. */
export const escapeKey: Action<HTMLElement, () => void> = (node, onEscape) => {
	function handleKeyDown(e: KeyboardEvent) {
		if (e.key === 'Escape') onEscape?.();
	}

	document.addEventListener('keydown', handleKeyDown);

	return {
		update(newOnEscape) {
			onEscape = newOnEscape;
		},
		destroy() {
			document.removeEventListener('keydown', handleKeyDown);
		}
	};
};
