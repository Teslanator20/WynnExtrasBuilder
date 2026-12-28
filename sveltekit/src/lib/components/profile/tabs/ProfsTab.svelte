<script lang="ts">
	import type { WynnPlayer, WynnCharacter, WynnProfession } from '$lib/api/wynnApi';
	import { MC_COLORS, getProfessionLevelColor } from '$lib/utils/mcColors';

	const MAX_LEVEL = 132;

	const ALL_PROFS = [
		'fishing', 'woodcutting', 'mining', 'farming',
		'scribing', 'jeweling', 'alchemism', 'cooking',
		'weaponsmithing', 'tailoring', 'woodworking', 'armouring'
	] as const;

	function getBestChar(player: WynnPlayer): WynnCharacter | null {
		const chars = Object.values(player.characters);
		if (!chars.length) return null;
		return chars.reduce((best, c) => {
			const bTotal = Object.values(best.professions ?? {}).reduce((s, p) => s + p.level, 0);
			const cTotal = Object.values(c.professions ?? {}).reduce((s, p) => s + p.level, 0);
			return cTotal > bTotal ? c : best;
		});
	}

	let { player }: { player: WynnPlayer } = $props();

	const char = $derived(getBestChar(player));
	const profs = $derived((char?.professions ?? {}) as Record<string, WynnProfession | undefined>);
	const totalProfLevel = $derived(ALL_PROFS.reduce((s, name) => s + (profs[name]?.level ?? 0), 0));
	const maxedCount = $derived(
		ALL_PROFS.filter((name) => (profs[name]?.level ?? 0) >= MAX_LEVEL).length
	);
</script>

<div class="space-y-4">
	<div class="flex items-center gap-4 text-sm flex-wrap">
		<div>
			<span class="text-text-secondary">Total Prof Level: </span>
			<span class="font-bold tabular-nums" style="color: {MC_COLORS.white};">{totalProfLevel}</span>
		</div>
		{#if maxedCount > 0}
			<div>
				<span class="text-text-secondary">Maxed: </span>
				<span class="font-bold tabular-nums" style="color: {MC_COLORS.lightPurple};"
					>{maxedCount}/{ALL_PROFS.length}</span
				>
			</div>
		{/if}
		<div class="text-xs text-text-dim">best character &middot; MAX = {MAX_LEVEL}</div>
	</div>

	<div class="grid grid-cols-3 sm:grid-cols-4 gap-2">
		{#each ALL_PROFS as name (name)}
			{@const level = profs[name]?.level ?? 0}
			{@const color = getProfessionLevelColor(level, MAX_LEVEL)}
			{@const isMaxed = level >= MAX_LEVEL}
			<div class="pv-panel rounded-lg px-2 py-3 flex flex-col items-center gap-0.5">
				<span class="text-xl font-bold tabular-nums leading-none" style="color: {color};">
					{level}
				</span>
				<span class="text-[10px] capitalize text-center leading-tight mt-1 text-text-secondary">
					{name}
				</span>
				{#if isMaxed}
					<span class="text-[9px] font-bold mt-0.5" style="color: {MC_COLORS.lightPurple};">MAX</span>
				{/if}
			</div>
		{/each}
	</div>
</div>
