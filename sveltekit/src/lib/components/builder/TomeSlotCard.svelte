<script lang="ts">
	import { buildStore } from '$lib/stores/buildStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { getTomeSlotLabel, type TomeSlot } from '$lib/data/tomes';
	import { RARITY_COLORS, RARITY_TEXT_COLORS } from '$lib/theme/colors';

	let { slot }: { slot: TomeSlot } = $props();

	const TOME_RARITY_ORDER: Record<string, number> = {
		mythic: 0,
		fabled: 1,
		legendary: 2,
		rare: 3,
		unique: 4,
		set: 5,
		normal: 6
	};

	function slotToTomeTypes(s: TomeSlot): string[] {
		if (s === 'weapon_tome_1') return ['weaponTome'];
		if (s === 'armor_tome_1') return ['armorTome'];
		if (s === 'guild_tome_1') return ['guildTome'];
		if (s === 'guild_tome_2') return ['mobXpTome'];
		if (s === 'guild_tome_3') return ['dungeonXpTome'];
		if (s === 'guild_tome_4') return ['gatherXpTome'];
		if (s === 'guild_tome_5') return ['lootrunTome'];
		return ['guildTome', 'mobXpTome', 'dungeonXpTome', 'gatherXpTome', 'lootrunTome'];
	}

	let searching = $state(false);
	let query = $state('');
	let inputEl: HTMLInputElement | undefined;
	let containerEl: HTMLDivElement | undefined;

	const tomeName = $derived(buildStore.tomes[slot]);
	const label = getTomeSlotLabel(slot);
	const validTypes = $derived(slotToTomeTypes(slot));

	const selectedTome = $derived(tomeName ? dataStore.tomes.find((t) => t.name === tomeName) : null);

	const results = $derived.by(() => {
		if (!searching) return [];
		const allResults = validTypes.flatMap((t) => dataStore.searchTomes(query, t));
		const seen = new Set<string>();
		return allResults
			.filter((t) => {
				if (seen.has(t.name)) return false;
				seen.add(t.name);
				return true;
			})
			.sort((a, b) => {
				const ra = TOME_RARITY_ORDER[a.rarity] ?? 99;
				const rb = TOME_RARITY_ORDER[b.rarity] ?? 99;
				if (ra !== rb) return ra - rb;
				return b.level - a.level;
			})
			.slice(0, 20);
	});

	$effect(() => {
		if (searching) setTimeout(() => inputEl?.focus(), 50);
	});

	$effect(() => {
		if (!searching) return;
		function handleClick(e: MouseEvent) {
			if (containerEl && !containerEl.contains(e.target as Node)) {
				searching = false;
				query = '';
			}
		}
		document.addEventListener('mousedown', handleClick);
		return () => document.removeEventListener('mousedown', handleClick);
	});

	const isFilled = $derived(tomeName !== null);
</script>

{#if searching}
	<div bind:this={containerEl} class="relative">
		<input
			bind:this={inputEl}
			type="text"
			bind:value={query}
			onkeydown={(e) => {
				if (e.key === 'Escape') {
					searching = false;
					query = '';
				}
			}}
			placeholder={`Search ${label}...`}
			class="w-full rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-text-primary placeholder-text-muted outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
		/>
		{#if results.length > 0}
			<div
				class="absolute top-full right-0 left-0 mt-1 max-h-[200px] overflow-hidden overflow-y-auto rounded-lg border border-border bg-bg-deep"
				style="z-index: var(--z-dropdown);"
			>
				{#each results as tome (tome.id)}
					<button
						type="button"
						class="flex w-full cursor-pointer items-center gap-1.5 px-2 py-1.5 text-left text-xs transition-colors hover:bg-surface-hover"
						onclick={() => {
							buildStore.setTome(slot, tome.name);
							searching = false;
							query = '';
						}}
					>
						<span
							class="w-[2px] shrink-0 self-stretch rounded-full"
							style="background-color: {RARITY_COLORS[tome.rarity] || '#AAAAAA'};"
						></span>
						<span style="color: {RARITY_TEXT_COLORS[tome.rarity] || '#AAAAAA'};" class="truncate"
							>{tome.displayName}</span
						>
					</button>
				{/each}
			</div>
		{/if}
	</div>
{:else}
	<button
		onclick={() => {
			if (isFilled) buildStore.setTome(slot, null);
			else searching = true;
		}}
		class="w-full cursor-pointer rounded-md p-1.5 text-left transition-colors duration-100 {isFilled
			? 'panel-subtle hover:bg-surface-hover'
			: 'border border-dashed border-border hover:border-accent/40 hover:bg-white/[0.03]'}"
		title={isFilled ? `${label}: ${tomeName} - Click to remove` : `${label} - Click to select`}
	>
		{#if isFilled}
			<span
				class="block truncate text-xs"
				style="color: {selectedTome
					? RARITY_TEXT_COLORS[selectedTome.rarity] || '#AAAAAA'
					: '#AAAAAA'};">{tomeName}</span
			>
		{:else}
			<div class="flex h-5 items-center justify-center gap-1 text-text-muted">
				<span class="text-sm leading-none">+</span>
				<span class="text-xs">Add tome</span>
			</div>
		{/if}
	</button>
{/if}
