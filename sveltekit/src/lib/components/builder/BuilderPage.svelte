<script lang="ts">
	import { fade } from 'svelte/transition';
	import { buildStore } from '$lib/stores/buildStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { getDataSource } from '$lib/stores/dataSourceContext.svelte';
	import { getGameConstants } from '$lib/data/powders';
	import EquipmentGrid from './EquipmentGrid.svelte';
	import SkillPointPanel from './SkillPointPanel.svelte';
	import StatDisplay from './StatDisplay.svelte';
	import SpellDisplay from './SpellDisplay.svelte';
	import PowderSelector from './PowderSelector.svelte';
	import PowderSpecialsDisplay from './PowderSpecialsDisplay.svelte';
	import TomePanel from './TomePanel.svelte';
	import AspectPanel from './AspectPanel.svelte';
	import ItemSetBonuses from './ItemSetBonuses.svelte';
	import CostAndRequirements from './CostAndRequirements.svelte';
	import BuildShareBar from './BuildShareBar.svelte';
	import AbilityTree from './AbilityTree.svelte';
	import BuffsPanel from './BuffsPanel.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import GlowOrb from '$lib/components/landing/GlowOrb.svelte';
	import ClassIcon from '$lib/components/ui/ClassIcon.svelte';
	import type { ClassType } from '$lib/data/items';
	import type { AbilityNode } from '$lib/data/atree';

	const CLASSES: { type: ClassType; label: string }[] = [
		{ type: 'warrior', label: 'Warrior' },
		{ type: 'archer', label: 'Archer' },
		{ type: 'mage', label: 'Mage' },
		{ type: 'assassin', label: 'Assassin' },
		{ type: 'shaman', label: 'Shaman' }
	];

	type SecondaryTab = 'tomes' | 'aspects' | 'powders' | 'buffs';

	const source = getDataSource();
	const maxLevel = $derived(getGameConstants(source).maxLevel);

	// Auto-generated name: "{weapon} - {topArchetype}" (or just weapon / archetype / "Unnamed Build")
	const autoName = $derived.by(() => {
		const weaponItem = buildStore.equipment['weapon'];
		const weaponName = weaponItem ? (weaponItem.displayName ?? weaponItem.name) : null;
		const classKey = buildStore.classType.charAt(0).toUpperCase() + buildStore.classType.slice(1);
		const nodes: AbilityNode[] = (dataStore.atreeData as Record<string, AbilityNode[]>)[classKey] ?? [];
		const nodeById = new Map(nodes.map((n) => [n.id, n]));
		const counts: Record<string, number> = {};
		for (const id of buildStore.activeAbilityNodes) {
			const node = nodeById.get(id);
			if (node?.archetype) counts[node.archetype] = (counts[node.archetype] ?? 0) + 1;
		}
		const topArchetype = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
		if (weaponName && topArchetype) return `${weaponName} - ${topArchetype}`;
		if (weaponName) return weaponName;
		if (topArchetype) return `${topArchetype} Build`;
		return 'Unnamed Build';
	});

	// Keep the name input in sync with the auto-name whenever user hasn't set a custom name
	$effect(() => {
		if (buildStore.customBuildName === null) buildStore.setBuildName(autoName);
	});

	let activeTab = $state<SecondaryTab>('tomes');

	const slotsWithPowders = $derived(
		(['helmet', 'chestplate', 'leggings', 'boots', 'weapon'] as const).filter(
			(slot) => buildStore.equipment[slot] && buildStore.equipment[slot]!.powderSlots > 0
		)
	);

	const TABS = $derived<{ id: SecondaryTab; label: string; badge?: number }[]>([
		{ id: 'tomes', label: 'Tomes' },
		{ id: 'aspects', label: 'Aspects' },
		{ id: 'powders', label: 'Powders', badge: slotsWithPowders.length || undefined },
		{ id: 'buffs', label: 'Buffs' }
	]);
</script>

{#if !dataStore.isLoaded}
	<div class="flex items-center justify-center min-h-[60vh]">
		<div class="text-center">
			<div class="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
			<p class="text-text-muted text-sm">Loading item database...</p>
		</div>
	</div>
{:else if dataStore.error}
	<div class="flex items-center justify-center min-h-[60vh]">
		<Panel padding="lg" class="max-w-md text-center">
			<p class="text-error text-lg font-semibold mb-2">Failed to load data</p>
			<p class="text-text-muted text-sm">{dataStore.error}</p>
		</Panel>
	</div>
{:else}
	<div class="relative overflow-hidden max-w-[1400px] mx-auto px-3 sm:px-4 py-4 sm:py-6">
		<GlowOrb x="75%" y="-5%" size={700} color="rgba(5, 150, 105,0.08)" />
		<GlowOrb x="-8%" y="55%" size={600} color="rgba(5, 150, 105,0.05)" />
		<!-- Header Bar — single flex-wrap row -->
		<div class="mb-6">
			<Panel padding="sm">
				<div class="flex flex-wrap items-center gap-3">
					<!-- Class selector -->
					<div class="flex items-center gap-0.5 rounded-full border border-border bg-surface p-0.5 shrink-0">
						{#each CLASSES as cls (cls.type)}
							<button
								onclick={() => buildStore.setClass(cls.type)}
								class="px-3 py-1.5 text-sm rounded-full transition-all duration-150 cursor-pointer flex items-center gap-1.5 {buildStore.classType ===
								cls.type
									? 'bg-accent/20 text-text-primary font-medium border border-accent/30'
									: 'text-text-muted hover:text-text-primary hover:bg-surface-hover'}"
							>
								<ClassIcon classType={cls.type} size={24} />
								<span class="hidden sm:inline">{cls.label}</span>
							</button>
						{/each}
					</div>

					<!-- Level -->
					<div class="flex items-center gap-1.5 shrink-0">
						<span class="text-xs text-text-muted">Lv</span>
						<div class="flex items-center rounded-lg border border-border bg-surface overflow-hidden">
							<button
								type="button"
								onclick={() => buildStore.setLevel(Math.max(1, buildStore.level - 1))}
								disabled={buildStore.level <= 1}
								class="px-2 py-1.5 text-text-muted hover:text-text-primary hover:bg-surface-hover disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer text-sm leading-none"
							>
								−
							</button>
							<input
								type="number"
								min="1"
								max={maxLevel}
								value={buildStore.level}
								oninput={(e) => buildStore.setLevel(parseInt(e.currentTarget.value) || 1, maxLevel)}
								class="w-10 bg-transparent text-sm text-text-primary text-center outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
							/>
							<button
								type="button"
								onclick={() => buildStore.setLevel(Math.min(maxLevel, buildStore.level + 1))}
								disabled={buildStore.level >= maxLevel}
								class="px-2 py-1.5 text-text-muted hover:text-text-primary hover:bg-surface-hover disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer text-sm leading-none"
							>
								+
							</button>
						</div>
					</div>

					<!-- Build name -->
					<input
						type="text"
						value={buildStore.buildName}
						oninput={(e) => {
							const val = e.currentTarget.value;
							buildStore.setBuildName(val);
							buildStore.setCustomBuildName(val);
						}}
						onblur={(e) => {
							if (!e.currentTarget.value) buildStore.setCustomBuildName(null);
						}}
						placeholder="Build name..."
						class="flex-1 min-w-0 bg-surface border border-border rounded-lg px-3 py-1.5 text-sm text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)] transition-all placeholder-text-muted"
					/>

					<!-- Share / import -->
					<BuildShareBar />
				</div>
			</Panel>
		</div>

		<!-- Main two-column layout — stacks on mobile, 7/5 split from md (768px) -->
		<div class="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5">
			<!-- Left Column: Equipment → Cost → Sets → Stats -->
			<div class="md:col-span-7 flex flex-col gap-3">
				<Panel padding="sm">
					<div class="flex items-center justify-between mb-3 border-b border-white/[0.06] pb-3">
						<h2 class="text-xs text-text-muted uppercase tracking-wider">Equipment</h2>
						{#if slotsWithPowders.length > 0}
							<button
								type="button"
								onclick={() => {
									activeTab = 'powders';
									document.getElementById('builder-secondary-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
								}}
								title="Edit powders on equipped items"
								class="text-[11px] font-medium px-2.5 py-1 rounded-lg border bg-surface border-border text-text-muted transition-all cursor-pointer hover:text-accent hover:border-accent/40 hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
							>
								Edit Powders
							</button>
						{/if}
					</div>
					<EquipmentGrid />
				</Panel>
				<StatDisplay />
				<CostAndRequirements />
				<ItemSetBonuses />
			</div>

			<!-- Right Column: Skills → Damage → Tabs -->
			<div class="md:col-span-5 flex flex-col gap-3">
				<Panel padding="sm">
					<SkillPointPanel />
				</Panel>

				<Panel padding="sm">
					<h2 class="text-xs text-text-muted uppercase tracking-wider mb-3">Damage</h2>
					<SpellDisplay />
				</Panel>

				<!-- Tab buttons -->
				<div id="builder-secondary-tabs" role="tablist" aria-label="Build extras" class="flex items-center gap-1">
					{#each TABS as tab (tab.id)}
						<button
							role="tab"
							aria-selected={activeTab === tab.id}
							onclick={() => (activeTab = tab.id)}
							class="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg transition-all duration-150 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 {activeTab ===
							tab.id
								? 'bg-accent/15 text-text-primary font-medium border-accent/30'
								: 'text-text-muted border-transparent hover:text-text-secondary hover:bg-surface-hover'}"
						>
							{tab.label}
							{#if tab.badge !== undefined}
								<span class="w-4 h-4 rounded-full bg-accent/20 text-accent text-[10px] flex items-center justify-center font-mono leading-none">
									{tab.badge}
								</span>
							{/if}
						</button>
					{/each}
				</div>

				<!-- Active tab content -->
				{#key activeTab}
					<div transition:fade={{ duration: 120 }} class="min-h-[240px]">
						{#if activeTab === 'tomes'}
							<TomePanel />
						{:else if activeTab === 'aspects'}
							<AspectPanel />
						{:else if activeTab === 'buffs'}
							<BuffsPanel />
						{:else if activeTab === 'powders'}
							{#if slotsWithPowders.length > 0}
								<Panel padding="sm">
									<div class="flex flex-col gap-2">
										{#each slotsWithPowders as slot (slot)}
											<PowderSelector {slot} />
										{/each}
									</div>
									<PowderSpecialsDisplay />
								</Panel>
							{:else}
								<Panel padding="sm">
									<p class="text-sm text-text-muted text-center py-6">Equip items with powder slots to add powders</p>
								</Panel>
							{/if}
						{/if}
					</div>
				{/key}
			</div>
		</div>

		<!-- Ability Tree — full width -->
		<div class="mt-6">
			<AbilityTree classType={buildStore.classType} />
		</div>
	</div>
{/if}
