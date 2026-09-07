import { cubicOut } from 'svelte/easing';
import type { TransitionConfig } from 'svelte/transition';

/**
 * Dropdown-panel enter/exit: opacity + y(-8px) + scaleY(0.95), transform-origin top.
 * Matches the Framer Motion transition used by the React `Dropdown`/`NavDropdown`.
 */
export function dropdownSlide(node: HTMLElement): TransitionConfig {
	const existingTransform = getComputedStyle(node).transform;
	const transform = existingTransform === 'none' ? '' : existingTransform;

	return {
		duration: 150,
		easing: cubicOut,
		css: (t) => `
			transform-origin: top;
			opacity: ${t};
			transform: ${transform} translateY(${(1 - t) * -8}px) scaleY(${0.95 + t * 0.05});
		`
	};
}

/**
 * Modal-panel enter/exit: opacity + scale(0.95) + y(10px).
 * Matches the Framer Motion transition used by the React `Modal`.
 */
export function modalPanel(node: HTMLElement): TransitionConfig {
	const existingTransform = getComputedStyle(node).transform;
	const transform = existingTransform === 'none' ? '' : existingTransform;

	return {
		duration: 200,
		easing: cubicOut,
		css: (t) => `
			opacity: ${t};
			transform: ${transform} translateY(${(1 - t) * 10}px) scale(${0.95 + t * 0.05});
		`
	};
}
