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
	import Skeleton from '$lib/components/ui/Skeleton.svelte';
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
		const nodes: AbilityNode[] =
			(dataStore.atreeData as Record<string, AbilityNode[]>)[classKey] ?? [];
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
	<div
		class="relative mx-auto max-w-[1400px] px-3 py-4 sm:px-4 sm:py-6"
		aria-busy="true"
		aria-label="Loading build data"
	>
		<Skeleton class="mb-6 h-12 w-full" />
		<div class="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-5">
			<div class="flex flex-col gap-3 md:col-span-7">
				<Panel padding="sm">
					<Skeleton class="mb-3 h-4 w-24" />
					<div class="grid grid-cols-3 gap-2 sm:grid-cols-5">
						{#each Array(9) as _, i (i)}
							<Skeleton class="aspect-square w-full" />
						{/each}
					</div>
				</Panel>
				<Skeleton class="h-32 w-full" />
				<Skeleton class="h-20 w-full" />
			</div>
			<div class="flex flex-col gap-3 md:col-span-5">
				<Skeleton class="h-40 w-full" />
				<Skeleton class="h-56 w-full" />
			</div>
		</div>
	</div>
{:else if dataStore.error}
	<div class="flex min-h-[60vh] items-center justify-center">
		<Panel padding="lg" class="max-w-md text-center">
			<p class="mb-2 text-lg font-semibold text-error">Failed to load data</p>
			<p class="text-sm text-text-muted">{dataStore.error}</p>
		</Panel>
	</div>
{:else}
	<div class="relative mx-auto max-w-[1400px] overflow-hidden px-3 py-4 sm:px-4 sm:py-6">
		<GlowOrb x="75%" y="-5%" size={700} color="rgba(5, 150, 105,0.08)" />
		<GlowOrb x="-8%" y="55%" size={600} color="rgba(5, 150, 105,0.05)" />
		<!-- Header Bar — single flex-wrap row -->
		<div class="mb-6">
			<Panel padding="sm">
				<div class="flex flex-wrap items-center gap-3">
					<!-- Class selector -->
					<div
						class="flex shrink-0 items-center gap-0.5 rounded-full border border-border bg-surface p-0.5"
					>
						{#each CLASSES as cls (cls.type)}
							<button
								onclick={() => buildStore.setClass(cls.type)}
								class="flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-colors duration-150 {buildStore.classType ===
								cls.type
									? 'border border-accent/30 bg-accent/20 font-medium text-text-primary'
									: 'text-text-muted hover:bg-surface-hover hover:text-text-primary'}"
							>
								<ClassIcon classType={cls.type} size={24} />
								<span class="hidden sm:inline">{cls.label}</span>
							</button>
						{/each}
					</div>

					<!-- Level -->
					<div class="flex shrink-0 items-center gap-1.5">
						<span class="text-xs text-text-muted">Lv</span>
						<div
							class="flex items-center overflow-hidden rounded-lg border border-border bg-surface"
						>
							<button
								type="button"
								onclick={() => buildStore.setLevel(Math.max(1, buildStore.level - 1))}
								disabled={buildStore.level <= 1}
								class="cursor-pointer px-2 py-1.5 text-sm leading-none text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-30"
							>
								−
							</button>
							<input
								type="number"
								min="1"
								max={maxLevel}
								value={buildStore.level}
								oninput={(e) => buildStore.setLevel(parseInt(e.currentTarget.value) || 1, maxLevel)}
								class="w-10 [appearance:textfield] rounded bg-transparent text-center text-sm text-text-primary outline-none focus:shadow-[var(--shadow-focus)] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
							/>
							<button
								type="button"
								onclick={() => buildStore.setLevel(Math.min(maxLevel, buildStore.level + 1))}
								disabled={buildStore.level >= maxLevel}
								class="cursor-pointer px-2 py-1.5 text-sm leading-none text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-30"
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
						class="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-text-primary placeholder-text-muted transition-colors outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
					/>

					<!-- Share / import -->
					<BuildShareBar />
				</div>
			</Panel>
		</div>

		<!-- Main two-column layout — stacks on mobile, 7/5 split from md (768px) -->
		<div class="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-5">
			<!-- Left Column: Equipment → Cost → Sets → Stats -->
			<div class="flex flex-col gap-3 md:col-span-7">
				<Panel padding="sm" glow="subtle">
					<div class="mb-3 flex items-center justify-between border-b border-white/[0.06] pb-3">
						<h2 class="text-xs tracking-wider text-text-muted uppercase">Equipment</h2>
						{#if slotsWithPowders.length > 0}
							<button
								type="button"
								onclick={() => {
									activeTab = 'powders';
									document
										.getElementById('builder-secondary-tabs')
										?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
								}}
								title="Edit powders on equipped items"
								class="cursor-pointer rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-text-muted transition-colors hover:border-accent/40 hover:bg-accent/10 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none"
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
			<div class="flex flex-col gap-3 md:col-span-5">
				<Panel padding="sm">
					<SkillPointPanel />
				</Panel>

				<Panel padding="sm" glow="subtle">
					<h2 class="mb-3 text-xs tracking-wider text-text-muted uppercase">Damage</h2>
					<SpellDisplay />
				</Panel>

				<!-- Tab buttons -->
				<div
					id="builder-secondary-tabs"
					role="tablist"
					aria-label="Build extras"
					class="flex items-center gap-1"
				>
					{#each TABS as tab (tab.id)}
						<button
							role="tab"
							aria-selected={activeTab === tab.id}
							onclick={() => (activeTab = tab.id)}
							class="flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none {activeTab ===
							tab.id
								? 'border-accent/30 bg-accent/15 font-medium text-text-primary'
								: 'border-transparent text-text-muted hover:bg-surface-hover hover:text-text-secondary'}"
						>
							{tab.label}
							{#if tab.badge !== undefined}
								<span
									class="flex h-4 w-4 items-center justify-center rounded-full bg-accent/20 font-mono text-[10px] leading-none text-accent"
								>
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
									<p class="py-6 text-center text-sm text-text-muted">
										Equip items with powder slots to add powders
									</p>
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
