<script lang="ts">
	import LibIcon from './LibIcon.svelte';

	let { checked }: { checked: boolean } = $props();
</script>

<div
	class="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full border-2 transition-colors {checked
		? 'border-accent bg-accent'
		: 'border-border bg-transparent hover:border-accent/60'}"
>
	{#if checked}
		<LibIcon name="check" size={8} />
	{/if}
</div>
