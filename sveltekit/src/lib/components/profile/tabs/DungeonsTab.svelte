<script lang="ts">
	import type { WynnPlayer } from '$lib/api/wynnApi';

	const VALID_DUNGEONS = new Set([
		'Decrepit Sewers', 'Eldritch Outlook', 'Fallen Factory', "Galleon's Graveyard",
		'Ice Barrows', 'Infested Pit', 'Lost Sanctuary', 'Sand-Swept Tomb',
		'Timelost Sanctum', 'Undergrowth Ruins', 'Underworld Crypt',
		'Corrupted Decrepit Sewers', "Corrupted Galleon's Graveyard",
		'Corrupted Ice Barrows', 'Corrupted Infested Pit', 'Corrupted Lost Sanctuary',
		'Corrupted Sand-Swept Tomb', 'Corrupted Undergrowth Ruins', 'Corrupted Underworld Crypt'
	]);

	let { player }: { player: WynnPlayer } = $props();

	const dungeonList = $derived(player.globalData.dungeons?.list ?? {});
	const entries = $derived(
		Object.entries(dungeonList)
			.filter(([name]) => VALID_DUNGEONS.has(name))
			.sort((a, b) => b[1] - a[1])
	);
	const normal = $derived(entries.filter(([name]) => !name.startsWith('Corrupted')));
	const corrupted = $derived(entries.filter(([name]) => name.startsWith('Corrupted')));
	const total = $derived(entries.reduce((s, [, v]) => s + v, 0));
</script>

<div class="space-y-4">
	<div
		class="flex items-center justify-between p-4 rounded-xl"
		style="background: rgba(85,255,255,0.06); border: 1px solid rgba(85,255,255,0.2);"
	>
		<span class="font-medium text-text-secondary">Total Completions</span>
		<span
			class="text-3xl font-bold tabular-nums"
			style="color: #55FFFF; text-shadow: 0 0 20px rgba(85,255,255,0.4);"
		>
			{total}
		</span>
	</div>

	{#if entries.length === 0}
		<p class="text-center py-4 text-sm text-text-secondary">No dungeon completions recorded.</p>
	{/if}

	{#if normal.length > 0}
		<div>
			<p class="text-xs uppercase tracking-wider font-medium mb-2 text-text-secondary">Normal</p>
			<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
				{#each normal as [name, count] (name)}
					<div
						class="panel rounded-lg px-4 py-2.5 flex items-center justify-between"
						style="border-left: 2px solid rgba(85,255,255,0.3);"
					>
						<span class="text-sm text-text-primary">{name}</span>
						<span class="font-bold tabular-nums text-sm" style="color: #55FFFF;">{count}&times;</span>
					</div>
				{/each}
			</div>
		</div>
	{/if}

	{#if corrupted.length > 0}
		<div>
			<p class="text-xs uppercase tracking-wider font-medium mb-2 text-text-secondary">
				Corrupted
			</p>
			<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
				{#each corrupted as [name, count] (name)}
					<div
						class="panel rounded-lg px-4 py-2.5 flex items-center justify-between"
						style="border-left: 2px solid rgba(255,85,85,0.35);"
					>
						<span class="text-sm text-text-primary">{name.replace('Corrupted ', '')}</span>
						<span class="font-bold tabular-nums text-sm" style="color: #FF5555;">{count}&times;</span>
					</div>
				{/each}
			</div>
		</div>
	{/if}
</div>
