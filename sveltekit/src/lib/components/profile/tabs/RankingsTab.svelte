<script lang="ts">
	import type { WynnPlayer } from '$lib/api/wynnApi';

	function flattenRanking(
		raw: Record<string, number | Record<string, number>> | null | undefined
	): Record<string, number> {
		if (!raw) return {};
		const result: Record<string, number> = {};
		for (const [key, value] of Object.entries(raw)) {
			if (typeof value === 'number') {
				result[key] = value;
			} else if (value && typeof value === 'object') {
				for (const [sub, v] of Object.entries(value)) {
					if (typeof v === 'number') result[`${key}_${sub}`] = v;
				}
			}
		}
		return result;
	}

	function medalFor(rank: number) {
		if (rank === 1) return { emoji: '🥇', color: '#FFD700' };
		if (rank === 2) return { emoji: '🥈', color: '#C0C0C0' };
		if (rank === 3) return { emoji: '🥉', color: '#CD7F32' };
		if (rank <= 100) return { emoji: '🏅', color: '#FFAA00' };
		return null;
	}

	const RANKING_GROUPS: { heading: string; keys: { label: string; key: string }[] }[] = [
		{
			heading: 'Combat',
			keys: [
				{ label: 'Overall', key: 'COMBAT_GLOBAL' },
				{ label: 'Solo', key: 'COMBAT_SOLO' },
				{ label: 'Wars', key: 'WARS' },
				{ label: 'Content', key: 'CONTENT' }
			]
		},
		{
			heading: 'Raids',
			keys: [
				{ label: 'Overall', key: 'RAID_GLOBAL' },
				{ label: 'TCC', key: 'RAID_TCC' },
				{ label: 'NOTG', key: 'RAID_NOTG' },
				{ label: 'NOL', key: 'RAID_NOL' },
				{ label: 'TNA', key: 'RAID_TNA' }
			]
		},
		{
			heading: 'Professions',
			keys: [
				{ label: 'Overall', key: 'PROFESSION_GLOBAL' },
				{ label: 'Mining', key: 'PROFESSION_MINING' },
				{ label: 'Woodcutting', key: 'PROFESSION_WOODCUTTING' },
				{ label: 'Farming', key: 'PROFESSION_FARMING' },
				{ label: 'Fishing', key: 'PROFESSION_FISHING' },
				{ label: 'Scribing', key: 'PROFESSION_SCRIBING' },
				{ label: 'Jeweling', key: 'PROFESSION_JEWELING' },
				{ label: 'Alchemism', key: 'PROFESSION_ALCHEMISM' },
				{ label: 'Cooking', key: 'PROFESSION_COOKING' },
				{ label: 'Weaponsmithing', key: 'PROFESSION_WEAPONSMITHING' },
				{ label: 'Tailoring', key: 'PROFESSION_TAILORING' },
				{ label: 'Woodworking', key: 'PROFESSION_WOODWORKING' },
				{ label: 'Armouring', key: 'PROFESSION_ARMOURING' }
			]
		}
	];

	const ALL_KNOWN_KEYS = new Set(RANKING_GROUPS.flatMap((g) => g.keys.map((r) => r.key)));

	let { player }: { player: WynnPlayer } = $props();

	const flat = $derived(
		flattenRanking(player.ranking as Record<string, number | Record<string, number>> | null | undefined)
	);
	const hasAny = $derived(Object.keys(flat).length > 0);
	const unknownEntries = $derived(
		Object.entries(flat)
			.filter(([k]) => !ALL_KNOWN_KEYS.has(k))
			.sort((a, b) => a[1] - b[1])
	);
</script>

{#if !hasAny}
	<p class="text-center py-6 text-sm text-text-secondary">No rankings available.</p>
{:else}
	<div class="space-y-5">
		{#each RANKING_GROUPS as group (group.heading)}
			{@const visible = group.keys
				.filter((r) => flat[r.key] != null)
				.sort((a, b) => flat[a.key] - flat[b.key])}
			{#if visible.length > 0}
				<div>
					<p class="text-xs uppercase tracking-wider font-medium mb-2 text-text-secondary">
						{group.heading}
					</p>
					<div class="space-y-1.5">
						{#each visible as r (r.key)}
							{@const rank = flat[r.key]}
							{@const medal = medalFor(rank)}
							<div
								class="panel rounded-lg px-4 py-2.5 flex items-center justify-between"
								style={medal ? `border-left: 2px solid ${medal.color}55;` : undefined}
							>
								<span class="text-sm text-text-primary">{r.label}</span>
								<div class="flex items-center gap-2">
									{#if medal}
										<span class="text-base leading-none">{medal.emoji}</span>
									{/if}
									<span
										class="font-bold text-sm tabular-nums {medal ? '' : 'text-text-primary'}"
										style={medal ? `color: ${medal.color};` : undefined}
									>
										#{rank.toLocaleString()}
									</span>
								</div>
							</div>
						{/each}
					</div>
				</div>
			{/if}
		{/each}

		{#if unknownEntries.length > 0}
			<div>
				<p class="text-xs uppercase tracking-wider font-medium mb-2 text-text-secondary">Other</p>
				<div class="space-y-1.5">
					{#each unknownEntries as [key, rank] (key)}
						{@const medal = medalFor(rank)}
						{@const label = key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
						<div
							class="panel rounded-lg px-4 py-2.5 flex items-center justify-between"
							style={medal ? `border-left: 2px solid ${medal.color}55;` : undefined}
						>
							<span class="text-sm text-text-primary">{label}</span>
							<div class="flex items-center gap-2">
								{#if medal}
									<span class="text-base leading-none">{medal.emoji}</span>
								{/if}
								<span
									class="font-bold text-sm tabular-nums {medal ? '' : 'text-text-primary'}"
									style={medal ? `color: ${medal.color};` : undefined}
								>
									#{rank.toLocaleString()}
								</span>
							</div>
						</div>
					{/each}
				</div>
			</div>
		{/if}
	</div>
{/if}
