<script lang="ts">
	let {
		error,
		reset
	}: {
		error: unknown;
		reset: () => void;
	} = $props();

	const message = $derived(
		error instanceof Error ? error.message : 'An unexpected error occurred.'
	);

	function reload() {
		window.location.hash = '';
		reset();
	}
</script>

<div class="flex min-h-[60vh] items-center justify-center p-8">
	<div class="panel max-w-md rounded-lg p-8 text-center">
		<h2 class="mb-2 text-lg font-bold text-text-primary">Something went wrong</h2>
		<p class="mb-4 text-sm text-text-muted">{message}</p>
		<button
			onclick={reload}
			class="cursor-pointer rounded-lg border border-accent/30 bg-accent/20 px-4 py-2 text-sm font-medium text-accent transition-colors hover:bg-accent/30"
		>
			Reload Page
		</button>
	</div>
</div>
