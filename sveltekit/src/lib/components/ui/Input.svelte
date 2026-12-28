<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		value = $bindable(''),
		placeholder,
		class: className = '',
		icon,
		onkeydown,
		onClear,
		autocomplete = 'off'
	}: {
		value?: string;
		placeholder?: string;
		class?: string;
		icon?: Snippet;
		onkeydown?: (e: KeyboardEvent) => void;
		onClear?: () => void;
		autocomplete?: HTMLInputElement['autocomplete'];
	} = $props();

	const hasRight = $derived(!!onClear && value.length > 0);
</script>

<div class="relative {className}">
	{#if icon}
		<div class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-muted">
			{@render icon()}
		</div>
	{/if}
	<input
		type="text"
		bind:value
		{onkeydown}
		{placeholder}
		{autocomplete}
		autocorrect="off"
		autocapitalize="off"
		spellcheck="false"
		class="w-full rounded-lg border border-border bg-surface text-sm text-text-primary placeholder-text-muted transition-colors duration-200 ease-out outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)] {icon
			? 'pl-10'
			: 'px-4'} {hasRight ? 'py-2.5 pr-8' : 'py-2.5 pr-4'}"
	/>
	{#if hasRight}
		<button
			type="button"
			onclick={onClear}
			class="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-text-muted transition-colors hover:text-text-primary"
			tabindex="-1"
		>
			<svg width="14" height="14" viewBox="0 0 14 14" fill="none">
				<path
					d="M3 3L11 11M11 3L3 11"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
				/>
			</svg>
		</button>
	{/if}
</div>
