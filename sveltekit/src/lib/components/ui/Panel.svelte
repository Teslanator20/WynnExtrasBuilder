<script lang="ts">
	import type { Snippet } from 'svelte';
	import { hexToRgb } from '$lib/theme/colors';

	/** Build a many-stop gradient to prevent 8-bit banding on subtle fades.
	 *  Layers the tint on top of the panel base color so there's no cutoff. */
	function smoothGradient(rgb: string, maxAlpha: number, steps = 24): string {
		const stops: string[] = [];
		for (let i = 0; i <= steps; i++) {
			const t = i / steps;
			// ease-in: color stays strong, fades toward the end
			const alpha = maxAlpha * (1 - t * t);
			stops.push(`rgba(${rgb},${alpha.toFixed(4)}) ${(t * 100).toFixed(1)}%`);
		}
		return stops.join(',');
	}

	type Glow = 'none' | 'subtle' | 'medium' | 'strong';
	type Padding = 'sm' | 'md' | 'lg';

	const paddingMap: Record<Padding, string> = { sm: 'p-3', md: 'p-5', lg: 'p-8' };
	const glowMap: Record<Glow, string> = {
		none: 'none',
		subtle: 'var(--shadow-raised)',
		medium: 'var(--shadow-raised)',
		strong: 'var(--shadow-raised-lg)'
	};

	let {
		children,
		class: className = '',
		style = '',
		glow = 'none',
		hoverable = false,
		padding = 'md',
		onclick,
		glowColor
	}: {
		children: Snippet;
		class?: string;
		style?: string;
		glow?: Glow;
		hoverable?: boolean;
		padding?: Padding;
		onclick?: () => void;
		glowColor?: string;
	} = $props();

	let hovered = $state(false);

	const baseClasses = $derived(`panel rounded-lg ${paddingMap[padding]} ${className}`);
	const rgb = $derived(glowColor ? hexToRgb(glowColor) : undefined);

	const restStyle = $derived(
		rgb
			? `border-color: rgba(${rgb}, 0.22); background: linear-gradient(to right, ${smoothGradient(rgb, 0.13)}), var(--color-surface); box-shadow: 0 0 12px rgba(${rgb}, 0.08), inset 0 1px 0 rgba(${rgb}, 0.06);`
			: `box-shadow: ${glow !== 'none' ? glowMap[glow] : 'none'};`
	);

	const hoverStyle = $derived(
		rgb
			? `border-color: rgba(${rgb}, 0.38); box-shadow: 0 0 20px rgba(${rgb}, 0.18), 0 4px 12px rgba(${rgb}, 0.10), inset 0 1px 0 rgba(${rgb}, 0.08); transform: translateY(-2px);`
			: `border-color: var(--color-border-strong); box-shadow: var(--shadow-raised); transform: translateY(-2px);`
	);
</script>

{#if hoverable}
	<div
		class={baseClasses}
		style="transition: border-color var(--dur-base) var(--ease-out-soft), box-shadow var(--dur-base) var(--ease-out-soft), transform var(--dur-base) var(--ease-out-soft); {hovered
			? hoverStyle
			: restStyle} {style}"
		onmouseenter={() => (hovered = true)}
		onmouseleave={() => (hovered = false)}
		{onclick}
		role={onclick ? 'button' : undefined}
		tabindex={onclick ? 0 : undefined}
	>
		{@render children()}
	</div>
{:else}
	<div class={baseClasses} style="box-shadow: {glow !== 'none' ? glowMap[glow] : 'none'}; {style}">
		{@render children()}
	</div>
{/if}
