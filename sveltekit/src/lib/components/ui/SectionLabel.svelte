<script lang="ts">
	let { title, children }: { title?: string; children: import('svelte').Snippet } = $props();
</script>

<div class="mb-1 text-[10px] tracking-wider text-text-dim uppercase" {title}>
	{@render children()}
</div>
