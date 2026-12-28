import type { Action } from 'svelte/action';

interface RevealParams {
	/** Starting translateY offset in px (element slides up to 0). */
	y?: number;
	/** Transition duration in ms. */
	duration?: number;
	/** Transition delay in ms. */
	delay?: number;
	/** IntersectionObserver rootMargin — shrinks the trigger viewport, matching Framer's `viewport.margin`. */
	margin?: string;
}

/**
 * Slides an element up into place the first time it scrolls into view.
 * Replaces Framer Motion's `initial={{ y }} whileInView={{ y: 0 }} viewport={{ once: true, margin }}` pattern.
 */
export const revealOnView: Action<HTMLElement, RevealParams | undefined> = (node, params) => {
	const { y = 20, duration = 550, delay = 0, margin = '-80px' } = params ?? {};

	if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
		return {};
	}

	// Uses the standalone `translate` CSS property (not `transform`) so that any
	// `:hover` rule on `transform` in the component's own stylesheet still applies —
	// an inline `style.transform` would always win over a stylesheet `transform` rule.
	node.style.translate = `0 ${y}px`;
	node.style.transition = `translate ${duration}ms var(--ease-out-soft) ${delay}ms`;
	node.style.willChange = 'translate';

	const observer = new IntersectionObserver(
		([entry]) => {
			if (entry.isIntersecting) {
				node.style.translate = '0 0';
				observer.disconnect();
				// Once settled, hand the property back to the stylesheet so any
				// `:hover` rule targeting `translate`/`transform` on this element
				// can take over (an inline style always beats a stylesheet rule).
				node.addEventListener(
					'transitionend',
					() => {
						node.style.removeProperty('translate');
						node.style.removeProperty('transition');
						node.style.removeProperty('will-change');
					},
					{ once: true }
				);
			}
		},
		{ rootMargin: margin, threshold: 0 }
	);
	observer.observe(node);

	return {
		destroy() {
			observer.disconnect();
		}
	};
};
