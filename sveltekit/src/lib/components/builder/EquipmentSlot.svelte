<script lang="ts">
	import { goto } from '$app/navigation';
	import { portal } from '$lib/actions/portal';
	import type { EquipmentSlot as EquipmentSlotType } from '$lib/stores/buildStore.svelte';
	import { buildStore } from '$lib/stores/buildStore.svelte';
	import { favoritesStore } from '$lib/stores/favoritesStore.svelte';
	import { profileStore } from '$lib/stores/profileStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import ItemIcon from '$lib/components/ui/ItemIcon.svelte';
	import ItemSearch from './ItemSearch.svelte';
	import ItemTooltip from './ItemTooltip.svelte';
	import { RARITY_COLORS, RARITY_TEXT_COLORS } from '$lib/theme/colors';
	import { ELEMENT_COLORS } from '$lib/theme/elements';
	import { encodeCraftedWBHash } from '$lib/calc/encoding';
	import { getTomeSkillBonuses } from '$lib/calc/stats';
	import type { SkillPoints } from '$lib/data/items';

	let { slot, label }: { slot: EquipmentSlotType; label: string } = $props();

	let isSearchOpen = $state(false);
	let isHovered = $state(false);
	let tooltipPos = $state({ x: 0, y: 0 });
	let searchRect = $state({ x: 0, y: 0, width: 300 });
	let slotEl: HTMLDivElement | undefined;

	const item = $derived(buildStore.equipment[slot]);
	const powders = $derived(buildStore.powders[slot]);
	const craftedSource = $derived(buildStore.craftedSources[slot]);
	const isCrafted = $derived(item?.isCrafted ?? false);

	let isRenaming = $state(false);
	let renameValue = $state('');
	let renameInputEl: HTMLInputElement | undefined;

	const crHashEncoded = $derived(
		isCrafted && craftedSource ? encodeCraftedWBHash(craftedSource) : undefined
	);
	const isFavItem = $derived(
		item
			? isCrafted
				? favoritesStore.recipes.some((r) => r.crHash === crHashEncoded)
				: favoritesStore.items.some((i) => i.name === item.name)
			: false
	);

	function handleFavToggle(e: MouseEvent) {
		e.stopPropagation();
		if (!item) return;
		if (isCrafted && craftedSource && crHashEncoded) {
			const recipe = dataStore.recipes.find((r) => r.id === craftedSource.recipeId);
			favoritesStore.toggleRecipe(
				{
					recipeId: craftedSource.recipeId,
					name: item.displayName ?? item.name,
					skill: recipe?.skill ?? '',
					type: recipe?.type ?? item.type.toUpperCase(),
					crHash: crHashEncoded
				},
				profileStore.userId
			);
		} else {
			favoritesStore.toggleItem(item, undefined, profileStore.userId);
		}
	}

	function handleLoadRecipe(e: MouseEvent) {
		e.stopPropagation();
		if (!craftedSource) return;
		goto(`/crafter?import=${encodeURIComponent(encodeCraftedWBHash(craftedSource))}`);
	}

	function handleStartRename(e: MouseEvent) {
		e.stopPropagation();
		if (!item) return;
		renameValue = item.displayName || item.name;
		isRenaming = true;
		requestAnimationFrame(() => renameInputEl?.focus());
	}

	function handleCommitRename() {
		const trimmed = renameValue.trim();
		if (trimmed) buildStore.renameCraftedInSlot(slot, trimmed);
		isRenaming = false;
	}

	function handleRenameKeyDown(e: KeyboardEvent) {
		e.stopPropagation();
		if (e.key === 'Enter') handleCommitRename();
		else if (e.key === 'Escape') isRenaming = false;
	}

	const hasItem = $derived(item !== null);

	const effectiveSP = $derived.by((): SkillPoints => {
		const bonuses = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 };
		for (const equippedItem of Object.values(buildStore.equipment)) {
			if (!equippedItem) continue;
			for (const [skill, val] of Object.entries(equippedItem.skillBonuses)) {
				if (val) bonuses[skill as keyof SkillPoints] += val;
			}
		}
		const tomeBonuses = getTomeSkillBonuses(buildStore.tomes, dataStore.tomes);
		return {
			strength:
				buildStore.skillPoints.strength +
				bonuses.strength +
				buildStore.guildTomeSkillPoints.strength +
				tomeBonuses.strength,
			dexterity:
				buildStore.skillPoints.dexterity +
				bonuses.dexterity +
				buildStore.guildTomeSkillPoints.dexterity +
				tomeBonuses.dexterity,
			intelligence:
				buildStore.skillPoints.intelligence +
				bonuses.intelligence +
				buildStore.guildTomeSkillPoints.intelligence +
				tomeBonuses.intelligence,
			defense:
				buildStore.skillPoints.defense +
				bonuses.defense +
				buildStore.guildTomeSkillPoints.defense +
				tomeBonuses.defense,
			agility:
				buildStore.skillPoints.agility +
				bonuses.agility +
				buildStore.guildTomeSkillPoints.agility +
				tomeBonuses.agility
		};
	});

	const reqCheck = $derived.by(() => {
		if (!item) return { reqsMet: true, totalMissing: 0 };
		let missing = 0;
		for (const [skill, req] of Object.entries(item.skillReqs)) {
			if (!req || req <= 0) continue;
			// Self-boost rule: only positive bonuses from this item don't count toward its own req.
			// Negative bonuses are already reducing effectiveSP and must stay in the check.
			const ownBonus = Math.max(0, item.skillBonuses[skill as keyof SkillPoints] || 0);
			const effective = effectiveSP[skill as keyof SkillPoints] - ownBonus;
			const shortfall = Math.max(0, req - effective);
			missing += shortfall;
		}
		return { reqsMet: missing === 0, totalMissing: missing };
	});

	function updatePositions() {
		if (!slotEl) return;
		const rect = slotEl.getBoundingClientRect();
		// Tooltip: to the right of the slot, clamped to viewport
		const tooltipW = 280;
		const rawX = rect.right + 10;
		const x = rawX + tooltipW > window.innerWidth ? rect.left - tooltipW - 10 : rawX;
		const y = Math.max(0, Math.min(rect.top, window.innerHeight - 320));
		tooltipPos = { x, y };
		// Search: below the slot, fixed 300px wide
		searchRect = { x: rect.left, y: rect.bottom + 4, width: 300 };
	}

	function handleSlotClick() {
		updatePositions();
		isSearchOpen = !isSearchOpen;
	}

	function handleClear(e: MouseEvent) {
		e.stopPropagation();
		buildStore.clearEquipment(slot);
		isSearchOpen = false;
	}

	function handleMouseEnter() {
		updatePositions();
		isHovered = true;
	}
</script>

{#if hasItem && item}
	{@const rarityColor = RARITY_COLORS[item.rarity]}
	{@const rarityTextColor = RARITY_TEXT_COLORS[item.rarity]}
	{@const borderColor = reqCheck.reqsMet ? rarityColor : '#FF5555'}
	{@const maxPowders = item.powderSlots || 0}
	<div
		bind:this={slotEl}
		class="group relative"
		role="button"
		tabindex="0"
		onkeydown={(e) => {
			if (e.key === 'Enter' && !isRenaming) handleSlotClick();
		}}
		onmouseenter={handleMouseEnter}
		onmouseleave={() => (isHovered = false)}
	>
		<Panel
			hoverable
			padding="sm"
			class="cursor-pointer {!reqCheck.reqsMet ? 'ring-1 ring-red-500/40' : ''}"
			onclick={isRenaming ? undefined : handleSlotClick}
			glowColor={borderColor}
		>
			<div class="flex items-center gap-2">
				<div class="flex min-w-0 flex-1 items-center gap-2">
					<ItemIcon {item} class="h-6 w-6 shrink-0 rounded-sm" alt="" />
					<div class="min-w-0 flex-1">
						<div class="mb-0.5 text-[10px] tracking-wider text-text-dim uppercase">{label}</div>
						{#if isRenaming}
							<input
								bind:this={renameInputEl}
								bind:value={renameValue}
								onblur={handleCommitRename}
								onkeydown={handleRenameKeyDown}
								onclick={(e) => e.stopPropagation()}
								class="w-full border-b border-accent/60 bg-transparent pb-px text-sm font-medium outline-none focus:shadow-[var(--shadow-focus)]"
								style="color: {rarityTextColor};"
							/>
						{:else}
							<div class="truncate text-sm font-medium" style="color: {rarityTextColor};">
								{item.displayName || item.name}
							</div>
						{/if}
						<div class="mt-1 flex items-center gap-2">
							<span class="text-[10px] text-text-muted">Lv. {item.level}</span>
							{#if !reqCheck.reqsMet}
								<span class="text-[10px] font-medium text-red-400">-{reqCheck.totalMissing}</span>
							{/if}
							{#if maxPowders > 0}
								<div class="flex items-center gap-0.5">
									{#each Array(maxPowders) as _, i (i)}
										{@const powder = powders?.[i]}
										<span
											class="h-1.5 w-1.5 rounded-full"
											style="background-color: {powder
												? ELEMENT_COLORS[powder.element]
												: 'var(--color-surface-hover)'};"
										></span>
									{/each}
								</div>
							{/if}
						</div>
					</div>
				</div>
				{#if isCrafted}
					<button
						type="button"
						onclick={handleStartRename}
						class="shrink-0 cursor-pointer p-1.5 text-text-dim transition-colors duration-150 group-hover:text-text-muted hover:!text-accent"
						aria-label="Rename item"
						title="Rename item"
					>
						<svg
							width="13"
							height="13"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="1.5"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
							<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
						</svg>
					</button>
				{/if}
				{#if isCrafted && craftedSource}
					<button
						type="button"
						onclick={handleLoadRecipe}
						class="shrink-0 cursor-pointer p-1.5 text-text-dim transition-colors duration-150 group-hover:text-text-muted hover:!text-accent"
						aria-label="Load recipe in Crafter"
						title="Load recipe in Crafter"
					>
						<svg
							width="13"
							height="13"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="1.5"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path
								d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"
							/>
						</svg>
					</button>
				{/if}
				<button
					type="button"
					onclick={handleFavToggle}
					class="shrink-0 cursor-pointer p-1.5 text-sm leading-none transition-colors duration-150 {isFavItem
						? 'text-yellow-400'
						: 'text-text-dim group-hover:text-text-muted hover:!text-yellow-400'}"
					aria-label={isFavItem ? 'Remove from Library' : 'Save to Library'}
					title={isFavItem ? 'Remove from Library' : 'Save to Library'}
				>
					<svg
						width="13"
						height="13"
						viewBox="0 0 24 24"
						fill={isFavItem ? 'currentColor' : 'none'}
						stroke="currentColor"
						stroke-width="1.5"
					>
						<polygon
							points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"
						/>
					</svg>
				</button>
				<button
					type="button"
					onclick={handleClear}
					class="shrink-0 cursor-pointer p-1.5 text-text-dim transition-colors duration-150 group-hover:text-text-muted hover:!text-error"
					aria-label="Remove item"
				>
					<svg
						width="14"
						height="14"
						viewBox="0 0 14 14"
						fill="none"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
					>
						<line x1="3" y1="3" x2="11" y2="11" />
						<line x1="11" y1="3" x2="3" y2="11" />
					</svg>
				</button>
			</div>
		</Panel>
	</div>
	{#if isHovered && !isSearchOpen}
		<div
			use:portal
			style="position: fixed; left: {tooltipPos.x}px; top: {tooltipPos.y}px; z-index: var(--z-tooltip); pointer-events: none;"
		>
			<ItemTooltip {item} {effectiveSP} />
		</div>
	{/if}
	{#if isSearchOpen}
		<div
			use:portal
			style="position: fixed; left: {searchRect.x}px; top: {searchRect.y}px; width: {searchRect.width}px; z-index: var(--z-dropdown);"
		>
			<ItemSearch {slot} onClose={() => (isSearchOpen = false)} currentItem={item} />
		</div>
	{/if}
{:else}
	<div
		bind:this={slotEl}
		class="relative"
		role="button"
		tabindex="0"
		onkeydown={(e) => {
			if (e.key === 'Enter') handleSlotClick();
		}}
	>
		<Panel
			hoverable
			padding="sm"
			class="cursor-pointer"
			onclick={handleSlotClick}
			style="border-style: dashed; border-color: var(--color-border);"
		>
			<div class="text-[10px] tracking-wider text-text-dim uppercase">{label}</div>
			<div class="mt-5 flex items-center gap-1 text-sm text-text-muted">
				<span class="text-base leading-none">+</span>
				<span>Empty</span>
			</div>
		</Panel>
	</div>
	{#if isSearchOpen}
		<div
			use:portal
			style="position: fixed; left: {searchRect.x}px; top: {searchRect.y}px; width: {searchRect.width}px; z-index: var(--z-dropdown);"
		>
			<ItemSearch {slot} onClose={() => (isSearchOpen = false)} currentItem={item} />
		</div>
	{/if}
{/if}
