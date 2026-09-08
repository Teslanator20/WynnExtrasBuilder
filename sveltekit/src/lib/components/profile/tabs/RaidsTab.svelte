<script lang="ts">
	import type { WynnPlayer } from '$lib/api/wynnApi';

	const RAID_META: Record<string, { short: string; color: string }> = {
		'Nest of the Grootslangs': { short: 'NOTG', color: '#00AA00' },
		"Orphion's Nexus of Light": { short: 'NOL', color: '#55FFFF' },
		'The Canyon Colossus': { short: 'TCC', color: '#AAAAAA' },
		'The Nameless Anomaly': { short: 'TNA', color: '#AA00AA' }
	};

	let { player }: { player: WynnPlayer } = $props();

	const raidsGlobal = $derived(player.globalData.raids);
	const list = $derived(raidsGlobal?.list ?? {});
</script>

<div class="space-y-4">
	<div
		class="flex items-center justify-between p-4 rounded-xl"
		style="background: rgba(52, 211, 153,0.08); border: 1px solid rgba(52, 211, 153,0.2);"
	>
		<span class="font-medium text-text-secondary">Total Raids</span>
		<span class="text-3xl font-bold tabular-nums" style="color: var(--color-accent);">
			{raidsGlobal?.total ?? 0}
		</span>
	</div>

	<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
		{#each Object.entries(RAID_META) as [name, meta] (name)}
			{@const count = list[name] ?? 0}
			<div
				class="panel rounded-xl px-4 py-4"
				style="border: 1px solid {meta.color}{count > 0 ? '55' : '22'};"
			>
				<div class="flex items-center justify-between mb-2">
					<span
						class="text-xs font-bold px-2 py-0.5 rounded"
						style="color: {meta.color}; background: {meta.color}18; border: 1px solid {meta.color}44;"
					>
						{meta.short}
					</span>
					<span
						class="text-2xl font-bold tabular-nums {count > 0 ? '' : 'text-text-dim'}"
						style={count > 0 ? `color: ${meta.color}` : undefined}
					>
						{count}
					</span>
				</div>
				<p class="text-xs text-text-secondary">{name}</p>
			</div>
		{/each}
	</div>
</div>
