<script lang="ts">
	import { solverStore } from '$lib/stores/solverStore.svelte';
	import type { GuildTomeMode } from '$lib/calc/solverEngine';
	import Panel from '$lib/components/ui/Panel.svelte';
	import DarkSelect from '$lib/components/ui/DarkSelect.svelte';

	const GUILD_TOME_OPTIONS = [
		{ value: 'off', label: 'Off' },
		{ value: 'standard', label: 'Standard (+4 SP)' },
		{ value: 'rainbow', label: 'Rainbow (+5 SP)' }
	];
</script>

{#snippet boostToggle(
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
		class="w-full text-left px-2 py-1.5 rounded cursor-pointer transition-all"
		style="background: {enabled ? activeColor : 'var(--color-surface)'}; border: 1px solid {enabled
			? activeBorder
			: 'var(--color-border)'};"
	>
		<div class="flex items-center justify-between gap-2 min-w-0">
			<span class="text-[11px] font-medium truncate" style="color: {enabled ? activeText : 'var(--color-text-muted)'};">{label}</span>
			<span class="text-[9px] font-mono shrink-0" style="color: {enabled ? activeText : 'var(--color-text-dim)'};">{detail}</span>
		</div>
	</button>
{/snippet}

<Panel padding="sm">
	<h3 class="text-xs text-text-muted uppercase tracking-wider mb-3">Boosts</h3>

	<!-- Major IDs -->
	<div class="mb-2">
		<div class="text-[10px] uppercase tracking-wider text-text-dim mb-1">Major IDs</div>
		<div class="flex flex-col gap-1">
			{@render boostToggle(
				'Radiance',
				'+20% all stats',
				solverStore.radianceEnabled,
				() => solverStore.setBoost('radianceEnabled', !solverStore.radianceEnabled),
				'rgba(255,200,80,0.15)',
				'rgba(255,200,80,0.45)',
				'#FFCC55'
			)}
			{@render boostToggle(
				'Divine Honor',
				'+10% all stats',
				solverStore.divineHonorEnabled,
				() => solverStore.setBoost('divineHonorEnabled', !solverStore.divineHonorEnabled),
				'rgba(180,140,255,0.15)',
				'rgba(180,140,255,0.45)',
				'#B88CFF'
			)}
			{@render boostToggle(
				'Shine',
				'+5% dmg',
				solverStore.shineEnabled,
				() => solverStore.setBoost('shineEnabled', !solverStore.shineEnabled),
				'rgba(255,255,200,0.12)',
				'rgba(255,255,200,0.4)',
				'#FFFFC8'
			)}
		</div>
	</div>

	<!-- Party Buffs -->
	<div class="mb-2">
		<div class="text-[10px] uppercase tracking-wider text-text-dim mb-1">Party Buffs</div>
		<div class="flex flex-col gap-1">
			{@render boostToggle(
				'War Scream',
				'+20% resistance',
				solverStore.warScreamEnabled,
				() => solverStore.setBoost('warScreamEnabled', !solverStore.warScreamEnabled),
				'rgba(255,100,100,0.12)',
				'rgba(255,100,100,0.4)',
				'#FF7777'
			)}
			{@render boostToggle(
				'Emboldening Cry',
				'+8% dmg, +5% res',
				solverStore.emboldCryEnabled,
				() => solverStore.setBoost('emboldCryEnabled', !solverStore.emboldCryEnabled),
				'rgba(255,150,50,0.12)',
				'rgba(255,150,50,0.4)',
				'#FF9933'
			)}
			{@render boostToggle(
				'Vengeful Spirit',
				'+20% dmg',
				solverStore.vengefulSpiritEnabled,
				() => solverStore.setBoost('vengefulSpiritEnabled', !solverStore.vengefulSpiritEnabled),
				'rgba(100,200,255,0.12)',
				'rgba(100,200,255,0.4)',
				'#64C8FF'
			)}
			{@render boostToggle(
				'Fortitude',
				'+40% dmg',
				solverStore.fortitudeEnabled,
				() => solverStore.setBoost('fortitudeEnabled', !solverStore.fortitudeEnabled),
				'rgba(100,255,180,0.12)',
				'rgba(100,255,180,0.4)',
				'#64FFB4'
			)}
			{@render boostToggle(
				'Eldritch Call',
				'-15% enemy res',
				solverStore.eldritchCallEnabled,
				() => solverStore.setBoost('eldritchCallEnabled', !solverStore.eldritchCallEnabled),
				'rgba(150,50,255,0.12)',
				'rgba(150,50,255,0.4)',
				'#9632FF'
			)}
		</div>
	</div>

	<!-- Guild Tome -->
	<div>
		<div class="text-[10px] uppercase tracking-wider text-text-dim mb-1">Guild Tome</div>
		<DarkSelect
			value={solverStore.guildTomeMode}
			onChange={(v) => solverStore.setGuildTomeMode(v as GuildTomeMode)}
			options={GUILD_TOME_OPTIONS}
		/>
	</div>
</Panel>
