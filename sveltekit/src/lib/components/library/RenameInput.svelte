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
	class="w-full rounded-md border border-accent/50 bg-surface px-2 py-1 text-sm font-semibold outline-none focus:shadow-[var(--shadow-focus)]"
	style={color ? `color: ${color};` : undefined}
/>
