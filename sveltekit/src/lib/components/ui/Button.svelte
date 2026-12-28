<script lang="ts">
	import type { Snippet } from 'svelte';

	type Variant = 'primary' | 'secondary' | 'ghost';
	type Size = 'sm' | 'md' | 'lg';

	const sizeClasses: Record<Size, string> = {
		sm: 'text-xs px-4 py-1.5',
		md: 'text-sm px-5 py-2',
		lg: 'text-base px-6 py-2.5'
	};

	const variantClasses: Record<Variant, string> = {
		primary: 'bg-accent text-on-accent font-semibold hover:bg-accent/90 active:bg-accent/80',
		secondary:
			'bg-transparent border border-border text-text-primary hover:border-accent/60 hover:bg-surface active:border-accent/80',
		ghost: 'bg-transparent text-text-primary hover:bg-surface-hover active:bg-surface'
	};

	let {
		children,
		variant = 'primary',
		size = 'md',
		class: className = '',
		disabled = false,
		as = 'button',
		href,
		target,
		rel,
		onclick
	}: {
		children: Snippet;
		variant?: Variant;
		size?: Size;
		class?: string;
		disabled?: boolean;
		as?: 'button' | 'a';
		href?: string;
		target?: string;
		rel?: string;
		onclick?: (e: MouseEvent) => void;
	} = $props();

	const classes = $derived(
		`btn-transition inline-flex items-center justify-center gap-2 rounded-lg cursor-pointer select-none no-underline ${sizeClasses[size]} ${variantClasses[variant]} ${disabled ? 'opacity-50 pointer-events-none' : ''} ${className}`
	);
</script>

{#if as === 'a'}
	<a
		href={disabled ? undefined : href}
		{target}
		{rel}
		class={classes}
		onclick={disabled ? undefined : onclick}
		role="button"
		aria-disabled={disabled}
		tabindex={disabled ? -1 : 0}
	>
		{@render children()}
	</a>
{:else}
	<button class={classes} {onclick} {disabled} type="button">
		{@render children()}
	</button>
{/if}

<style>
	.btn-transition {
		transition:
			background-color var(--dur-base) var(--ease-out-soft),
			border-color var(--dur-base) var(--ease-out-soft),
			color var(--dur-base) var(--ease-out-soft);
	}
</style>
