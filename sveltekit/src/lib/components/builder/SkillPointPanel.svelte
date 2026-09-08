<script lang="ts">
	import { buildStore, getTotalSkillReqs } from '$lib/stores/buildStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { getDataSource } from '$lib/stores/dataSourceContext.svelte';
	import {
		getTotalAssignedPoints,
		getMaxSkillPoints,
		mergeEquipmentStats,
		getTomeSkillBonuses
	} from '$lib/calc/stats';
	import {
		optimizeSkillPoints,
		validateSkillPoints,
		solveSkillPoints,
		MAX_SUPPORTED_MANUAL_SP
	} from '$lib/calc/skillpoints';
	import Button from '$lib/components/ui/Button.svelte';
	import { ELEMENT_COLORS } from '$lib/theme/elements';
	import type { SkillPoints } from '$lib/data/items';

	interface SkillConfig {
		key: keyof SkillPoints;
		label: string;
		short: string;
		color: string;
	}

	const SKILLS: SkillConfig[] = [
		{ key: 'strength', label: 'Strength', short: 'STR', color: ELEMENT_COLORS.earth },
		{ key: 'dexterity', label: 'Dexterity', short: 'DEX', color: ELEMENT_COLORS.thunder },
		{ key: 'intelligence', label: 'Intelligence', short: 'INT', color: ELEMENT_COLORS.water },
		{ key: 'defense', label: 'Defense', short: 'DEF', color: ELEMENT_COLORS.fire },
		{ key: 'agility', label: 'Agility', short: 'AGI', color: ELEMENT_COLORS.air }
	];

	const source = getDataSource();

	const totalUsed = $derived(getTotalAssignedPoints(buildStore.skillPoints));
	const maxSP = $derived(getMaxSkillPoints(buildStore.level));
	const isOverBudget = $derived(totalUsed > maxSP);

	const skillReqs = $derived(getTotalSkillReqs(buildStore));

	// Effective SP = manual + item skill bonuses + guild tomes + weapon/armor tome bonuses
	const stats = $derived(
		mergeEquipmentStats(
			buildStore.equipment,
			buildStore.powders,
			buildStore.level,
			undefined,
			undefined,
			undefined,
			undefined,
			undefined,
			undefined,
			undefined,
			source
		)
	);
	const tomeBonusSP = $derived(getTomeSkillBonuses(buildStore.tomes, dataStore.tomes));
	const totalTomeSP = $derived<SkillPoints>({
		strength: buildStore.guildTomeSkillPoints.strength + tomeBonusSP.strength,
		dexterity: buildStore.guildTomeSkillPoints.dexterity + tomeBonusSP.dexterity,
		intelligence: buildStore.guildTomeSkillPoints.intelligence + tomeBonusSP.intelligence,
		defense: buildStore.guildTomeSkillPoints.defense + tomeBonusSP.defense,
		agility: buildStore.guildTomeSkillPoints.agility + tomeBonusSP.agility
	});
	const effectiveSP = $derived<SkillPoints>({
		strength: buildStore.skillPoints.strength + stats.skillBonuses.strength + totalTomeSP.strength,
		dexterity:
			buildStore.skillPoints.dexterity + stats.skillBonuses.dexterity + totalTomeSP.dexterity,
		intelligence:
			buildStore.skillPoints.intelligence +
			stats.skillBonuses.intelligence +
			totalTomeSP.intelligence,
		defense: buildStore.skillPoints.defense + stats.skillBonuses.defense + totalTomeSP.defense,
		agility: buildStore.skillPoints.agility + stats.skillBonuses.agility + totalTomeSP.agility
	});

	// Solver result used for warnings and auto-assign recommendations.
	const solveResult = $derived(solveSkillPoints(buildStore.equipment, maxSP, totalTomeSP));
	const idealSP = $derived(solveResult.boundedAssigned);

	const solveWarnings = $derived.by(() => {
		const warnings: string[] = [];
		for (const skill of SKILLS) {
			if (solveResult.overSupportedCapBySkill[skill.key] > 0) {
				warnings.push(`Cannot assign ${solveResult.assigned[skill.key]} ${skill.label} manually.`);
				warnings.push(`Builder supports up to ${MAX_SUPPORTED_MANUAL_SP} manual ${skill.label}.`);
			}
		}
		if (solveResult.overBudgetBy > 0) {
			if (solveResult.overBudgetBy <= 4 && solveResult.withinManualCap) {
				warnings.push(`Needs Guild Tome (+${solveResult.overBudgetBy} SP over budget)`);
			} else {
				warnings.push('Too many skill points need to be assigned.');
				warnings.push(
					`Assigned ${solveResult.totalAssigned} SP; only ${maxSP} available at level ${buildStore.level >= 101 ? '101+' : buildStore.level}.`
				);
			}
		}
		return warnings;
	});
	const showGuildTomeWarning = $derived(
		solveWarnings.length === 1 &&
			solveResult.overBudgetBy > 0 &&
			solveResult.overBudgetBy <= 4 &&
			solveResult.withinManualCap
	);

	// Equip-order-aware validity check: simulate the greedy equip order and find
	// per-skill shortfalls. Items equipped earlier contribute bonuses to later items,
	// and once equipped, later negative bonuses don't retroactively un-equip them.
	const skillUnmetGap = $derived.by((): SkillPoints => {
		const { unmet } = validateSkillPoints(
			buildStore.equipment,
			buildStore.skillPoints,
			totalTomeSP
		);
		const gap = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 };
		for (const u of unmet) {
			const sk = u.skill as keyof SkillPoints;
			const g = u.required - u.current;
			if (g > gap[sk]) gap[sk] = g;
		}
		return gap;
	});

	function handleAutoAssign() {
		const result = optimizeSkillPoints(buildStore.equipment, maxSP, totalTomeSP);
		buildStore.setSkillPoints(result);
	}

	// Auto-assign whenever equipment, level, or tomes change — but only if the
	// current SP don't meet the minimum requirements. This preserves imported
	// or manually-edited skill points that already satisfy all item requirements.
	$effect(() => {
		const result = optimizeSkillPoints(buildStore.equipment, maxSP, totalTomeSP);
		const current = buildStore.skillPoints;
		const needsUpdate = SKILLS.some((s) => current[s.key] < result[s.key]);
		if (needsUpdate) {
			buildStore.setSkillPoints(result);
		}
	});

	// Track which skill input is being edited and its raw string value
	// so the user can temporarily empty the field while typing
	let editingSkill = $state<{ key: keyof SkillPoints; raw: string } | null>(null);

	let dragging: { skill: keyof SkillPoints; el: HTMLDivElement } | null = null;

	function calcSliderValue(el: HTMLDivElement, clientX: number) {
		const rect = el.getBoundingClientRect();
		const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
		return Math.round(pct * MAX_SUPPORTED_MANUAL_SP);
	}

	function handleSliderDown(skill: keyof SkillPoints, e: MouseEvent) {
		e.preventDefault();
		const el = e.currentTarget as HTMLDivElement;
		dragging = { skill, el };
		buildStore.setSkillPoint(skill, calcSliderValue(el, e.clientX));
	}

	$effect(() => {
		function onMove(e: MouseEvent) {
			if (!dragging) return;
			e.preventDefault();
			buildStore.setSkillPoint(dragging.skill, calcSliderValue(dragging.el, e.clientX));
		}
		function onUp() {
			dragging = null;
		}
		window.addEventListener('mousemove', onMove);
		window.addEventListener('mouseup', onUp);
		return () => {
			window.removeEventListener('mousemove', onMove);
			window.removeEventListener('mouseup', onUp);
		};
	});
</script>

<div>
	<div class="mb-3 flex items-center justify-between">
		<h2 class="text-xs tracking-wider text-text-muted uppercase">Skill Points</h2>
		<span class="font-mono text-xs {isOverBudget ? 'text-red-400' : 'text-text-primary'}">
			{totalUsed}<span class="text-text-muted">/{maxSP}</span>
			{#if isOverBudget}<span class="ml-1 text-[10px]">!</span>{/if}
		</span>
	</div>

	{#if solveWarnings.length > 0}
		<div
			class="mb-2 flex flex-col gap-1 rounded px-2 py-1.5 text-[10px] {showGuildTomeWarning
				? 'bg-yellow-500/10 text-yellow-400'
				: 'bg-red-500/10 text-red-400'}"
		>
			{#each solveWarnings as warning (warning)}
				<div>{warning}</div>
			{/each}
		</div>
	{/if}

	<div class="flex flex-col gap-2">
		{#each SKILLS as skill (skill.key)}
			{@const value = buildStore.skillPoints[skill.key]}
			{@const req = skillReqs[skill.key]}
			{@const effective = effectiveSP[skill.key]}
			{@const needed = idealSP[skill.key]}
			{@const neededMarker = Math.max(0, Math.min(100, (needed / MAX_SUPPORTED_MANUAL_SP) * 100))}
			{@const isMet = skillUnmetGap[skill.key] <= 0}
			{@const barColor = isMet ? skill.color : '#FF5555'}
			{@const needMore = !isMet ? Math.ceil(skillUnmetGap[skill.key]) : 0}
			{@const hasBonus = stats.skillBonuses[skill.key] !== 0 || totalTomeSP[skill.key] !== 0}
			<div
				class="panel-subtle rounded-lg p-3 transition-colors duration-200 {!isMet
					? 'ring-1 ring-red-500/30'
					: ''}"
			>
				<div class="mb-1.5 flex items-center justify-between">
					<div class="flex items-center gap-2">
						<span
							class="rounded px-1.5 py-0.5 text-[10px] font-bold"
							style="color: {isMet ? skill.color : '#FF5555'}; background-color: {isMet
								? skill.color
								: '#FF5555'}20;"
						>
							{skill.short}
						</span>
						<span class="text-xs {!isMet ? 'text-red-400' : 'text-text-secondary'}"
							>{skill.label}</span
						>
						{#if req > 0}
							<span class="text-[10px] font-medium {!isMet ? 'text-red-400' : 'text-text-muted'}">
								{!isMet ? `need ${needMore} more` : `(req: ${req})`}
							</span>
						{/if}
					</div>
					<div class="flex items-center gap-1.5">
						<button
							type="button"
							onclick={() => buildStore.setSkillPoint(skill.key, Math.max(0, value - 1))}
							disabled={value <= 0}
							class="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-border bg-surface text-[10px] font-bold text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-30"
						>
							-
						</button>
						<input
							type="number"
							min="0"
							max={MAX_SUPPORTED_MANUAL_SP}
							value={editingSkill?.key === skill.key ? editingSkill.raw : value}
							onfocus={() => (editingSkill = { key: skill.key, raw: String(value) })}
							onblur={() => {
								if (editingSkill?.key === skill.key) {
									const v = parseInt(editingSkill.raw);
									buildStore.setSkillPoint(
										skill.key,
										isNaN(v) ? 0 : Math.max(0, Math.min(MAX_SUPPORTED_MANUAL_SP, v))
									);
								}
								editingSkill = null;
							}}
							oninput={(e) => {
								const raw = e.currentTarget.value;
								editingSkill = { key: skill.key, raw };
								const v = parseInt(raw);
								if (!isNaN(v)) {
									buildStore.setSkillPoint(
										skill.key,
										Math.max(0, Math.min(MAX_SUPPORTED_MANUAL_SP, v))
									);
								}
							}}
							class="w-12 [appearance:textfield] rounded border border-border bg-surface px-1 py-0.5 text-center font-mono text-xs text-text-primary transition-colors outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
						/>
						<button
							type="button"
							onclick={() =>
								buildStore.setSkillPoint(skill.key, Math.min(MAX_SUPPORTED_MANUAL_SP, value + 1))}
							disabled={value >= MAX_SUPPORTED_MANUAL_SP}
							class="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-border bg-surface text-[10px] font-bold text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-30"
						>
							+
						</button>
					</div>
				</div>

				<!-- Draggable slider bar with req threshold marker -->
				<div
					class="relative h-2 w-full cursor-pointer rounded-full bg-surface select-none"
					onmousedown={(e) => handleSliderDown(skill.key, e)}
					role="presentation"
				>
					<!-- Faint "effective" ghost bar — where SP will land after item/tome bonuses -->
					{#if effective > value}
						<div
							class="pointer-events-none absolute top-0 left-0 h-full rounded-full"
							style="width: {Math.max(
								0,
								Math.min(100, (effective / MAX_SUPPORTED_MANUAL_SP) * 100)
							)}%; background-color: {barColor}66;"
						></div>
					{/if}
					<!-- Solid manual-assigned fill -->
					<div
						class="relative h-full rounded-full transition-colors duration-150"
						style="width: {Math.max(
							0,
							Math.min(100, (value / MAX_SUPPORTED_MANUAL_SP) * 100)
						)}%; background-color: {barColor}; box-shadow: 0 0 8px {barColor}66;"
					></div>
					<!-- Requirement threshold marker — at the manual SP you need to assign -->
					{#if req > 0 && needed > 0}
						<div
							class="pointer-events-none absolute top-0 bottom-0 w-0.5 rounded-full"
							style="left: {neededMarker}%; background-color: {isMet
								? `${skill.color}90`
								: '#FF555590'};"
						></div>
					{/if}
				</div>

				<!-- Bonus indicator — shown when items or guild tome provide bonus to this skill -->
				{#if hasBonus}
					<div class="mt-1 text-[9px] text-text-dim">
						{value} manual
						{#if stats.skillBonuses[skill.key] !== 0}
							<span
								class="ml-1"
								style="color: {stats.skillBonuses[skill.key] > 0 ? '#55FF55' : '#FF5555'};"
							>
								{stats.skillBonuses[skill.key] > 0 ? '+' : ''}{stats.skillBonuses[skill.key]} items
							</span>
						{/if}
						{#if totalTomeSP[skill.key] > 0}
							<span class="ml-1" style="color: #FFAA00;">+{totalTomeSP[skill.key]} tomes</span>
						{/if}
						<span class="ml-1">= {effective} effective</span>
					</div>
				{/if}
			</div>
		{/each}
	</div>

	<div class="mt-4 flex items-center gap-2">
		<Button size="sm" variant="secondary" onclick={handleAutoAssign}>Auto-assign</Button>
		<Button size="sm" variant="ghost" onclick={() => buildStore.resetSkillPoints()}>Reset</Button>
	</div>
</div>
