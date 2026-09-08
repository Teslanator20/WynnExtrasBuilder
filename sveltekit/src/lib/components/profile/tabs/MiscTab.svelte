<script lang="ts">
	import { fly } from 'svelte/transition';
	import type { WynnPlayer } from '$lib/api/wynnApi';

	let { player }: { player: WynnPlayer } = $props();

	const g = $derived(player.globalData);
	const pvp = $derived(g.pvp);
	const killedMobs = $derived(
		g.killedMobs ?? Object.values(player.characters).reduce((s, c) => s + (c.mobsKilled ?? 0), 0)
	);
</script>

{#snippet statCard(icon: string, label: string, value: string | number, color = '#34D399')}
	<div in:fly={{ y: 6, duration: 200 }} class="panel rounded-xl px-4 py-4" style="border-color: {color}44;">
		<div class="flex items-center gap-2 mb-1">
			<span class="text-base">{icon}</span>
			<span class="text-text-muted text-xs">{label}</span>
		</div>
		<p class="text-text-primary font-bold text-lg tabular-nums">
			{typeof value === 'number' ? value.toLocaleString() : value}
		</p>
	</div>
{/snippet}

<div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
	{@render statCard('⚔', 'Wars', g.wars, '#FF5555')}
	{@render statCard('💀', 'Mobs Killed', killedMobs, '#FF5555')}
	{@render statCard('🎁', 'Chests Found', g.chestsFound, '#FFAA00')}
	{@render statCard('📜', 'Quests', g.completedQuests, '#55FF55')}
	{@render statCard('⏱', 'Playtime', `${Math.round(player.playtime)}h`, '#55AAFF')}
	{#if pvp}
		{@render statCard('🗡', 'PvP Kills', pvp.kills, '#FF55FF')}
		{@render statCard('💔', 'PvP Deaths', pvp.deaths, '#FF55FF')}
		{#if pvp.deaths > 0}
			{@render statCard('📊', 'K/D Ratio', (pvp.kills / pvp.deaths).toFixed(2), '#FFFF55')}
		{/if}
	{/if}
</div>
