<script lang="ts">
	let {
		error,
		reset
	}: {
		error: unknown;
		reset: () => void;
	} = $props();

	const message = $derived(error instanceof Error ? error.message : 'An unexpected error occurred.');

	function reload() {
		window.location.hash = '';
		reset();
	}
</script>

<div class="min-h-[60vh] flex items-center justify-center p-8">
	<div class="panel rounded-xl p-8 max-w-md text-center">
		<h2 class="text-lg font-bold text-text-primary mb-2">Something went wrong</h2>
		<p class="text-sm text-text-muted mb-4">{message}</p>
		<button
			onclick={reload}
			class="px-4 py-2 rounded-lg text-sm font-medium bg-accent/20 text-accent border border-accent/30 hover:bg-accent/30 transition-colors cursor-pointer"
		>
			Reload Page
		</button>
	</div>
</div>
