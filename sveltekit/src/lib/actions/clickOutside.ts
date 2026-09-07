import type { Action } from 'svelte/action';

/** Calls the given callback on any pointerdown outside `node`. */
export const clickOutside: Action<HTMLElement, () => void> = (node, onOutside) => {
	function handlePointerDown(e: PointerEvent) {
		if (!node.contains(e.target as Node)) onOutside?.();
	}

	document.addEventListener('pointerdown', handlePointerDown);

	return {
		update(newOnOutside) {
			onOutside = newOnOutside;
		},
		destroy() {
			document.removeEventListener('pointerdown', handlePointerDown);
		}
	};
};
