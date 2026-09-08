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

<div class="text-center py-16 text-text-muted text-sm">
	<div class="flex justify-center mb-3"><LibIcon name="emptyFolder" size={40} /></div>
	<p class="mb-5">{empty ? emptyMsg : filteredMsg}</p>
	<div class="flex flex-wrap items-center justify-center gap-2">
		{#each ctas as cta, idx (cta.to)}
			<a
				href={cta.to}
				class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-accent/60 {idx ===
				0
					? 'bg-accent/15 border-accent/30 text-accent hover:bg-accent/25'
					: 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'}"
			>
				{cta.label}
			</a>
		{/each}
	</div>
</div>
