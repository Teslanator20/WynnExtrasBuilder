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
		class="panel-overlay overflow-hidden rounded-lg {className}"
		style="max-height: {maxHeight}px;"
		transition:dropdownSlide
	>
		<div class="overflow-y-auto" style="max-height: {maxHeight}px;">
			{#each items as item (item.id)}
				<button
					type="button"
					class="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left transition-colors duration-150 hover:bg-surface-hover"
					onclick={() => onSelect(item.id)}
				>
					{#if item.color}
						<span
							class="w-[3px] shrink-0 self-stretch rounded-full"
							style="background-color: {item.color};"
						></span>
					{/if}
					<div class="min-w-0 flex-1">
						<div class="truncate text-sm text-text-primary">{item.label}</div>
						{#if item.sublabel}
							<div class="truncate text-xs text-text-muted">{item.sublabel}</div>
						{/if}
					</div>
				</button>
			{/each}
		</div>
	</div>
{/if}
