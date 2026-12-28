<script lang="ts">
	const sizeClasses = { sm: 'h-1.5', md: 'h-2.5' } as const;

	let {
		value,
		max,
		color,
		label,
		showValue = false,
		size = 'md'
	}: {
		value: number;
		max: number;
		color?: string;
		label?: string;
		showValue?: boolean;
		size?: 'sm' | 'md';
	} = $props();

	const percent = $derived(max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0);
	const fillColor = $derived(color ?? 'var(--color-accent)');
</script>

<div class="w-full">
	{#if label || showValue}
		<div class="flex items-center justify-between mb-1.5">
			{#if label}
				<span class="text-xs text-text-secondary">{label}</span>
			{/if}
			{#if showValue}
				<span class="text-xs text-text-muted">{value}/{max}</span>
			{/if}
		</div>
	{/if}
	<div class="w-full bg-surface rounded-full overflow-hidden {sizeClasses[size]}">
		<div
			class="h-full rounded-full transition-[width] duration-300 ease-out"
			style="width: {percent}%; background-color: {fillColor}; box-shadow: 0 0 8px {fillColor}66, 0 0 16px {fillColor}33;"
		></div>
	</div>
</div>
