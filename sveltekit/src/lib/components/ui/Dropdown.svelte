<script lang="ts">
	import { dropdownSlide } from '$lib/actions/transitions';

	interface DropdownItem {
		id: string;
		label: string;
		sublabel?: string;
		color?: string;
	}

	let {
		items,
		onSelect,
		isOpen,
		maxHeight = 280,
		class: className = ''
	}: {
		items: DropdownItem[];
		onSelect: (id: string) => void;
		isOpen: boolean;
		maxHeight?: number;
		class?: string;
	} = $props();
</script>

{#if isOpen}
	<div
		class="panel-overlay rounded-xl overflow-hidden {className}"
		style="max-height: {maxHeight}px;"
		transition:dropdownSlide
	>
		<div class="overflow-y-auto" style="max-height: {maxHeight}px;">
			{#each items as item (item.id)}
				<button
					type="button"
					class="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-surface-hover cursor-pointer transition-colors duration-150 text-left"
					onclick={() => onSelect(item.id)}
				>
					{#if item.color}
						<span
							class="w-[3px] self-stretch rounded-full shrink-0"
							style="background-color: {item.color};"
						></span>
					{/if}
					<div class="min-w-0 flex-1">
						<div class="text-sm text-text-primary truncate">{item.label}</div>
						{#if item.sublabel}
							<div class="text-xs text-text-muted truncate">{item.sublabel}</div>
						{/if}
					</div>
				</button>
			{/each}
		</div>
	</div>
{/if}
