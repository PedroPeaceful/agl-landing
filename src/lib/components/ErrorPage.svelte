<script lang="ts">
	import { CircleAlert } from '@lucide/svelte';

	let {
		title = 'Ocorreu um erro',
		message = 'Ocorreu um erro. Por favor, tente novamente mais tarde.',
		reference = null,
		retryHref = null,
		headerLabel = 'Não foi possível concluir o pedido.'
	}: {
		title?: string;
		message?: string;
		reference?: string | null;
		retryHref?: string | null;
		headerLabel?: string;
	} = $props();
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

<div class="site-shell erro-screen">
	<header class="header">
		<div class="header-content">
			<h1 class="heading2">{title}</h1>
			<p class="header-label">{headerLabel}</p>
		</div>
	</header>
	<main class="main-content" id="main">
		<div class="form-card erro-card">
			<div class="error-panel" role="alert">
				<div class="error-icon-box">
					<CircleAlert size={36} class="error-icon" aria-hidden="true" />
				</div>
				<p class="error-message">{message}</p>
				{#if reference}
					<p class="error-reference">
						Referência: <code>{reference}</code>
					</p>
					<p class="error-hint">Guarde esta referência para apoio técnico.</p>
				{/if}
				{#if retryHref}
					<a class="btn btn-success error-retry" href={retryHref}>Tentar novamente</a>
				{:else}
					<button
						class="btn btn-success error-retry"
						type="button"
						onclick={() => history.back()}
					>
						Tentar novamente
					</button>
				{/if}
			</div>
		</div>
	</main>
</div>
