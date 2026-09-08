<script lang="ts">
	import { goto } from '$app/navigation';
	import { solverStore } from '$lib/stores/solverStore.svelte';
	import { buildStore, EQUIPMENT_SLOTS } from '$lib/stores/buildStore.svelte';
	import type { SolverResult } from '$lib/calc/solverEngine';
	import Panel from '$lib/components/ui/Panel.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import { RARITY_COLORS, RARITY_TEXT_COLORS } from '$lib/theme/colors';

	function formatNumber(n: number): string {
		if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
		if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
		return Math.round(n).toLocaleString();
	}

	function formatTime(ms: number): string {
		if (ms < 1000) return `${ms}ms`;
		return `${(ms / 1000).toFixed(1)}s`;
	}

	const SKILL_COLORS: Record<string, string> = {
		strength: '#00AA00',
		dexterity: '#FFAA00',
		intelligence: '#55AAFF',
		defense: '#FF5555',
		agility: '#EEEEEE'
	};

	const SKILL_LABELS: Record<string, string> = {
		strength: 'STR',
		dexterity: 'DEX',
		intelligence: 'INT',
		defense: 'DEF',
		agility: 'AGI'
	};

	const ARMOR_SLOTS = [
		{ slot: 'helmet', label: 'Helmet' },
		{ slot: 'chestplate', label: 'Chestplate' },
		{ slot: 'leggings', label: 'Leggings' },
		{ slot: 'boots', label: 'Boots' }
	] as const;

	const ACCESSORY_SLOTS = [
		{ slot: 'ring1', label: 'Ring 1' },
		{ slot: 'ring2', label: 'Ring 2' },
		{ slot: 'bracelet', label: 'Bracelet' },
		{ slot: 'necklace', label: 'Necklace' }
	] as const;

	const SKILLS = ['strength', 'dexterity', 'intelligence', 'defense', 'agility'] as const;

	function handleExport(result: SolverResult) {
		// Only set armor + accessories — never touch weapon, class, level, or tree
		for (const slot of EQUIPMENT_SLOTS) {
			if (slot === 'weapon') continue;
			buildStore.setEquipment(slot, result.equipment[slot]);
		}
		buildStore.setSkillPoints(result.skillPoints);
		goto('/builder');
	}

	const isRunning = $derived(solverStore.status === 'running' || solverStore.status === 'preparing');
	const bestScore = $derived(solverStore.results[0]?.score ?? 0);
	const progressPct = $derived(solverStore.totalPossibilities > 0 ? Math.min(100, (solverStore.totalChecked / solverStore.totalPossibilities) * 100) : 0);
</script>

{#snippet equipSlotRow(slot: string, label: string, result: SolverResult)}
	{@const item = result.equipment[slot as keyof typeof result.equipment]}
	{@const rarityColor = item ? RARITY_COLORS[item.rarity] || '#aaa' : undefined}
	{@const rarityTextColor = item ? RARITY_TEXT_COLORS[item.rarity] || 'var(--color-text-primary)' : undefined}
	<div
		class="flex items-center gap-2 px-2 py-1 rounded-md border"
		style="border-color: {rarityColor ? `${rarityColor}30` : 'rgba(255,255,255,0.06)'}; background: {rarityColor
			? `${rarityColor}08`
			: 'transparent'};"
	>
		<span class="text-[9px] text-text-dim w-[52px] shrink-0 uppercase tracking-wider">{label}</span>
		{#if item}
			<span class="text-[11px] font-medium truncate" style="color: {rarityTextColor};" title={`${item.name} (Lv. ${item.level})`}>{item.name}</span>
		{:else}
			<span class="text-[10px] text-text-dim italic">Empty</span>
		{/if}
	</div>
{/snippet}

{#snippet resultCard(result: SolverResult, rank: number, target: string, baselineScore: number | undefined)}
	{@const totalSP = Object.values(result.skillPoints).reduce((a, b) => a + b, 0)}
	<Panel padding="sm" hoverable>
		<!-- Header — rank, score, export -->
		<div class="flex items-start justify-between mb-3">
			<div class="flex items-center gap-2">
				<span class="text-lg font-bold text-accent">#{rank}</span>
				<div>
					<div class="text-sm font-semibold text-text-primary">
						{formatNumber(result.score)} {target === 'ehp' ? 'EHP' : 'dmg'}
					</div>
					<div class="text-[10px] text-text-dim">
						EHP: {formatNumber(result.ehp)} | Walk Speed: {result.walkSpeed}%
						{#if baselineScore != null && baselineScore > 0}
							<span class={result.score >= baselineScore ? 'text-green-400 ml-1.5' : 'text-red-400 ml-1.5'}>
								{result.score >= baselineScore ? '+' : ''}{(((result.score - baselineScore) / baselineScore) * 100).toFixed(1)}%
							</span>
						{/if}
					</div>
				</div>
			</div>
			<Button variant="primary" size="sm" onclick={() => handleExport(result)}>Export to Builder</Button>
		</div>

		<!-- Equipment grid — 2 columns like builder -->
		<div class="grid grid-cols-2 gap-x-3 gap-y-1 mb-3">
			<div class="flex flex-col gap-1">
				{#each ARMOR_SLOTS as { slot, label } (slot)}
					{@render equipSlotRow(slot, label, result)}
				{/each}
			</div>
			<div class="flex flex-col gap-1">
				{#each ACCESSORY_SLOTS as { slot, label } (slot)}
					{@render equipSlotRow(slot, label, result)}
				{/each}
			</div>
		</div>

		<!-- Weapon (full width, always the same) -->
		{#if solverStore.weapon}
			<div
				class="flex items-center gap-2 px-2 py-1 rounded-md border mb-3"
				style="border-color: {RARITY_COLORS[solverStore.weapon.rarity] || '#aaa'}30; background: {RARITY_COLORS[solverStore.weapon.rarity] ||
					'#aaa'}08;"
			>
				<span class="text-[9px] text-text-dim w-[52px] shrink-0 uppercase tracking-wider">Weapon</span>
				<span class="text-[11px] font-medium truncate" style="color: {RARITY_TEXT_COLORS[solverStore.weapon.rarity] || 'var(--color-text-primary)'};">
					{solverStore.weapon.name}
				</span>
				<span class="text-[9px] text-text-dim ml-auto">(locked)</span>
			</div>
		{/if}

		<!-- Skill Points -->
		<div class="border-t border-white/[0.06] pt-2 mb-2">
			<div class="flex items-center justify-between mb-1">
				<span class="text-[9px] text-text-dim uppercase tracking-wider">Skill Points</span>
				<span class="text-[10px] text-text-muted font-mono">{totalSP}/200</span>
			</div>
			<div class="flex gap-1.5">
				{#each SKILLS as skill (skill)}
					{@const val = result.skillPoints[skill]}
					{#if val !== 0}
						<div class="flex items-center gap-0.5">
							<span class="text-[9px] font-bold px-1 py-0.5 rounded" style="background-color: {SKILL_COLORS[skill]}20; color: {SKILL_COLORS[skill]};">
								{SKILL_LABELS[skill]}
							</span>
							<span class="text-[10px] text-text-secondary font-mono">{val}</span>
						</div>
					{/if}
				{/each}
			</div>
		</div>

		<!-- Combo breakdown -->
		{#if result.comboDetails.length > 0}
			<div class="border-t border-white/[0.06] pt-1.5">
				<div class="flex flex-wrap gap-x-3 gap-y-0.5">
					{#each result.comboDetails as d, i (i)}
						<span class="text-[10px] text-text-muted">{d.name}: <span class="text-text-secondary font-mono">{formatNumber(d.damage)}</span></span>
					{/each}
				</div>
			</div>
		{/if}
	</Panel>
{/snippet}

<div class="flex flex-col gap-3">
	<!-- Progress section -->
	{#if isRunning || solverStore.status === 'done' || solverStore.status === 'cancelled'}
		<Panel padding="sm">
			<div class="flex items-center justify-between mb-2">
				<span class="text-xs text-text-muted uppercase tracking-wider">
					{solverStore.status === 'preparing'
						? 'Preparing...'
						: solverStore.status === 'running'
							? 'Solving...'
							: solverStore.status === 'done'
								? 'Complete'
								: 'Cancelled'}
				</span>
				<span class="text-[10px] text-text-dim font-mono">{formatTime(solverStore.elapsedMs)}</span>
			</div>

			<div class="text-sm text-text-secondary mb-1.5 font-mono">
				Checked: {formatNumber(solverStore.totalChecked)}
				{#if solverStore.totalPossibilities > 0}
					<span class="text-text-dim"> out of {formatNumber(solverStore.totalPossibilities)} Possibilities</span>
				{/if}
			</div>

			<div class="flex gap-4 text-[10px] text-text-muted mb-2">
				<span>Feasible: <span class="text-text-secondary font-mono">{formatNumber(solverStore.totalFeasible)}</span></span>
				{#if bestScore > 0}
					<span>Best: <span class="text-accent font-mono">{formatNumber(bestScore)}</span></span>
				{/if}
				{#if solverStore.totalChecked > 0 && solverStore.elapsedMs > 0}
					<span>Speed: <span class="text-text-secondary font-mono">{formatNumber(Math.round(solverStore.totalChecked / (solverStore.elapsedMs / 1000)))}/s</span></span>
				{/if}
			</div>

			{#if (isRunning || solverStore.status === 'done') && solverStore.totalPossibilities > 0}
				<div class="w-full h-1.5 bg-surface rounded-full overflow-hidden">
					<div class="h-full bg-accent/60 rounded-full transition-all duration-300" style="width: {Math.max(isRunning ? 1 : 0, progressPct)}%;"></div>
				</div>
			{/if}
		</Panel>
	{/if}

	<!-- Current build baseline -->
	{#if solverStore.currentBuildScore}
		<Panel padding="sm">
			<div class="flex items-center justify-between">
				<div class="flex items-center gap-2">
					<span class="text-xs font-bold text-text-dim uppercase tracking-wider">Your Build</span>
					<span class="text-sm font-semibold text-text-secondary">
						{formatNumber(solverStore.currentBuildScore.score)} {solverStore.target === 'combo_damage' ? 'dmg' : solverStore.target.toUpperCase()}
					</span>
					<span class="text-[10px] text-text-dim">EHP: {formatNumber(solverStore.currentBuildScore.ehp)}</span>
				</div>
			</div>
			{#if solverStore.currentBuildScore.comboDetails.length > 0}
				<div class="flex flex-wrap gap-x-3 gap-y-0.5 mt-1">
					{#each solverStore.currentBuildScore.comboDetails as d, i (i)}
						<span class="text-[10px] text-text-muted">{d.name}: <span class="text-text-secondary font-mono">{formatNumber(d.damage)}</span></span>
					{/each}
				</div>
			{/if}
		</Panel>
	{/if}

	<!-- Results -->
	{#each solverStore.results as result, i (i)}
		{@render resultCard(result, i + 1, solverStore.target, solverStore.currentBuildScore?.score)}
	{/each}

	<!-- Empty state -->
	{#if solverStore.status === 'idle' && solverStore.results.length === 0}
		<Panel padding="sm">
			<div class="text-center py-8">
				<div class="text-text-muted text-sm mb-2">No results yet</div>
				<div class="text-text-dim text-xs">Configure your build and click Start Solver</div>
			</div>
		</Panel>
	{/if}

	{#if solverStore.status === 'done' && solverStore.results.length === 0}
		<Panel padding="sm">
			<div class="text-center py-6 text-text-muted text-sm">No feasible builds found. Try relaxing constraints.</div>
		</Panel>
	{/if}
</div>
