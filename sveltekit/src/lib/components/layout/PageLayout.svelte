<script lang="ts">
	import type { Snippet } from 'svelte';
	import Navbar from './Navbar.svelte';
	import { themeStore } from '$lib/stores/themeStore.svelte';
	import { loadGameData } from '$lib/data/useLoadData.svelte';

	let { isLegacy = false, children }: { isLegacy?: boolean; children: Snippet } = $props();

	$effect(() => {
		loadGameData(isLegacy ? 'legacy' : 'production');
	});

	const isDark = $derived(themeStore.theme === 'dark');
</script>

<a
	href="#main-content"
	class="fixed top-2 left-2 -translate-y-24 rounded-lg border border-accent/60 bg-bg-deep px-4 py-2 text-sm font-medium text-accent transition-transform duration-150 focus:translate-y-0"
	style="z-index: var(--z-toast);"
>
	Skip to content
</a>

<div class="relative min-h-screen bg-bg-base">
	<!-- Background ambience — neutral warm light-from-above, no colored shapes -->
	{#if isDark}
		<div
			class="pointer-events-none fixed inset-0"
			style="background: radial-gradient(ellipse 90% 50% at 70% 0%, rgba(237, 230, 220, 0.03) 0%, transparent 60%);"
		></div>
	{/if}

	<Navbar />

	<div id="main-content" class="relative z-10 pt-16">
		{@render children()}
	</div>
</div>
