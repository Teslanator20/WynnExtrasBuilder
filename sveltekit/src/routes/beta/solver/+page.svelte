<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';

	onMount(() => {
		goto(`/solver${window.location.hash}`, { replaceState: true });
	});
</script>
