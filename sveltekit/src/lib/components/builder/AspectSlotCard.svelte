<script lang="ts">
	import { portal } from '$lib/actions/portal';
	import ClassIcon from '$lib/components/ui/ClassIcon.svelte';
	import { RARITY_COLORS } from '$lib/theme/colors';
	import type { ClassType } from '$lib/data/items';
	import type { ParsedAspect } from '$lib/data/parser';

	let {
		index,
		classAspects,
		selectedAspects,
		onSelect
	}: {
		index: number;
		classAspects: ParsedAspect[];
		selectedAspects: (ParsedAspect | null)[];
		onSelect: (index: number, aspect: ParsedAspect | null) => void;
	} = $props();

	let searching = $state(false);
	let query = $state('');
	let dropdownPos = $state<{ top: number; left: number; width: number } | null>(null);
	let inputEl: HTMLInputElement | undefined;
	let buttonEl: HTMLButtonElement | undefined;
	let dropdownEl: HTMLDivElement | undefined;

	const currentAspect = $derived(selectedAspects[index]);

	const mythicSelectedElsewhere = $derived(
		selectedAspects.some((a, i) => i !== index && a?.rarity === 'mythic')
	);

	const results = $derived.by(() => {
		if (!searching) return [];
		const q = query.toLowerCase().trim();
		return classAspects
			.filter((a) => {
				if (selectedAspects.some((sel, i) => i !== index && sel?.name === a.name)) return false;
				return !q || a.name.toLowerCase().includes(q);
			})
			.slice(0, 30);
	});

	function openSearch() {
		if (buttonEl) {
			const rect = buttonEl.getBoundingClientRect();
			dropdownPos = { top: rect.bottom + 2, left: rect.left, width: rect.width };
		}
		searching = true;
	}

	$effect(() => {
		if (!searching) return;
		const id = setTimeout(() => inputEl?.focus(), 50);
		return () => clearTimeout(id);
	});

	$effect(() => {
		if (!searching) return;
		function handleClick(e: MouseEvent) {
			const target = e.target as Node;
			if (
				!inputEl?.contains(target) &&
				!dropdownEl?.contains(target) &&
				!buttonEl?.contains(target)
			) {
				searching = false;
				query = '';
			}
		}
		document.addEventListener('mousedown', handleClick);
		return () => document.removeEventListener('mousedown', handleClick);
	});
</script>

<div>
	<button
		bind:this={buttonEl}
		onclick={() => {
			if (currentAspect) onSelect(index, null);
			else openSearch();
		}}
		class="w-full cursor-pointer rounded-md p-2 text-left transition-colors duration-100 {currentAspect
			? 'panel-subtle hover:bg-surface-hover'
			: 'border border-solid border-white/[0.08] hover:border-white/[0.14] hover:bg-white/[0.03]'}"
		title={currentAspect
			? `${currentAspect.name} - Click to remove`
			: `Aspect ${index + 1} - Click to select`}
	>
		<span class="mb-0.5 block text-[10px] text-text-muted">Aspect {index + 1}</span>
		{#if currentAspect}
			<div>
				<div class="flex min-w-0 items-center gap-1.5">
					{#if currentAspect.class}
						<ClassIcon classType={currentAspect.class.toLowerCase() as ClassType} size={16} />
					{/if}
					<span
						class="block truncate text-xs font-medium"
						style="color: {RARITY_COLORS[currentAspect.rarity] || '#AAAAAA'};"
					>
						{currentAspect.name}
					</span>
				</div>
				{#if currentAspect.tiers.length > 0}
					<span class="mt-0.5 block truncate text-[10px] text-text-muted"
						>{currentAspect.tiers[0].description}</span
					>
				{/if}
			</div>
		{:else}
			<span class="text-xs text-text-muted">Select Aspect</span>
		{/if}
	</button>

	{#if searching && dropdownPos}
		<div
			use:portal
			bind:this={dropdownEl}
			class="fixed overflow-hidden rounded-lg border border-border bg-bg-deep shadow-xl"
			style="top: {dropdownPos.top}px; left: {dropdownPos.left}px; width: {dropdownPos.width}px; min-width: 200px; z-index: var(--z-dropdown);"
		>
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
				placeholder="Search aspects..."
				class="w-full border-b border-border bg-transparent px-2 py-1.5 text-xs text-text-primary placeholder-text-muted outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
			/>
			{#if results.length > 0}
				<div class="max-h-[220px] overflow-y-auto">
					{#each results as aspect (aspect.id)}
						{@const isMythicBlocked = aspect.rarity === 'mythic' && mythicSelectedElsewhere}
						<button
							type="button"
							disabled={isMythicBlocked}
							class="w-full px-2 py-1.5 text-left text-xs transition-colors {isMythicBlocked
								? 'cursor-not-allowed opacity-30'
								: 'cursor-pointer hover:bg-surface-hover'}"
							onclick={() => {
								if (!isMythicBlocked) {
									onSelect(index, aspect);
									searching = false;
									query = '';
								}
							}}
						>
							<div class="flex items-center gap-1.5">
								<span
									class="w-[2px] shrink-0 self-stretch rounded-full"
									style="background-color: {RARITY_COLORS[aspect.rarity] || '#AAAAAA'};"
								></span>
								{#if aspect.class}
									<ClassIcon classType={aspect.class.toLowerCase() as ClassType} size={16} />
								{/if}
								<div class="min-w-0">
									<span
										style="color: {RARITY_COLORS[aspect.rarity] || '#AAAAAA'};"
										class="block truncate">{aspect.name}</span
									>
									{#if aspect.tiers.length > 0}
										<span class="block truncate text-[10px] text-text-muted"
											>{aspect.tiers[0].description}</span
										>
									{/if}
								</div>
								{#if isMythicBlocked}
									<span class="ml-auto shrink-0 text-[9px] text-text-muted">max 1</span>
								{/if}
							</div>
						</button>
					{/each}
				</div>
			{/if}
			{#if results.length === 0 && query}
				<div class="px-2 py-2 text-xs text-text-muted">No aspects found</div>
			{/if}
		</div>
	{/if}
</div>
