<script lang="ts">
	import { page } from '$app/stores';
	import { clickOutside } from '$lib/actions/clickOutside';
	import { escapeKey } from '$lib/actions/escapeKey';
	import { dropdownSlide } from '$lib/actions/transitions';

	type NavChild = { to: string; label: string };

	let {
		entry,
		isActive
	}: {
		entry: { label: string; children: readonly NavChild[] };
		isActive: (to: string) => boolean;
	} = $props();

	let open = $state(false);
	const groupActive = $derived(entry.children.some((c) => isActive(c.to)));

	$effect(() => {
		void $page.url.pathname;
		open = false;
	});
</script>

<div class="relative" use:clickOutside={() => (open = false)} use:escapeKey={() => (open = false)}>
	<button
		type="button"
		onclick={() => (open = !open)}
		aria-expanded={open}
		aria-haspopup="menu"
		class="flex cursor-pointer items-center gap-1 rounded-md px-3 py-1.5 font-pixel text-sm tracking-wide whitespace-nowrap transition-colors duration-200 {groupActive ||
		open
			? 'bg-surface-hover text-text-primary'
			: 'text-text-muted hover:text-text-primary'}"
	>
		{entry.label}
		<svg
			class="h-3 w-3 transition-transform duration-200"
			style="transform: {open ? 'rotate(180deg)' : 'rotate(0deg)'};"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2.5"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<polyline points="6 9 12 15 18 9" />
		</svg>
	</button>
	{#if open}
		<div
			role="menu"
			class="absolute top-full left-0 mt-2 min-w-44 rounded-lg border border-border py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
			style="background: var(--dropdown-bg); z-index: var(--z-dropdown);"
			transition:dropdownSlide
		>
			{#each entry.children as child (child.to)}
				<a
					href={child.to}
					role="menuitem"
					class="block px-4 py-2 text-sm no-underline transition-colors {isActive(child.to)
						? 'bg-surface-hover text-text-primary'
						: 'text-text-secondary hover:bg-surface hover:text-text-primary'}"
				>
					{child.label}
				</a>
			{/each}
		</div>
	{/if}
</div>
