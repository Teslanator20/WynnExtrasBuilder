import type { Action } from 'svelte/action';

/** Moves `node` to `target` (default `document.body`) while mounted. */
export const portal: Action<HTMLElement, HTMLElement | undefined> = (node, target) => {
	(target ?? document.body).appendChild(node);

	return {
		update(newTarget) {
			(newTarget ?? document.body).appendChild(node);
		},
		destroy() {
			node.remove();
		}
	};
};
