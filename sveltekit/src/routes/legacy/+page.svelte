<script lang="ts">
	import { page } from '$app/stores';
	import BuilderPage from '$lib/components/builder/BuilderPage.svelte';

	const hash = $derived($page.url.hash);
</script>

<div class="relative">
	<!-- Legacy banner -->
	<div class="mx-auto max-w-[1400px] px-3 pt-4 sm:px-4">
		<div
			class="flex flex-wrap items-center justify-center gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-sm text-amber-300"
		>
			<div>
				<span class="font-semibold">PRE-FRUMA BUILD</span>
				<span class="mx-2 text-amber-500/50">|</span>
				This build uses pre-Fruma data (level 106 cap). Some items or abilities may have changed.
			</div>
			<a
				href="/builder{hash}"
				class="cursor-pointer rounded-full border border-accent/30 bg-accent/20 px-3 py-1 text-xs font-medium whitespace-nowrap text-accent no-underline transition-colors hover:bg-accent/30"
			>
				Open with current data
			</a>
		</div>
	</div>
	<BuilderPage />
</div>
