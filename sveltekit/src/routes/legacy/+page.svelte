<script lang="ts">
	import { page } from '$app/stores';
	import BuilderPage from '$lib/components/builder/BuilderPage.svelte';

	const hash = $derived($page.url.hash);
</script>

<div class="relative">
	<!-- Legacy banner -->
	<div class="mx-auto max-w-[1400px] px-3 sm:px-4 pt-4">
		<div class="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-sm text-amber-300 flex items-center justify-center gap-3 flex-wrap">
			<div>
				<span class="font-semibold">PRE-FRUMA BUILD</span>
				<span class="mx-2 text-amber-500/50">|</span>
				This build uses pre-Fruma data (level 106 cap). Some items or abilities may have changed.
			</div>
			<a
				href="/builder{hash}"
				class="px-3 py-1 rounded-full text-xs font-medium bg-accent/20 text-accent border border-accent/30 hover:bg-accent/30 transition-all cursor-pointer whitespace-nowrap no-underline"
			>
				Open with current data
			</a>
		</div>
	</div>
	<BuilderPage />
</div>
