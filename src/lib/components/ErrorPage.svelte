<script lang="ts">
	import { CircleAlert } from '@lucide/svelte';

	let {
		title = 'Ocorreu um erro',
		message = 'Ocorreu um erro. Por favor, tente novamente mais tarde.',
		reference = null
	}: { title?: string; message?: string; reference?: string | null } = $props();
</script>

<div class="site-shell">
	<header class="header">
		<div class="header-content">
			<h1 class="heading2">{title}</h1>
			<p class="header-label">Registo de Animal</p>
		</div>
	</header>
	<main class="main-content" id="main">
		<div class="form-card">
			<div class="error-panel">
				<div class="success-icon-box" style="background:#fee2e2">
					<CircleAlert size={32} class="icon" style="color:#dc2626" aria-hidden="true" />
				</div>
				<p>{message}</p>
				{#if reference}
					<span class="error-reference">Referência: {reference}</span>
				{/if}
				<button class="btn btn-success btn-fill" type="button" onclick={() => history.back()}>
					Tentar novamente
				</button>
			</div>
		</div>
	</main>
</div>
