<script lang="ts">
	import {
		buildStore,
		EQUIPMENT_SLOTS,
		type EquipmentSlot,
		type PowderAssignment
	} from '$lib/stores/buildStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import type { DataSource } from '$lib/stores/dataStore.svelte';
	import { getDataSource } from '$lib/stores/dataSourceContext.svelte';
	import { getAtreeToggles, getAtreeSliders } from '$lib/calc/atreeEffects';
	import {
		getPowderSpecialPowerIndex,
		getPowderSpecialForElement,
		getPowderSpecialDataForSource
	} from '$lib/data/powders';
	import type { Element } from '$lib/data/items';
	import type { AbilityNode } from '$lib/data/atree';
	import { ELEMENT_COLORS } from '$lib/theme/elements';
	import Panel from '$lib/components/ui/Panel.svelte';

	// Weapon specials that have a "Damage Boost" effect (toggleable buffs)
	const WEAPON_BOOST_SPECIALS = ['Courage', 'Curse', 'Wind Prison'] as const;

	// Element order matching POWDER_SPECIAL_DATA indexing
	const ELEM_ORDER: Element[] = ['earth', 'thunder', 'water', 'fire', 'air'];

	interface ActiveSpecialInfo {
		element: Element;
		powerIndex: number;
		isWeapon: boolean;
		specialName: string;
		damageBoost?: number; // the "Damage Boost" value at this power level (weapon only)
	}

	function getActiveSpecialsForBuffs(
		powders: Record<EquipmentSlot, PowderAssignment[]>,
		source?: DataSource
	): ActiveSpecialInfo[] {
		const actives: ActiveSpecialInfo[] = [];
		const seen = new Set<string>(); // avoid duplicates per element/type
		for (const slot of EQUIPMENT_SLOTS) {
			const slotPowders = powders[slot];
			if (!slotPowders || slotPowders.length < 2) continue;
			const byElement: Record<string, PowderAssignment[]> = {};
			for (const p of slotPowders) {
				(byElement[p.element] ??= []).push(p);
			}
			for (const [element, ps] of Object.entries(byElement) as [Element, PowderAssignment[]][]) {
				if (ps.length < 2) continue;
				const sorted = ps.map((p) => p.tier).sort((a, b) => b - a);
				const powerIdx = getPowderSpecialPowerIndex(sorted[0], sorted[1], source);
				if (powerIdx < 0) continue;
				const isWeapon = slot === 'weapon';
				const specialData = getPowderSpecialForElement(element, source);
				if (!specialData) continue;
				const name = isWeapon ? specialData.weaponName : specialData.armorName;
				const key = `${name}-${isWeapon}`;
				if (seen.has(key)) continue;
				seen.add(key);
				let damageBoost: number | undefined;
				if (isWeapon) {
					const boostEffect = specialData.weaponEffects.find((e) => e.label === 'Damage Boost');
					if (boostEffect) damageBoost = boostEffect.values[powerIdx];
				}
				actives.push({ element, powerIndex: powerIdx, isWeapon, specialName: name, damageBoost });
			}
		}
		return actives;
	}

	const source = getDataSource();

	const activeNodes = $derived.by(() => {
		const classKey = buildStore.classType.charAt(0).toUpperCase() + buildStore.classType.slice(1);
		const nodes: AbilityNode[] =
			(dataStore.atreeData as Record<string, AbilityNode[]>)[classKey] ?? [];
		const nodeById = new Map(nodes.map((n) => [n.id, n]));
		return buildStore.activeAbilityNodes.flatMap((id) => {
			const n = nodeById.get(id);
			return n ? [n] : [];
		});
	});

	const availableToggles = $derived(getAtreeToggles(activeNodes));
	const availableSliders = $derived(getAtreeSliders(activeNodes));

	const activeSpecials = $derived(getActiveSpecialsForBuffs(buildStore.powders, source));
	const weaponBoostSpecials = $derived(
		activeSpecials.filter(
			(s) =>
				s.isWeapon &&
				WEAPON_BOOST_SPECIALS.includes(s.specialName as (typeof WEAPON_BOOST_SPECIALS)[number])
		)
	);
	const armorSpecials = $derived(activeSpecials.filter((s) => !s.isWeapon));

	const hasPowderSpecials = $derived(weaponBoostSpecials.length > 0 || armorSpecials.length > 0);
</script>

{#snippet buffToggle(
	label: string,
	detail: string,
	enabled: boolean,
	onToggle: () => void,
	activeColor: string,
	activeBorder: string,
	activeText: string
)}
	<button
		type="button"
		onclick={onToggle}
		class="w-full cursor-pointer rounded px-2 py-1.5 text-left transition-colors"
		style="background: {enabled ? activeColor : 'var(--color-surface)'}; border: 1px solid {enabled
			? activeBorder
			: 'var(--color-border)'};"
	>
		<div class="flex min-w-0 items-center justify-between gap-2">
			<span
				class="truncate text-[11px] font-medium"
				style="color: {enabled ? activeText : 'var(--color-text-muted)'};"
				title={label}
			>
				{label}
			</span>
			<span
				class="shrink-0 font-mono text-[9px]"
				style="color: {enabled ? activeText : 'var(--color-text-dim)'};">{detail}</span
			>
		</div>
	</button>
{/snippet}

<Panel padding="sm">
	<h3 class="mb-3 text-xs tracking-wider text-text-muted uppercase">Active Buffs</h3>

	<!-- Major IDs (own character) -->
	<div class="mb-3">
		<div class="mb-1.5 text-[10px] tracking-wider text-text-muted uppercase">Major IDs</div>
		<div class="flex flex-col gap-1">
			{@render buffToggle(
				'Radiance',
				'+20% all stats',
				buildStore.radianceEnabled,
				() => buildStore.setRadiance(!buildStore.radianceEnabled),
				'rgba(255,200,80,0.15)',
				'rgba(255,200,80,0.45)',
				'#FFCC55'
			)}
			{@render buffToggle(
				'Divine Honor',
				'+10% all stats',
				buildStore.divineHonorEnabled,
				() => buildStore.setDivineHonor(!buildStore.divineHonorEnabled),
				'rgba(180,140,255,0.15)',
				'rgba(180,140,255,0.45)',
				'#B88CFF'
			)}
		</div>
	</div>

	<!-- Warrior party buffs -->
	<div class="mb-3">
		<div class="mb-1.5 text-[10px] tracking-wider text-text-muted uppercase">Warrior</div>
		<div class="flex flex-col gap-1">
			{@render buffToggle(
				'War Scream',
				'+20% resistance',
				buildStore.warScreamEnabled,
				() => buildStore.setWarScream(!buildStore.warScreamEnabled),
				'rgba(255,100,100,0.12)',
				'rgba(255,100,100,0.4)',
				'#FF7777'
			)}
			{@render buffToggle(
				'Emboldening Cry',
				'+8% dmg, +5% res',
				buildStore.emboldCryEnabled,
				() => buildStore.setEmboldCry(!buildStore.emboldCryEnabled),
				'rgba(255,150,50,0.12)',
				'rgba(255,150,50,0.4)',
				'#FF9933'
			)}
		</div>
	</div>

	<!-- Shaman party buffs -->
	<div class="mb-3">
		<div class="mb-1.5 text-[10px] tracking-wider text-text-muted uppercase">Shaman</div>
		<div class="flex flex-col gap-1">
			{@render buffToggle(
				'Vengeful Spirit',
				'+20% dmg to allies',
				buildStore.vengefulSpiritEnabled,
				() => buildStore.setVengefulSpirit(!buildStore.vengefulSpiritEnabled),
				'rgba(100,200,255,0.12)',
				'rgba(100,200,255,0.4)',
				'#64C8FF'
			)}
			{@render buffToggle(
				'Eldritch Call',
				'-15% enemy resistance',
				buildStore.eldritchCallEnabled,
				() => buildStore.setEldritchCall(!buildStore.eldritchCallEnabled),
				'rgba(150,50,255,0.12)',
				'rgba(150,50,255,0.4)',
				'#9632FF'
			)}
		</div>
	</div>

	<!-- Mage party buffs -->
	<div
		class={hasPowderSpecials || availableToggles.size > 0 || availableSliders.size > 0
			? 'mb-3'
			: ''}
	>
		<div class="mb-1.5 text-[10px] tracking-wider text-text-muted uppercase">Mage</div>
		<div class="flex flex-col gap-1">
			{@render buffToggle(
				'Fortitude',
				'+40% dmg to allies',
				buildStore.fortitudeEnabled,
				() => buildStore.setFortitude(!buildStore.fortitudeEnabled),
				'rgba(100,255,180,0.12)',
				'rgba(100,255,180,0.4)',
				'#64FFB4'
			)}
		</div>
	</div>

	<!-- Powder Specials — weapon toggles + armor sliders -->
	{#if hasPowderSpecials}
		<div class={availableToggles.size > 0 || availableSliders.size > 0 ? 'mb-3' : ''}>
			<div class="mb-1.5 text-[10px] tracking-wider text-text-muted uppercase">Powder Specials</div>
			<div class="flex flex-col gap-1.5">
				<!-- Weapon special toggles (Courage, Curse, Wind Prison) -->
				{#each weaponBoostSpecials as s (s.specialName)}
					{@const color = ELEMENT_COLORS[s.element]}
					{@const isOn = buildStore.powderSpecialToggles[s.specialName] || false}
					{@const powerLabel = `Lv${s.powerIndex + 1}`}
					{@render buffToggle(
						`${s.specialName} (${powerLabel})`,
						`+${s.damageBoost}% dmg`,
						isOn,
						() => buildStore.setPowderSpecialToggle(s.specialName, !isOn),
						`${color}20`,
						`${color}77`,
						color
					)}
				{/each}
				<!-- Armor special sliders — direct element damage boost % (matches WB: slider = eDamPct) -->
				{#each armorSpecials as s (s.element)}
					{@const color = ELEMENT_COLORS[s.element]}
					{@const elemIdx = ELEM_ORDER.indexOf(s.element)}
					{@const cap = getPowderSpecialDataForSource(source)[elemIdx].cap}
					{@const val = buildStore.armorPowderBoosts[s.element] ?? 0}
					{@const elemName = s.element.charAt(0).toUpperCase() + s.element.slice(1)}
					<div
						class="rounded px-2 py-1.5"
						style="background: var(--color-surface); border: 1px solid var(--color-surface-light);"
					>
						<div class="mb-1 flex items-center justify-between">
							<span class="truncate text-[11px]" style="color: {color};">{s.specialName}</span>
							<span
								class="font-mono text-[10px]"
								style="color: {val > 0 ? color : 'var(--color-text-dim)'};"
							>
								+{val}% {elemName} Dmg
							</span>
						</div>
						<input
							type="range"
							min="0"
							max={cap}
							step="1"
							value={val}
							oninput={(e) =>
								buildStore.setArmorPowderBoost(s.element, Number(e.currentTarget.value))}
							class="h-1 w-full"
							style="accent-color: {color};"
						/>
					</div>
				{/each}
			</div>
		</div>
	{/if}

	<!-- Ability tree toggles & sliders — only shown when active nodes provide them -->
	{#if availableToggles.size > 0 || availableSliders.size > 0}
		<div>
			<div class="mb-1.5 text-[10px] tracking-wider text-text-muted uppercase">Ability Tree</div>
			<div class="flex flex-col gap-1.5">
				{#each [...availableToggles.entries()] as [toggleName, displayName] (toggleName)}
					{@const isOn = buildStore.atreeToggles[toggleName] || false}
					<button
						type="button"
						onclick={() => buildStore.setAtreeToggle(toggleName, !isOn)}
						class="w-full cursor-pointer rounded px-2 py-1.5 text-left transition-colors"
						style="background: {isOn
							? 'rgba(80,200,120,0.15)'
							: 'var(--color-surface)'}; border: 1px solid {isOn
							? 'rgba(80,200,120,0.45)'
							: 'var(--color-surface-light)'};"
					>
						<span
							class="text-[11px] font-medium"
							style="color: {isOn ? '#55FF55' : 'var(--color-text-muted)'};">{displayName}</span
						>
					</button>
				{/each}
				{#each [...availableSliders.entries()] as [sliderName, info] (sliderName)}
					{@const val = buildStore.atreeSliders[sliderName] ?? info.defaultVal}
					<div
						class="rounded px-2 py-1.5"
						style="background: var(--color-surface); border: 1px solid var(--color-surface-light);"
					>
						<div class="mb-1 flex items-center justify-between">
							<span class="truncate text-[11px] text-text-secondary">{sliderName}</span>
							<span class="font-mono text-[10px] text-text-muted">{val}</span>
						</div>
						<input
							type="range"
							min="0"
							max={info.max}
							step={info.step || 1}
							value={val}
							oninput={(e) => buildStore.setAtreeSlider(sliderName, Number(e.currentTarget.value))}
							class="h-1 w-full accent-accent"
						/>
					</div>
				{/each}
			</div>
		</div>
	{/if}
</Panel>
