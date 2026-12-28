<script lang="ts">
	import LibIcon from './LibIcon.svelte';

	type Tab = 'builds' | 'items' | 'recipes';

	const EMPTY_CTA: Record<Tab, { to: string; label: string }[]> = {
		builds: [
			{ to: '/builder', label: 'Open Builder →' },
			{ to: '/browse', label: 'Browse public builds' }
		],
		items: [{ to: '/atlas', label: 'Open the Atlas →' }],
		recipes: [{ to: '/crafter', label: 'Open Crafter →' }]
	};

	let {
		empty,
		emptyMsg,
		filteredMsg,
		tab
	}: {
		empty: boolean;
		emptyMsg: string;
		filteredMsg: string;
		tab: Tab;
	} = $props();

	const ctas = $derived(EMPTY_CTA[tab]);
</script>

<div class="py-16 text-center text-sm text-text-muted">
	<div class="mb-3 flex justify-center"><LibIcon name="emptyFolder" size={40} /></div>
	<p class="mb-5">{empty ? emptyMsg : filteredMsg}</p>
	<div class="flex flex-wrap items-center justify-center gap-2">
		{#each ctas as cta, idx (cta.to)}
			<a
				href={cta.to}
				class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/60 {idx ===
				0
					? 'border-accent/30 bg-accent/15 text-accent hover:bg-accent/25'
					: 'border-border bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary'}"
			>
				{cta.label}
			</a>
		{/each}
	</div>
</div>
