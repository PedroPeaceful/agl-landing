<script lang="ts">
	import { onMount } from 'svelte';
	import { ArrowRight, ChevronLeft, ChevronRight } from '@lucide/svelte';
	import type { PageProps } from './$types';
	import {
		PTP_PAGE_SIZE,
		formatPtpDeadline,
		paginationPages,
		tenderPageHref
	} from '#lib/ptp-utils.js';

	let { data }: PageProps = $props();

	onMount(() => {
		document.documentElement.dataset.landingHydrated = 'true';
	});

	const basePath = $derived(`/concursos-publicos/${data.guid}/concursos`);
	const pages = $derived(paginationPages(data.totalCount, PTP_PAGE_SIZE));
	const currentPage = $derived(Math.floor(data.start / PTP_PAGE_SIZE) + 1);
	const from = $derived(data.items.length ? data.start + 1 : 0);
	const to = $derived(data.items.length ? data.start + data.items.length : 0);
	const canPrevious = $derived(data.start > 0);
	const canNext = $derived(data.start + PTP_PAGE_SIZE < data.totalCount);

	function detailHref(id: string) {
		return `${basePath}/${encodeURIComponent(id)}`;
	}

	function startHref(start: number) {
		return start <= 0 ? basePath : `${basePath}?start=${start}`;
	}
</script>

<svelte:head>
	<title>Concursos Públicos</title>
</svelte:head>

<div class="site-shell ptp-screen">
	<header class="ptp-hero">
		<div class="ptp-hero__content">
			<div class="ptp-brand">
				<span class="ptp-brand__text">{data.organizationName}</span>
			</div>
			<div class="ptp-hero__copy">
				<div class="ptp-hero__eyebrow">
					<span class="ptp-hero__dot" aria-hidden="true"></span>
					Plataforma Digital
				</div>
				<h1 class="ptp-hero__title">Contratação Pública Digital</h1>
				<p class="ptp-hero__description">
					Consulte concursos e acompanhe oportunidades de {data.organizationName}
				</p>
			</div>
		</div>
	</header>

	<main class="main-content ptp-main">
		<div class="ptp-card">
			<div class="ptp-toolbar">
				<h2 class="ptp-heading__title">Concursos Públicos</h2>
			</div>

			{#if data.items.length === 0}
				<p class="ptp-empty">Não existem concursos para apresentar.</p>
			{:else}
				<div class="ptp-desktop-results ptp-table-surface">
					<table class="ptp-table">
						<caption class="sr-only">Concursos Públicos</caption>
						<colgroup>
							<col style="width: 14%" />
							<col style="width: 13%" />
							<col style="width: 13%" />
							<col style="width: 18%" />
							<col style="width: 15%" />
							<col style="width: 21%" />
							<col style="width: 6%" />
						</colgroup>
						<thead>
							<tr>
								<th scope="col">Referência</th>
								<th scope="col">Estado</th>
								<th scope="col">Categoria</th>
								<th scope="col">Título</th>
								<th scope="col">Data limite</th>
								<th scope="col">Descrição</th>
								<th scope="col"><span class="sr-only">Detalhes</span></th>
							</tr>
						</thead>
						<tbody>
							{#each data.items as item (item.id)}
								<tr class="ptp-row">
									<td>
										<a class="ptp-tender-link" href={detailHref(item.id)}>{item.referenceNumber}</a>
									</td>
									<td>
										<span class="ptp-tag ptp-tag--{item.statusColor}">{item.statusName}</span>
									</td>
									<td>
										<span class="ptp-tag ptp-tag--{item.categoryColor}">{item.categoryName}</span>
									</td>
									<td>{item.title}</td>
									<td><span class="ptp-deadline">{formatPtpDeadline(item.deadline)}</span></td>
									<td>{item.description}</td>
									<td class="ptp-action-cell">
										<a
											class="ptp-tender-action"
											href={detailHref(item.id)}
											aria-label={`Ver detalhes do concurso ${item.referenceNumber}`}
										>
											<ArrowRight size={14} aria-hidden="true" />
										</a>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>

				<div class="ptp-mobile-results">
					<div class="ptp-mobile-list">
						{#each data.items as item (item.id)}
							<article class="ptp-mobile-card">
								<div class="ptp-mobile-card__body">
									<div class="ptp-mobile-card__field">
										<span class="ptp-mobile-card__label">Referência</span>
										<a class="ptp-mobile-card__value ptp-tender-link" href={detailHref(item.id)}>
											{item.referenceNumber}
										</a>
									</div>
									<div class="ptp-mobile-card__field">
										<span class="ptp-mobile-card__label">Estado</span>
										<span class="ptp-mobile-card__value">
											<span class="ptp-tag ptp-tag--{item.statusColor}">{item.statusName}</span>
										</span>
									</div>
									<div class="ptp-mobile-card__field">
										<span class="ptp-mobile-card__label">Categoria</span>
										<span class="ptp-mobile-card__value">
											<span class="ptp-tag ptp-tag--{item.categoryColor}">{item.categoryName}</span>
										</span>
									</div>
									<div class="ptp-mobile-card__field">
										<span class="ptp-mobile-card__label">Título</span>
										<span class="ptp-mobile-card__value">{item.title}</span>
									</div>
									<div class="ptp-mobile-card__field">
										<span class="ptp-mobile-card__label">Data limite</span>
										<span class="ptp-mobile-card__value ptp-deadline">
											{formatPtpDeadline(item.deadline)}
										</span>
									</div>
									<div class="ptp-mobile-card__field">
										<span class="ptp-mobile-card__label">Descrição</span>
										<span class="ptp-mobile-card__value">{item.description}</span>
									</div>
								</div>
								<div class="ptp-mobile-actions">
									<a class="ptp-mobile-action" href={detailHref(item.id)}>
										Ver concurso
										<ArrowRight size={13} aria-hidden="true" />
									</a>
								</div>
							</article>
						{/each}
					</div>
				</div>
			{/if}

			{#if data.items.length > 0}
				<div class="ptp-pagination">
					<div class="pagination-counter" role="status" aria-live="polite">
						{from} a {to} de {data.totalCount} itens
					</div>
					<nav class="pagination-container" aria-label="Paginação">
						{#if canPrevious}
							<a
								class="ptp-page-button"
								href={startHref(Math.max(0, data.start - PTP_PAGE_SIZE))}
								aria-label="Página anterior"
							>
								<ChevronLeft size={16} aria-hidden="true" />
							</a>
						{:else}
							<span class="ptp-page-button is-disabled" aria-disabled="true" aria-label="Página anterior">
								<ChevronLeft size={16} aria-hidden="true" />
							</span>
						{/if}

						{#each pages as page (page)}
							<a
								class="ptp-page-button"
								class:is-active={page === currentPage}
								href={tenderPageHref(basePath, page)}
								aria-label={`Página ${page}`}
								aria-current={page === currentPage ? 'page' : undefined}
							>
								{page}
							</a>
						{/each}

						{#if canNext}
							<a
								class="ptp-page-button"
								href={startHref(data.start + PTP_PAGE_SIZE)}
								aria-label="Página seguinte"
							>
								<ChevronRight size={16} aria-hidden="true" />
							</a>
						{:else}
							<span class="ptp-page-button is-disabled" aria-disabled="true" aria-label="Página seguinte">
								<ChevronRight size={16} aria-hidden="true" />
							</span>
						{/if}
					</nav>
				</div>
			{/if}
		</div>
	</main>
</div>
