<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { onMount, tick } from 'svelte';
	import {
		ArrowLeft,
		Calendar,
		Folder,
		Send,
		FileText,
		Newspaper,
		Paperclip,
		CloudUpload,
		CircleCheck,
		CircleAlert,
		X,
		ChevronDown
	} from '@lucide/svelte';
	import type { PageProps } from './$types';
	import TurnstileWidget from '#lib/components/TurnstileWidget.svelte';
	import { formatPtpDeadline, formatPtpMoney } from '#lib/ptp-utils.js';
	import {
		EMPTY_TENDER_BID_VALUES,
		PTP_BID_MAX_COMPANY_NAME,
		PTP_BID_MAX_CONTACT_NAME,
		PTP_BID_MAX_EMAIL,
		PTP_BID_MAX_NIF,
		PTP_BID_MAX_PROPOSAL,
		PTP_BID_MESSAGES,
		PTP_UPLOAD_ACCEPT,
		PTP_UPLOAD_HINT,
		hasTenderBidErrors,
		tenderBidSummaryError,
		trimmedTenderBidValues,
		validateBidFile,
		validateTenderBidFiles,
		validateTenderBidValues,
		type TenderBidErrors,
		type TenderBidValues
	} from '#lib/ptp-bid-rules.js';

	type ActionFailure = {
		success: false;
		values: TenderBidValues;
		errors: TenderBidErrors;
		closed?: boolean;
	};

	let { data, form }: PageProps = $props();

	onMount(() => {
		document.documentElement.dataset.landingHydrated = 'true';
	});

	const initialFailure = (() => {
		if (form && form.success === false) return form as unknown as ActionFailure;
		return null;
	})();

	let values = $state<TenderBidValues>({
		...EMPTY_TENDER_BID_VALUES,
		...(initialFailure?.values ?? {})
	});
	let localErrors = $state<TenderBidErrors>(
		initialFailure?.errors ? { ...initialFailure.errors } : {}
	);
	let selectedFiles = $state<Record<string, File | null>>({});
	let pending = $state(false);
	let accordionOpen = $state(Boolean(initialFailure));
	let turnstileApi = $state<{ reset: () => void } | null>(null);
	let resetKey = $state(0);

	const requiredDocuments = $derived(data.tender.requiredDocuments);
	const success = $derived(form?.success === true);
	const closedOnSubmit = $derived(
		Boolean(form && form.success === false && 'closed' in form && form.closed === true)
	);
	const submittedReference = $derived(
		form && form.success === true && 'referenceNumber' in form
			? form.referenceNumber
			: data.tender.referenceNumber
	);
	const showBidForm = $derived(data.bidOpen && !closedOnSubmit);
	const summaryError = $derived(tenderBidSummaryError(localErrors));

	$effect(() => {
		if (!form) return;
		if (form.success === false) {
			const failure = form as unknown as ActionFailure;
			localErrors = { ...(failure.errors as TenderBidErrors) };
			accordionOpen = true;
		} else if (form.success === true) {
			localErrors = {};
			selectedFiles = {};
			accordionOpen = true;
		}
	});

	function clearError(key: keyof TenderBidValues) {
		if (localErrors[key] || localErrors.turnstile || localErrors.form) {
			const next = { ...localErrors };
			delete next[key];
			delete next.turnstile;
			delete next.form;
			localErrors = next;
		}
	}

	function scrollToForm() {
		if (typeof document === 'undefined') return;
		document.querySelector('.ptp-proposal')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	function resetTurnstile() {
		resetKey += 1;
		turnstileApi?.reset();
	}

	function setFile(documentId: string, file: File | null) {
		const next = { ...selectedFiles, [documentId]: file };
		selectedFiles = next;
		const nextErrors = { ...localErrors };
		const fileError = validateTenderBidFiles(requiredDocuments, next);
		if (fileError) nextErrors.files = fileError;
		else delete nextErrors.files;
		delete nextErrors.turnstile;
		localErrors = nextErrors;
	}

	function onFileSelected(event: Event, documentId: string) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0] ?? null;
		if (!file) {
			setFile(documentId, null);
			return;
		}
		const problem = validateBidFile(file);
		if (problem) {
			input.value = '';
			selectedFiles = { ...selectedFiles, [documentId]: null };
			localErrors = { ...localErrors, files: problem };
			return;
		}
		setFile(documentId, file);
	}

	function onFileDrop(event: DragEvent, documentId: string) {
		event.preventDefault();
		const file = event.dataTransfer?.files?.[0] ?? null;
		if (!file) return;
		const problem = validateBidFile(file);
		if (problem) {
			localErrors = { ...localErrors, files: problem };
			return;
		}
		const input = (event.currentTarget as HTMLElement).querySelector(
			'input[type="file"]'
		) as HTMLInputElement | null;
		if (input) input.value = '';
		setFile(documentId, file);
	}

	function removeFile(event: MouseEvent, documentId: string) {
		event.preventDefault();
		event.stopPropagation();
		const input = (event.currentTarget as HTMLElement)
			.closest('.ptp-upload')
			?.querySelector('input[type="file"]') as HTMLInputElement | null;
		if (input) input.value = '';
		setFile(documentId, null);
	}

	const submit: SubmitFunction = ({ formData, cancel }) => {
		if (pending) {
			cancel();
			return;
		}
		const errors: TenderBidErrors = validateTenderBidValues(values);
		const filesError = validateTenderBidFiles(requiredDocuments, selectedFiles);
		if (filesError) errors.files = filesError;
		if (hasTenderBidErrors(errors)) {
			localErrors = errors;
			accordionOpen = true;
			cancel();
			void tick().then(scrollToForm);
			return;
		}
		localErrors = {};
		pending = true;
		for (const document of requiredDocuments) {
			const file = selectedFiles[document.id];
			if (!file) continue;
			formData.delete(`document-${document.id}`);
			formData.append(`document-${document.id}`, file, file.name);
		}
		// Normalise trimmed values on the wire so the server receives exactly what the user saw.
		const cleaned = trimmedTenderBidValues(values);
		for (const [key, value] of Object.entries(cleaned)) formData.set(key, value);
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				pending = false;
				resetTurnstile();
			}
		};
	};
</script>

<svelte:head>
	<title>Detalhe do Concurso</title>
</svelte:head>

<div class="ptp-screen ptp-tender-detail">
	<header class="ptp-hero ptp-detail-hero">
		<div class="ptp-detail-hero__content">
			<a class="ptp-back-link" href={`/concursos-publicos/${data.guid}/concursos`}>
				<ArrowLeft size={14} aria-hidden="true" />
				Voltar à Lista
			</a>
			<div class="ptp-detail-hero__top">
				<div class="ptp-detail-hero__eyebrow">
					<span class="ptp-detail-hero__dot" aria-hidden="true"></span>
					<span>{data.tender.referenceNumber}</span>
				</div>
				<span class="ptp-tag ptp-tag--solid ptp-tag--{data.tender.statusColor}">
					{data.tender.statusName}
				</span>
			</div>
			<h1 class="ptp-detail-hero__title">{data.tender.title}</h1>
			<div class="ptp-detail-hero__meta">
				<div class="ptp-detail-meta">
					<Calendar size={18} class="ptp-detail-meta__icon" aria-hidden="true" />
					<div class="ptp-detail-meta__text">
						<span class="ptp-detail-meta__label">Data limite</span>
						<span class="ptp-detail-meta__value ptp-deadline">
							{formatPtpDeadline(data.tender.deadline)}
						</span>
					</div>
				</div>
				<div class="ptp-detail-meta">
					<Folder size={18} class="ptp-detail-meta__icon" aria-hidden="true" />
					<div class="ptp-detail-meta__text">
						<span class="ptp-detail-meta__label">Categoria</span>
						<span class="ptp-detail-meta__value">{data.tender.categoryName}</span>
					</div>
				</div>
				<div class="ptp-detail-meta">
					<Folder size={18} class="ptp-detail-meta__icon" aria-hidden="true" />
					<div class="ptp-detail-meta__text">
						<span class="ptp-detail-meta__label">Orçamento Estimado</span>
						<span class="ptp-detail-meta__value">{formatPtpMoney(data.tender.estimatedBudget)}</span>
					</div>
				</div>
			</div>
		</div>
	</header>

	<main class="ptp-detail-main">
		<div class="ptp-detail-card">
			<section class="ptp-detail-section">
				<h2 class="ptp-detail-section__title">Descrição</h2>
				<p class="ptp-detail-section__body">{data.tender.description}</p>
			</section>

			<section class="ptp-detail-section">
				<h2 class="ptp-detail-section__title">Critérios de Seleção</h2>
				<p class="ptp-detail-section__body">{data.tender.evaluationCriteria}</p>
			</section>

			<section class="ptp-detail-section">
				<h2 class="ptp-detail-section__title">Documentos Necessários</h2>
				{#if requiredDocuments.length > 0}
					<div class="ptp-doc-list">
						{#each requiredDocuments as document (document.id)}
							<div class="ptp-doc-item">
								<FileText size={16} class="ptp-doc-item__icon" aria-hidden="true" />
								<div class="ptp-doc-item__text">
									<span class="ptp-doc-item__name">{document.name}</span>
									{#if document.description}
										<span class="ptp-doc-item__desc">{document.description}</span>
									{/if}
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</section>

			{#if showBidForm}
				<section class="ptp-proposal" aria-labelledby="ptp-proposal-toggle">
					<button
						type="button"
						id="ptp-proposal-toggle"
						class="ptp-proposal__toggle"
						aria-expanded={accordionOpen}
						aria-controls="ptp-proposal-panel"
						onclick={() => (accordionOpen = !accordionOpen)}
					>
						<span class="ptp-proposal__toggle-label">
							<Send size={16} class="ptp-proposal__toggle-icon" aria-hidden="true" />
							Submeter Proposta
						</span>
						<ChevronDown
							size={16}
							class="ptp-proposal__caret {accordionOpen ? 'is-open' : ''}"
							aria-hidden="true"
						/>
					</button>

					{#if accordionOpen}
						<div id="ptp-proposal-panel" class="ptp-proposal__content" role="region">
							{#if success}
								<div class="success-panel ptp-success-panel" role="status" aria-live="polite">
									<div class="success-icon-box">
										<CircleCheck size={36} class="icon icon-green" aria-hidden="true" />
									</div>
									<h2 class="success-title">Submissão Concluída</h2>
									<p class="success-text">
										A proposta para o concurso {submittedReference} foi submetida com sucesso.
									</p>
								</div>
							{:else}
								<form
									method="POST"
									enctype="multipart/form-data"
									class="ptp-bid-form"
									use:enhance={submit}
									novalidate
									aria-busy={pending}
								>
									{#if summaryError}
										<div class="ptp-form-feedback" role="alert">
											<CircleAlert size={18} aria-hidden="true" />
											<span>{summaryError}</span>
										</div>
									{/if}

									<div class="ptp-form-heading">
										<Newspaper size={16} class="ptp-icon-accent" aria-hidden="true" />
										Detalhes do Concurso
									</div>

									<div class="ptp-form-grid">
										<div class="ptp-field">
											<label class="ptp-field__label" for="companyName">
												Nome da Empresa<span class="ptp-required" aria-hidden="true">*</span>
											</label>
											<input
												class="form-control ptp-field__input"
												class:has-error={Boolean(localErrors.companyName)}
												id="companyName"
												name="companyName"
												type="text"
												required
												maxlength={PTP_BID_MAX_COMPANY_NAME}
												autocomplete="organization"
												bind:value={values.companyName}
												oninput={() => clearError('companyName')}
												aria-invalid={localErrors.companyName ? 'true' : undefined}
												aria-describedby={localErrors.companyName ? 'companyName-error' : undefined}
											/>
											{#if localErrors.companyName}
												<p class="field-error" id="companyName-error" role="alert">
													{localErrors.companyName}
												</p>
											{/if}
										</div>

										<div class="ptp-field">
											<label class="ptp-field__label" for="companyVat">
												NIF da Empresa<span class="ptp-required" aria-hidden="true">*</span>
											</label>
											<input
												class="form-control ptp-field__input"
												class:has-error={Boolean(localErrors.companyVat)}
												id="companyVat"
												name="companyVat"
												type="text"
												required
												maxlength={PTP_BID_MAX_NIF}
												inputmode="numeric"
												bind:value={values.companyVat}
												oninput={() => clearError('companyVat')}
												aria-invalid={localErrors.companyVat ? 'true' : undefined}
												aria-describedby={localErrors.companyVat ? 'companyVat-error' : undefined}
											/>
											{#if localErrors.companyVat}
												<p class="field-error" id="companyVat-error" role="alert">
													{localErrors.companyVat}
												</p>
											{/if}
										</div>

										<div class="ptp-field">
											<label class="ptp-field__label" for="contactName">
												Nome do Contacto<span class="ptp-required" aria-hidden="true">*</span>
											</label>
											<input
												class="form-control ptp-field__input"
												class:has-error={Boolean(localErrors.contactName)}
												id="contactName"
												name="contactName"
												type="text"
												required
												maxlength={PTP_BID_MAX_CONTACT_NAME}
												autocomplete="name"
												bind:value={values.contactName}
												oninput={() => clearError('contactName')}
												aria-invalid={localErrors.contactName ? 'true' : undefined}
												aria-describedby={localErrors.contactName ? 'contactName-error' : undefined}
											/>
											{#if localErrors.contactName}
												<p class="field-error" id="contactName-error" role="alert">
													{localErrors.contactName}
												</p>
											{/if}
										</div>

										<div class="ptp-field">
											<label class="ptp-field__label" for="contactEmail">
												Email de Contacto<span class="ptp-required" aria-hidden="true">*</span>
											</label>
											<input
												class="form-control ptp-field__input"
												class:has-error={Boolean(localErrors.contactEmail)}
												id="contactEmail"
												name="contactEmail"
												type="email"
												required
												maxlength={PTP_BID_MAX_EMAIL}
												autocomplete="email"
												bind:value={values.contactEmail}
												oninput={() => clearError('contactEmail')}
												aria-invalid={localErrors.contactEmail ? 'true' : undefined}
												aria-describedby={localErrors.contactEmail
													? 'contactEmail-error'
													: undefined}
											/>
											{#if localErrors.contactEmail}
												<p class="field-error" id="contactEmail-error" role="alert">
													{localErrors.contactEmail}
												</p>
											{/if}
										</div>

										<div class="ptp-field">
											<label class="ptp-field__label" for="bidPrice">
												Valor da Proposta (€)<span class="ptp-required" aria-hidden="true">*</span>
											</label>
											<input
												class="form-control ptp-field__input"
												class:has-error={Boolean(localErrors.bidPrice)}
												id="bidPrice"
												name="bidPrice"
												type="number"
												required
												min="0.01"
												step="0.01"
												inputmode="decimal"
												value={values.bidPrice}
												oninput={(event) => {
													values = {
														...values,
														bidPrice: (event.currentTarget as HTMLInputElement).value
													};
													clearError('bidPrice');
												}}
												aria-invalid={localErrors.bidPrice ? 'true' : undefined}
												aria-describedby={localErrors.bidPrice ? 'bidPrice-error' : undefined}
											/>
											{#if localErrors.bidPrice}
												<p class="field-error" id="bidPrice-error" role="alert">
													{localErrors.bidPrice}
												</p>
											{/if}
										</div>

										<div class="ptp-field ptp-field--full">
											<label class="ptp-field__label" for="technicalProposal">
												Proposta Técnica<span class="ptp-required" aria-hidden="true">*</span>
											</label>
											<textarea
												class="form-control ptp-field__textarea"
												class:has-error={Boolean(localErrors.technicalProposal)}
												id="technicalProposal"
												name="technicalProposal"
												rows="7"
												required
												maxlength={PTP_BID_MAX_PROPOSAL}
												bind:value={values.technicalProposal}
												oninput={() => clearError('technicalProposal')}
												aria-invalid={localErrors.technicalProposal ? 'true' : undefined}
												aria-describedby={localErrors.technicalProposal
													? 'technicalProposal-error'
													: undefined}
											></textarea>
											{#if localErrors.technicalProposal}
												<p class="field-error" id="technicalProposal-error" role="alert">
													{localErrors.technicalProposal}
												</p>
											{/if}
										</div>
									</div>

									<div class="ptp-form-heading ptp-form-heading--attachments">
										<Paperclip size={16} class="ptp-icon-accent" aria-hidden="true" />
										Anexos e Documentação
									</div>

									<div class="ptp-attachments">
										{#each requiredDocuments as document (document.id)}
											{@const chosen = selectedFiles[document.id] ?? null}
											<div class="ptp-attachment-row">
												<span class="ptp-attachment__name">{document.name}</span>
												<span class="ptp-attachment__desc">{document.description}</span>
												<label
													class="ptp-upload"
													class:ptp-upload--selected={Boolean(chosen)}
													class:ptp-upload--missing={Boolean(localErrors.files && !chosen)}
													ondragover={(event) => event.preventDefault()}
													ondrop={(event) => onFileDrop(event, document.id)}
												>
													<input
														class="ptp-upload__input"
														type="file"
														accept={PTP_UPLOAD_ACCEPT}
														aria-label={`Anexar ${document.name}`}
														onchange={(event) => onFileSelected(event, document.id)}
													/>
													{#if chosen}
														<FileText size={20} class="ptp-upload__icon" aria-hidden="true" />
														<span class="ptp-upload__selected">
															<span class="ptp-upload__filename">{chosen.name}</span>
															<button
																type="button"
																class="ptp-upload__remove"
																aria-label={`Remover ${chosen.name}`}
																onclick={(event) => removeFile(event, document.id)}
															>
																<X size={14} aria-hidden="true" />
															</button>
														</span>
													{:else}
														<CloudUpload size={20} class="ptp-upload__icon" aria-hidden="true" />
														<span class="ptp-upload__text">
															<span class="ptp-upload__cta">
																Arraste e largue ou clique para selecionar
															</span>
															<span class="ptp-upload__hint">{PTP_UPLOAD_HINT}</span>
														</span>
													{/if}
												</label>
											</div>
										{/each}
										{#if localErrors.files}
											<p class="field-error ptp-files-error" role="alert">{localErrors.files}</p>
										{/if}
									</div>

									<div class="turnstile">
										<TurnstileWidget
											siteKey={data.turnstileSiteKey}
											bypass={data.turnstileBypass}
											action="AGL-LP-PTP-Tender"
											resetKey={resetKey}
											onReady={(api) => {
												turnstileApi = api;
											}}
										/>
									</div>

									<div class="ptp-form-actions">
										<button type="submit" class="ptp-submit-button" disabled={pending}>
											<CloudUpload size={18} aria-hidden="true" />
											<span>{pending ? 'A submeter...' : 'Finalizar e Submeter'}</span>
										</button>
									</div>
								</form>
							{/if}
						</div>
					{/if}
				</section>
			{:else if closedOnSubmit}
				<div class="ptp-proposal ptp-proposal--closed">
					<div class="ptp-form-feedback" role="alert">
						<CircleAlert size={18} aria-hidden="true" />
						<span>{PTP_BID_MESSAGES.tenderClosed}</span>
					</div>
				</div>
			{/if}
		</div>
	</main>
</div>
