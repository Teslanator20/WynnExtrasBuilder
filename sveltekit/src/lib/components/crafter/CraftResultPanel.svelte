<script lang="ts">
	import Panel from '$lib/components/ui/Panel.svelte';
	import DarkSelect from '$lib/components/ui/DarkSelect.svelte';
	import Input from '$lib/components/ui/Input.svelte';
	import {
		calculateCraft,
		estimateCraftXp,
		detectCraftMaterialType,
		computeIngBase,
		computeIngBaseFullTier,
		computeMatMult,
		estimateCraftsToLevel
	} from '$lib/calc/crafting';
	import type { AttackSpeedCraft, CraftMaterialType } from '$lib/calc/crafting';
	import type { CraftingSlot } from '$lib/calc/crafting';
	import { getStatDisplayName, STAT_ORDER_MAP, STAT_UNIT } from '$lib/calc/stats';
	import type { CraftingRecipe, CraftingType } from '$lib/data/crafting';
	import { EQUIPPABLE_TYPES, TYPE_LABELS } from '$lib/data/crafting';

	let {
		recipe,
		slots,
		materialTiers,
		attackSpeed,
		durabilityBonus,
		itemName,
		onItemNameChange,
		onCopyCRHash,
		onCopyCraftLink,
		onFavoriteRecipe,
		isRecipeFavorited,
		canFavorite,
		minLevel,
		maxLevel,
		onLevelRangeChange,
		levelRangeOptions,
		professionLevel,
		onProfessionLevelChange
	}: {
		recipe: CraftingRecipe | null;
		slots: CraftingSlot[];
		materialTiers: [number, number];
		attackSpeed: AttackSpeedCraft;
		durabilityBonus: number;
		itemName: string;
		onItemNameChange: (v: string) => void;
		onCopyCRHash?: () => void;
		onCopyCraftLink?: () => void;
		onFavoriteRecipe?: () => void;
		isRecipeFavorited?: boolean;
		canFavorite?: boolean;
		minLevel: number;
		maxLevel: number;
		onLevelRangeChange: (min: number, max: number) => void;
		levelRangeOptions: string[];
		professionLevel: number;
		onProfessionLevelChange: (v: number) => void;
	} = $props();

	let copiedCR = $state(false);
	let copiedLink = $state(false);
	let xpMultiplier = $state(2.0);
	let targetLevel = $state(110);
	let profDraft = $state(String(professionLevel));
	let targetDraft = $state('110');

	function commitProfLevel(val: string) {
		const n = parseInt(val);
		const clamped = isNaN(n) ? professionLevel : Math.max(1, Math.min(132, n));
		onProfessionLevelChange(clamped);
		profDraft = String(clamped);
	}

	function commitTargetLevel(val: string) {
		const n = parseInt(val);
		const clamped = isNaN(n) ? targetLevel : Math.max(professionLevel + 1, Math.min(132, n));
		targetLevel = clamped;
		targetDraft = String(clamped);
	}

	const currentRangeValue = $derived(
		levelRangeOptions.includes(`${minLevel}-${maxLevel}`) ? `${minLevel}-${maxLevel}` : ''
	);

	const result = $derived(
		recipe ? calculateCraft(recipe, slots, materialTiers, attackSpeed, durabilityBonus) : null
	);
	const isEquippable = $derived(result ? EQUIPPABLE_TYPES.has(result.type as CraftingType) : false);
	const category = $derived(result?.category);
	const matType = $derived<CraftMaterialType | null>(recipe ? detectCraftMaterialType(recipe) : null);
	const estXp = $derived(
		recipe && matType ? estimateCraftXp(slots, professionLevel, recipe, materialTiers, matType, xpMultiplier) : 0
	);

	const durPct = $derived(
		result && category !== 'consumable' && recipe && recipe.durability.maximum > 0
			? Math.round((result.durability.max / recipe.durability.maximum) * 100)
			: 0
	);
	const durColor = $derived(durPct >= 60 ? '#55FF55' : durPct >= 30 ? '#FFAA00' : '#FF5555');

	const reqEntries = $derived(
		result
			? (
					[
						['STR', result.skillReqs.str],
						['DEX', result.skillReqs.dex],
						['INT', result.skillReqs.int],
						['DEF', result.skillReqs.def],
						['AGI', result.skillReqs.agi]
					] as [string, number][]
				).filter(([, v]) => v > 0)
			: []
	);

	const craftsInfo = $derived.by(() => {
		if (!recipe) return null;
		const clampedTarget = Math.max(professionLevel + 1, Math.min(132, targetLevel));
		const matMult = computeMatMult(materialTiers, recipe);
		const ingBaseT3 = computeIngBaseFullTier(recipe.level.maximum, 3);
		const ingBaseT2 = computeIngBaseFullTier(recipe.level.maximum, 2);
		const ingBaseCur = computeIngBase(slots);
		const mt = detectCraftMaterialType(recipe);
		const craftsT3 = estimateCraftsToLevel(professionLevel, clampedTarget, ingBaseT3, matMult, xpMultiplier, mt);
		const craftsT2 = estimateCraftsToLevel(professionLevel, clampedTarget, ingBaseT2, matMult, xpMultiplier, mt);
		const craftsCur =
			ingBaseCur > 0
				? estimateCraftsToLevel(professionLevel, clampedTarget, ingBaseCur, matMult, xpMultiplier, mt)
				: null;
		return { craftsT3, craftsT2, craftsCur };
	});

	function fmtCrafts(n: number | null) {
		if (n == null) return '—';
		if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
		if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
		return String(n);
	}

	const durationDisplay = $derived.by(() => {
		if (!result) return '';
		const avg = (result.duration.min + result.duration.max) / 2;
		const mins = Math.floor(avg / 60);
		return mins >= 60 ? `(~${Math.floor(mins / 60)}h ${mins % 60}min)` : `(~${mins} min)`;
	});

	const sortedIds = $derived(
		result
			? [...result.identifications].sort(
					(a, b) => (STAT_ORDER_MAP.get(a.name) ?? 9999) - (STAT_ORDER_MAP.get(b.name) ?? 9999)
				)
			: []
	);
</script>

{#snippet levelInputs()}
	<div class="flex items-center gap-2 mb-3">
		<span class="text-[10px] text-text-muted uppercase tracking-wider shrink-0">Level</span>
		<DarkSelect
			value={currentRangeValue}
			onChange={(v) => {
				if (!v) {
					onLevelRangeChange(1, 106);
					return;
				}
				const parts = v.split('-').map(Number);
				onLevelRangeChange(parts[0], parts[1]);
			}}
			options={levelRangeOptions.map((lr) => {
				const parts = lr.split('-').map(Number);
				return { value: lr, label: `Lv. ${parts[0]}–${parts[1]}` };
			})}
			placeholder="All Levels"
			class="flex-1"
		/>
	</div>
{/snippet}

{#if !recipe || !result}
	<Panel padding="sm">
		<h3 class="text-sm font-medium text-text-secondary mb-3">Crafted Result</h3>
		{@render levelInputs()}
		<p class="text-xs text-text-muted">Select a recipe to see the crafted item.</p>
	</Panel>
{:else}
	<Panel padding="sm" glow="subtle">
		<h3 class="text-sm font-medium text-text-secondary mb-3">Crafted Result</h3>

		<div class="flex items-center gap-2 mb-2">
			<Input
				bind:value={() => itemName, (v) => onItemNameChange(v)}
				placeholder="Item name..."
				class="flex-1"
			/>
			{#if onCopyCraftLink}
				<button
					onclick={() => {
						onCopyCraftLink?.();
						copiedLink = true;
						setTimeout(() => (copiedLink = false), 2000);
					}}
					title="Copy shareable link to this crafted item"
					class="px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer shrink-0 border {copiedLink
						? 'bg-success/20 border-success/40 text-success'
						: 'bg-accent/15 border-accent/40 text-accent hover:bg-accent/25'}"
				>
					{copiedLink ? 'Copied!' : 'Share Link'}
				</button>
			{/if}
			{#if isEquippable}
				{#if onCopyCRHash}
					<button
						onclick={() => {
							onCopyCRHash?.();
							copiedCR = true;
							setTimeout(() => (copiedCR = false), 2000);
						}}
						title="Copy WynnBuilder-compatible CR- hash (paste into builder item search to equip)"
						class="px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer shrink-0 border {copiedCR
							? 'bg-green-500/20 border-green-500/40 text-green-400'
							: 'bg-accent/20 border-accent/40 text-accent hover:bg-accent/30'}"
					>
						{copiedCR ? 'Copied!' : 'Copy CR'}
					</button>
				{/if}
				{#if onFavoriteRecipe}
					<button
						onclick={() => canFavorite && onFavoriteRecipe?.()}
						title={!canFavorite
							? 'Fill all 6 ingredient slots to save this craft'
							: isRecipeFavorited
								? 'Remove from Library'
								: 'Save this exact craft to Library'}
						class="px-2.5 py-1 rounded-full text-sm border transition-colors shrink-0 {!canFavorite
							? 'border-white/5 text-text-dim opacity-40 cursor-not-allowed'
							: isRecipeFavorited
								? 'bg-yellow-400/10 border-yellow-400/25 text-yellow-400 hover:bg-yellow-400/20 cursor-pointer'
								: 'border-white/10 text-text-muted hover:text-yellow-400 hover:border-yellow-400/25 hover:bg-yellow-400/10 cursor-pointer'}"
					>
						<svg
							width="13"
							height="13"
							viewBox="0 0 24 24"
							fill={isRecipeFavorited ? 'currentColor' : 'none'}
							stroke="currentColor"
							stroke-width="1.5"
						>
							<polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
						</svg>
					</button>
				{/if}
			{/if}
		</div>

		{@render levelInputs()}

		<div class="space-y-1.5 text-xs">
			<div class="flex justify-between">
				<span class="text-text-muted">Type</span>
				<span class="text-white">{TYPE_LABELS[result.type as CraftingType] || result.type}</span>
			</div>

			<div class="pt-1 border-t border-white/[0.06]">
				<div class="flex items-center justify-between mb-1">
					<span class="text-text-muted flex items-center gap-1.5">
						Prof XP
						<span
							class="text-[9px] px-1 rounded"
							style="background: {matType === 'dernic'
								? 'rgba(170, 0, 170, 0.18)'
								: 'rgba(85,255,255,0.1)'}; color: {matType === 'dernic' ? '#D06BD0' : '#55FFFF'};"
							title={matType === 'dernic'
								? 'Dernic materials: XP decay starts at profession level 114'
								: 'Sky/Voidstone materials: XP decay starts at profession level 111'}
						>
							{matType === 'dernic' ? 'Dernic' : 'Sky'}
						</span>
					</span>
					<span
						class="tabular-nums font-medium"
						style="color: {estXp > 0 ? '#FFAA00' : '#555555'};"
						title="Estimated profession XP per craft — actual gain is slightly random (±~10%)"
					>
						{estXp > 0 ? `~${estXp.toLocaleString()} XP` : '—'}
					</span>
				</div>
				<div class="flex items-center gap-2">
					<span class="text-[10px] text-text-dim shrink-0">Prof level</span>
					<input
						type="text"
						inputmode="numeric"
						bind:value={profDraft}
						onblur={() => commitProfLevel(profDraft)}
						onkeydown={(e) => {
							if (e.key === 'Enter') {
								commitProfLevel(profDraft);
								(e.currentTarget as HTMLInputElement).blur();
							}
						}}
						title="Your profession level (affects XP decay at high levels)"
						class="w-12 text-center bg-white/5 border border-white/10 rounded px-1 py-0.5 text-[10px] text-text-secondary outline-none focus:border-accent/40 tabular-nums"
					/>
					<span class="text-[10px] text-text-dim shrink-0">Bonus</span>
					<div class="flex gap-0.5 flex-wrap">
						{#each [1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0] as mult (mult)}
							<button
								type="button"
								onclick={() => (xpMultiplier = mult)}
								class="px-1.5 py-0.5 rounded text-[10px] font-mono transition-all cursor-pointer border {xpMultiplier ===
								mult
									? 'border-yellow-500/50 bg-yellow-500/15 text-yellow-400'
									: 'border-white/8 text-text-dim hover:text-text-muted hover:border-white/20'}"
							>
								{mult}&times;
							</button>
						{/each}
					</div>
				</div>
			</div>

			{#if craftsInfo}
				<div class="pt-1 border-t border-white/[0.06]">
					<div class="flex items-center gap-2 mb-1.5">
						<span class="text-text-muted shrink-0">Crafts to level</span>
						<input
							type="text"
							inputmode="numeric"
							bind:value={targetDraft}
							onblur={() => commitTargetLevel(targetDraft)}
							onkeydown={(e) => {
								if (e.key === 'Enter') {
									commitTargetLevel(targetDraft);
									(e.currentTarget as HTMLInputElement).blur();
								}
							}}
							class="w-14 text-center bg-white/5 border border-white/10 rounded px-1 py-0.5 text-[10px] text-text-secondary outline-none focus:border-accent/40 tabular-nums"
						/>
					</div>
					<div class="space-y-0.5 text-[10px]">
						<div class="flex justify-between">
							<span class="text-text-dim">T3 ingredients (lv {recipe.level.maximum})</span>
							<span class="tabular-nums" style="color: {craftsInfo.craftsT3 != null ? '#55FF55' : '#555555'};">
								{fmtCrafts(craftsInfo.craftsT3)}
							</span>
						</div>
						<div class="flex justify-between">
							<span class="text-text-dim">T2 ingredients (lv {recipe.level.maximum})</span>
							<span class="tabular-nums" style="color: {craftsInfo.craftsT2 != null ? '#FFAA00' : '#555555'};">
								{fmtCrafts(craftsInfo.craftsT2)}
							</span>
						</div>
						{#if craftsInfo.craftsCur != null}
							<div class="flex justify-between">
								<span class="text-text-dim">Your recipe</span>
								<span class="tabular-nums text-white">{fmtCrafts(craftsInfo.craftsCur)}</span>
							</div>
						{/if}
					</div>
				</div>
			{/if}

			{#if category !== 'consumable'}
				<div class="flex justify-between items-center">
					<span class="text-text-muted">Durability</span>
					<span style="color: {durColor};">
						{result.durability.min}–{result.durability.max}
						<span class="text-text-dim ml-1">({durPct}%)</span>
					</span>
				</div>
			{/if}

			{#if category === 'consumable'}
				<div class="flex justify-between">
					<span class="text-text-muted">Duration</span>
					<span class="text-white">{result.duration.min}–{result.duration.max}s {durationDisplay}</span>
				</div>
				<div class="flex justify-between">
					<span class="text-text-muted">Charges</span>
					<span class="text-white">{result.charges}</span>
				</div>
			{/if}

			{#if category === 'weapon'}
				<div class="flex justify-between">
					<span class="text-text-muted">Damage (high)</span>
					<span class="text-white">{result.nDam.min}–{result.nDam.max}</span>
				</div>
				<div class="flex justify-between">
					<span class="text-text-muted">Damage (low)</span>
					<span class="text-text-secondary">{result.nDamLow.min}–{result.nDamLow.max}</span>
				</div>
				<div class="flex justify-between">
					<span class="text-text-muted">Attack Speed</span>
					<span class="text-white">{attackSpeed}</span>
				</div>
			{/if}

			{#if category === 'armor' && result.hp > 0}
				<div class="flex justify-between">
					<span class="text-text-muted">Health</span>
					<span class="text-white">{result.hpLow}–{result.hp}</span>
				</div>
			{/if}

			{#if category === 'consumable' && result.hp > 0}
				<div class="flex justify-between">
					<span class="text-text-muted">Health</span>
					<span class="text-white">{result.hpLow}–{result.hp}</span>
				</div>
			{/if}

			{#if result.powderSlots > 0}
				<div class="flex justify-between">
					<span class="text-text-muted">Powder Slots</span>
					<span class="text-white">{result.powderSlots}</span>
				</div>
			{/if}

			{#if reqEntries.length > 0}
				<div class="pt-1 border-t border-white/[0.06]">
					<span class="text-text-muted block mb-1">Requirements</span>
					<div class="flex gap-3 flex-wrap">
						{#each reqEntries as [label, val] (label)}
							<span class="text-[11px]">
								<span class="text-text-muted">{label} </span>
								<span class="text-white">{val}</span>
							</span>
						{/each}
					</div>
				</div>
			{/if}

			{#if result.identifications.length > 0}
				<div class="pt-1 border-t border-white/[0.06]">
					<span class="text-text-muted block mb-1">Identifications</span>
					<div class="space-y-0.5">
						{#each sortedIds as id (id.name)}
							{@const positive = (id.max || 0) > 0}
							{@const color = positive ? '#55FF55' : '#FF5555'}
							{@const suffix = STAT_UNIT[id.name] ?? (id.raw ? '' : '%')}
							<div class="flex justify-between">
								<span class="text-text-muted text-[10px]">{getStatDisplayName(id.name)}</span>
								<span class="text-[10px]" style="color: {color};">
									{id.min !== id.max
										? `${id.min > 0 ? '+' : ''}${id.min}${suffix} to ${id.max > 0 ? '+' : ''}${id.max}${suffix}`
										: `${id.max > 0 ? '+' : ''}${id.max}${suffix}`}
								</span>
							</div>
						{/each}
					</div>
				</div>
			{/if}
		</div>
	</Panel>
{/if}
