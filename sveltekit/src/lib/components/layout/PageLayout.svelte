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

<div class="min-h-screen bg-bg-base relative">
	<!-- Background ambience — neutral warm light-from-above, no colored shapes -->
	{#if isDark}
		<div
			class="fixed inset-0 pointer-events-none"
			style="background: radial-gradient(ellipse 90% 50% at 70% 0%, rgba(237, 230, 220, 0.03) 0%, transparent 60%);"
		></div>
	{/if}

	<Navbar />

	<div class="relative z-10 pt-16">
		{@render children()}
	</div>
</div>
