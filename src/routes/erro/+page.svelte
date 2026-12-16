<script lang="ts">
	import type { PageProps } from './$types';
	import ErrorPage from '#lib/components/ErrorPage.svelte';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Ocorreu um erro — Registo de Animal</title>
</svelte:head>

<ErrorPage reference={data.reference} />
