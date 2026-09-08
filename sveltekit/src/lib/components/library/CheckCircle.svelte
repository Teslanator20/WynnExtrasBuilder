<script lang="ts">
	import LibIcon from './LibIcon.svelte';

	let { checked }: { checked: boolean } = $props();
</script>

<div
	class="w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all {checked
		? 'bg-accent border-accent'
		: 'border-border bg-transparent hover:border-accent/60'}"
>
	{#if checked}
		<LibIcon name="check" size={8} />
	{/if}
</div>
