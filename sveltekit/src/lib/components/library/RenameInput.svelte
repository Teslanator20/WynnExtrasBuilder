<script lang="ts">
	let {
		value = $bindable(''),
		onCommit,
		onCancel,
		color
	}: {
		value: string;
		onCommit: () => void;
		onCancel: () => void;
		color?: string;
	} = $props();

	let inputEl: HTMLInputElement | undefined;
	$effect(() => {
		inputEl?.focus();
	});
</script>

<input
	bind:this={inputEl}
	bind:value
	onblur={onCommit}
	onkeydown={(e) => {
		if (e.key === 'Enter') onCommit();
		else if (e.key === 'Escape') onCancel();
	}}
	onclick={(e) => e.stopPropagation()}
	class="text-sm font-semibold w-full bg-surface border border-accent/50 rounded-md px-2 py-1 outline-none focus:ring-2 focus:ring-accent/50"
	style={color ? `color: ${color};` : undefined}
/>
