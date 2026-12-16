<script lang="ts">
	import { page } from '$app/state';
	import ErrorPage from '#lib/components/ErrorPage.svelte';

	const reference = $derived(
		page.error?.message && /^[0-9a-f-]{36}$/i.test(page.error.message) ? page.error.message : null
	);
</script>

<ErrorPage {reference} />
