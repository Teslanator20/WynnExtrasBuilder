<script lang="ts">
	/** A shimmer placeholder sized to match the content it stands in for.
	 *  Prefer a fixed `class` (e.g. "h-10 w-full") over `width`/`height` props
	 *  when the real content's size is already known from layout. */
	let {
		class: className = 'h-4 w-full',
		rounded = 'rounded-lg'
	}: {
		class?: string;
		rounded?: string;
	} = $props();
</script>

<div class="skeleton-shimmer {rounded} {className}" aria-hidden="true"></div>
