<script lang="ts">
	import './layout.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<meta name="description" content="Landing Pages — serviços públicos: registo de animais, movimento associativo e concursos públicos." />
</svelte:head>

{@render children()}
