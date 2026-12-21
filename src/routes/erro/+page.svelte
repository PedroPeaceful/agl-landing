<script lang="ts">
	import type { PageProps } from './$types';
	import ErrorPage from '#lib/components/ErrorPage.svelte';

	let { data }: PageProps = $props();
</script>

<ErrorPage reference={data.reference} retryHref={data.retryHref} />
