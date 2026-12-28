<script lang="ts">
	import { page } from '$app/stores';
	import ProfilePage from '$lib/components/profile/ProfilePage.svelte';

	const paramUsername = $derived($page.params.username);
</script>

<ProfilePage {paramUsername} />
