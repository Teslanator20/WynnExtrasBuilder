<script lang="ts">
	import { TAG_COLORS, ARCHETYPE_COLORS } from '$lib/data/libraryConstants';
	import type { ClassType } from '$lib/data/items';

	const CLASS_COLORS: Record<ClassType, string> = {
		warrior: '#FF5555',
		archer: '#55FF55',
		mage: '#55FFFF',
		assassin: '#FFFF55',
		shaman: '#FF55FF'
	};

	let {
		tags,
		archetypes,
		classType
	}: {
		tags?: string[];
		archetypes: string[];
		classType: ClassType;
	} = $props();
</script>

{#if (tags?.length ?? 0) > 0 || archetypes.length > 0}
	<div class="flex flex-wrap gap-1 mt-1.5">
		{#each archetypes as arch (arch)}
			{@const color = ARCHETYPE_COLORS[arch] ?? CLASS_COLORS[classType]}
			<span
				class="px-1.5 py-0.5 rounded-md text-[10px] font-medium border"
				style="color: {color}; border-color: {color}44; background: {color}12;"
			>
				{arch}
			</span>
		{/each}
		{#each tags ?? [] as tag (tag)}
			<span
				class="px-1.5 py-0.5 rounded-md text-[10px] font-bold"
				style="background-color: {TAG_COLORS[tag] ?? '#666'}22; color: {TAG_COLORS[tag] ?? '#AAA'}; border: 1px solid {TAG_COLORS[
					tag
				] ?? '#666'}44;"
			>
				{tag}
			</span>
		{/each}
	</div>
{/if}
