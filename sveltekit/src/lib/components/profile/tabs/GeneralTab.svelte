<script lang="ts">
	import { fly, slide } from 'svelte/transition';
	import type { WynnPlayer, WynnCharacter } from '$lib/api/wynnApi';
	import { MC_COLORS, CLASS_COLORS, getProfessionLevelColor } from '$lib/utils/mcColors';

	const CLASS_IMAGES: Record<string, string> = {
		WARRIOR: '/media/classes/class_warrior.png',
		ARCHER: '/media/classes/class_archer.png',
		MAGE: '/media/classes/class_mage.png',
		ASSASSIN: '/media/classes/class_assassin.png',
		SHAMAN: '/media/classes/class_shaman.png'
	};

	const SP_LABELS: Record<string, string> = {
		strength: 'STR',
		dexterity: 'DEX',
		intelligence: 'INT',
		defence: 'DEF',
		agility: 'AGI'
	};

	const GATHERING_PROFS = new Set(['fishing', 'woodcutting', 'mining', 'farming']);

	let { player }: { player: WynnPlayer } = $props();

	let expandedIdx = $state<number | null>(null);

	const chars = $derived(
		Object.values(player.characters)
			.sort((a, b) => b.level - a.level)
			.slice(0, 15)
	);

	const columns = $derived(
		[0, 1, 2].map((c) => chars.map((ch, i) => [ch, i] as const).filter(([, i]) => i % 3 === c))
	);

	function charTotalLevel(char: WynnCharacter) {
		return char.level + Object.values(char.professions ?? {}).reduce((s, p) => s + p.level, 0);
	}

	function profs(char: WynnCharacter) {
		return Object.entries(char.professions ?? {})
			.filter(([name]) => GATHERING_PROFS.has(name))
			.sort((a, b) => b[1].level - a[1].level);
	}

	function hasSkillPoints(char: WynnCharacter) {
		const sp = char.skillPoints;
		return sp && Object.values(sp).some((v) => v > 0);
	}
</script>

<div class="flex gap-3 items-start">
	{#each columns as col, colIdx (colIdx)}
		<div class="flex-1 flex flex-col gap-3 min-w-0">
			{#each col as [char, i] (i)}
				{@const color = CLASS_COLORS[char.type.toUpperCase()] ?? MC_COLORS.gray}
				{@const isMaxed = char.level >= 106}
				{@const isExpanded = expandedIdx === i}
				{@const className = char.type.charAt(0) + char.type.slice(1).toLowerCase()}
				<div
					in:fly={{ y: 6, duration: 200, delay: i * 30 }}
					class="pv-panel px-3 py-2.5 cursor-pointer select-none"
					onclick={() => (expandedIdx = isExpanded ? null : i)}
					role="button"
					tabindex="0"
					onkeydown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') expandedIdx = isExpanded ? null : i;
					}}
				>
					<div class="flex items-center gap-3">
						<div class="pv-hex">
							<div class="pv-hex-inner">
								{#if CLASS_IMAGES[char.type.toUpperCase()]}
									<img
										src={CLASS_IMAGES[char.type.toUpperCase()]}
										alt={char.type}
										width="34"
										height="34"
										style="image-rendering: pixelated; object-fit: contain; flex-shrink: 0;"
									/>
								{:else}
									<span class="text-xs font-bold" style="color: {color}">
										{char.type.slice(0, 3)}
									</span>
								{/if}
							</div>
						</div>

						<div class="flex-1 min-w-0">
							<div
								class="truncate text-[15px] font-bold {char.nickname ? 'italic' : ''}"
								style="color: {char.nickname ? color : MC_COLORS.white};"
							>
								{char.nickname ? `*${char.nickname}` : className}
							</div>
							<div
								class="mt-1 inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded bg-white/5 px-1.5 py-1 text-[13px] leading-none text-[#C6C6C6] tabular-nums"
							>
								<span>Lvl <span style={isMaxed ? `color: ${MC_COLORS.yellow}` : undefined}>{char.level}</span></span>
								<span aria-hidden="true" class="text-[#7E7E7E]">&middot;</span>
								<span>Total {charTotalLevel(char)}</span>
								<span aria-hidden="true" class="text-[#7E7E7E]">&middot;</span>
								<span>XP {char.xpPercent}%</span>
							</div>
						</div>
					</div>

					{#if isExpanded}
						<div transition:slide={{ duration: 200 }} class="overflow-hidden">
							<div class="mt-3 pt-3 border-t-2 border-white/15 space-y-3 text-sm">
								<div class="grid grid-cols-2 gap-x-4 gap-y-1">
									{#each [['Playtime', `${Math.round(char.playtime)}h`], ['Mobs Killed', char.mobsKilled.toLocaleString()], ['Wars', char.wars.toLocaleString()], ['Chests Found', char.chestsFound.toLocaleString()], ['Dungeons', char.dungeons?.total ?? 0], ['Raids', char.raids?.total ?? 0]] as [label, val] (label)}
										<div class="flex items-center justify-between gap-2">
											<span class="text-text-secondary">{label}</span>
											<span class="text-white tabular-nums">{val}</span>
										</div>
									{/each}
								</div>

								{#if hasSkillPoints(char) && char.skillPoints}
									<div class="flex flex-wrap gap-2">
										{#each Object.entries(SP_LABELS) as [key, abbr] (key)}
											{@const val = char.skillPoints[key as keyof typeof char.skillPoints] ?? 0}
											<div class="pv-panel rounded px-2 py-1 text-center min-w-[40px]">
												<div class="text-text-secondary">{abbr}</div>
												<div class="text-white tabular-nums">{val}</div>
											</div>
										{/each}
									</div>
								{/if}

								{#if profs(char).length > 0}
									<div class="flex flex-wrap gap-1.5">
										{#each profs(char) as [name, p] (name)}
											<div class="pv-panel rounded px-2 py-1">
												<span class="capitalize text-text-secondary">{name} </span>
												<span style="color: {getProfessionLevelColor(p.level, 132)}">
													{p.level}
												</span>
											</div>
										{/each}
									</div>
								{/if}
							</div>
						</div>
					{/if}
				</div>
			{/each}
		</div>
	{/each}
</div>
