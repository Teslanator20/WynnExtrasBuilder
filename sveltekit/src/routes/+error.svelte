<script lang="ts">
	import { page } from '$app/stores';

	const status = $derived($page.status);
	const message = $derived(
		status === 404 ? 'This page doesn’t exist.' : ($page.error?.message ?? 'Something went wrong.')
	);
</script>

<div class="flex min-h-[70vh] items-center justify-center p-8">
	<div class="panel max-w-md rounded-lg p-8 text-center">
		<div class="mb-2 font-mono text-xs text-text-muted">{status}</div>
		<h1 class="mb-2 text-lg font-bold text-text-primary">{message}</h1>
		<p class="mb-5 text-sm text-text-muted">
			{status === 404
				? 'Check the link, or head back to the builder.'
				: 'Try reloading, or head back to the builder.'}
		</p>
		<a
			href="/"
			class="inline-flex cursor-pointer rounded-lg border border-accent/30 bg-accent/20 px-4 py-2 text-sm font-medium text-accent no-underline transition-colors hover:bg-accent/30"
		>
			Back to home
		</a>
	</div>
</div>
