<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { onMount } from 'svelte';
	import {
		Newspaper,
		Users,
		User,
		ListChecks,
		CircleCheck,
		CircleAlert
	} from '@lucide/svelte';
	import type { PageProps } from './$types';
	import TurnstileWidget from '#lib/components/TurnstileWidget.svelte';
	import {
		ADHOC_MAX_DESCRIPTION,
		ADHOC_MAX_EMAIL,
		ADHOC_MAX_LOGISTIC,
		ADHOC_MAX_NIF,
		ADHOC_MAX_PHONE,
		ADHOC_MAX_SUBJECT,
		EMPTY_ADHOC_VALUES,
		todayInLisbon,
		validateAdhocValues,
		type AdhocFormErrors,
		type AdhocFormValues
	} from '#lib/pama-adhoc-rules.js';

	type ActionFailure = {
		success: false;
		values: AdhocFormValues;
		errors: AdhocFormErrors;
	};

	let { data, form }: PageProps = $props();

	onMount(() => {
		document.documentElement.dataset.landingHydrated = 'true';
	});

	const initialFailure = (() => {
		if (form && form.success === false) return form as ActionFailure;
		return null;
	})();

	const today = todayInLisbon();
	const tomorrow = (() => {
		const date = new Date(`${today}T12:00:00Z`);
		date.setUTCDate(date.getUTCDate() + 1);
		return date.toISOString().slice(0, 10);
	})();
	const minDateTime = `${tomorrow}T00:00`;

	let values = $state<AdhocFormValues>({
		...EMPTY_ADHOC_VALUES,
		...(initialFailure?.values ?? {})
	});
	let localErrors = $state<AdhocFormErrors>(initialFailure?.errors ? { ...initialFailure.errors } : {});
	let pending = $state(false);
	let resetKey = $state(0);
	let turnstileApi = $state<{ reset: () => void } | null>(null);

	const success = $derived(form?.success === true);
	const submittedAssociationName = $derived(
		form && form.success === true ? form.associationName : ''
	);
	const formError = $derived(localErrors.turnstile ?? localErrors.form ?? null);

	$effect(() => {
		if (!form || form.success !== false) return;
		const failure = form as ActionFailure;
		localErrors = { ...failure.errors };
	});

	function clearError(key: keyof AdhocFormValues) {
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
		document.querySelector('.adhoc-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	function resetTurnstile() {
		resetKey += 1;
		turnstileApi?.reset();
	}

	const submit: SubmitFunction = ({ cancel }) => {
		if (pending) {
			cancel();
			return;
		}
		const errors = validateAdhocValues(values);
		if (Object.keys(errors).length > 0) {
			localErrors = errors;
			cancel();
			scrollToForm();
			return;
		}
		localErrors = {};
		pending = true;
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
	<title>Pedido Apoio Extraordinário</title>
</svelte:head>

<div class="site-shell">
	<header class="header">
		<div class="header-content">
			<h1 class="heading2">Pedidos de Apoio Extraordinários</h1>
			<p class="heading5">{data.organizationName}</p>
			<p class="header-label">Submeter pedidos de apoio extraordinários</p>
		</div>
	</header>

	<main class="main-content" id="main">
		{#if success}
			<div class="form-card">
				<div class="success-panel">
					<div class="success-icon-box">
						<CircleCheck size={36} class="icon icon-green" aria-hidden="true" />
					</div>
					<h2 class="success-title">Submissão Concluída</h2>
					<p class="success-text">
						O pedido de apoio extraordinário para {submittedAssociationName} foi submetido com sucesso.
						As atualizações de estado serão enviadas por e-mail.
					</p>
				</div>
			</div>
		{:else}
			<form
				method="POST"
				class="form-card form-default adhoc-form"
				use:enhance={submit}
				novalidate
				aria-busy={pending}
			>
				{#if formError}
					<div class="pama-feedback" role="alert">
						<CircleAlert size={18} class="pama-feedback-icon" aria-hidden="true" />
						<span>{formError}</span>
					</div>
				{/if}

				<div class="wizard-panel">
					<section class="form-section" aria-labelledby="request-info-title">
						<div class="vertical-align form-section-header">
							<Newspaper size={24} class="icon" aria-hidden="true" />
							<h2 id="request-info-title" class="form-section-title margin-left-s">
								Preencher o Pedido de Apoio Extraordinário
							</h2>
						</div>
						<div class="form-section-body">
							<div class="field">
								<label class="input-label" for="subject">
									Assunto<span class="required-mark" aria-hidden="true">*</span>
								</label>
								<input
									class="form-control"
									data-input
									id="subject"
									name="subject"
									type="text"
									required
									maxlength={ADHOC_MAX_SUBJECT}
									bind:value={values.subject}
									oninput={() => clearError('subject')}
									aria-invalid={localErrors.subject ? 'true' : undefined}
									aria-describedby={localErrors.subject ? 'subject-error' : undefined}
								/>
								{#if localErrors.subject}
									<p class="field-error" id="subject-error" role="alert">{localErrors.subject}</p>
								{/if}
							</div>

							<div class="field">
								<label class="input-label" for="description">Descrição</label>
								<textarea
									class="form-control"
									data-textarea
									id="description"
									name="description"
									rows="3"
									maxlength={ADHOC_MAX_DESCRIPTION}
									bind:value={values.description}
									oninput={() => clearError('description')}
									aria-invalid={localErrors.description ? 'true' : undefined}
									aria-describedby={localErrors.description ? 'description-error' : undefined}
								></textarea>
								{#if localErrors.description}
									<p class="field-error" id="description-error" role="alert">
										{localErrors.description}
									</p>
								{/if}
							</div>

							<div class="field-grid">
								<div class="field">
									<label class="input-label" for="desiredSupportStartDate">
										Data e Hora de Início de Apoio<span class="required-mark" aria-hidden="true"
											>*</span
										>
									</label>
									<input
										class="form-control"
										data-input
										id="desiredSupportStartDate"
										name="desiredSupportStartDate"
										type="datetime-local"
										required
										min={minDateTime}
										bind:value={values.desiredSupportStartDate}
										oninput={() => clearError('desiredSupportStartDate')}
										aria-invalid={localErrors.desiredSupportStartDate ? 'true' : undefined}
										aria-describedby={localErrors.desiredSupportStartDate
											? 'desiredSupportStartDate-error'
											: undefined}
									/>
									{#if localErrors.desiredSupportStartDate}
										<p class="field-error" id="desiredSupportStartDate-error" role="alert">
											{localErrors.desiredSupportStartDate}
										</p>
									{/if}
								</div>

								<div class="field">
									<label class="input-label" for="desiredSupportEndDate">
										Data e Hora de Fim de Apoio<span class="required-mark" aria-hidden="true">*</span
										>
									</label>
									<input
										class="form-control"
										data-input
										id="desiredSupportEndDate"
										name="desiredSupportEndDate"
										type="datetime-local"
										required
										min={values.desiredSupportStartDate || minDateTime}
										bind:value={values.desiredSupportEndDate}
										oninput={() => clearError('desiredSupportEndDate')}
										aria-invalid={localErrors.desiredSupportEndDate ? 'true' : undefined}
										aria-describedby={localErrors.desiredSupportEndDate
											? 'desiredSupportEndDate-error'
											: undefined}
									/>
									{#if localErrors.desiredSupportEndDate}
										<p class="field-error" id="desiredSupportEndDate-error" role="alert">
											{localErrors.desiredSupportEndDate}
										</p>
									{/if}
								</div>
							</div>
						</div>
					</section>

					<section class="form-section" aria-labelledby="association-title">
						<div class="vertical-align form-section-header">
							<Users size={24} class="icon" aria-hidden="true" />
							<h2 id="association-title" class="form-section-title margin-left-s">
								Detalhes da Associação
							</h2>
						</div>
						<div class="form-section-body">
							<div class="field-grid">
								<div class="field">
									<label class="input-label" for="associationName">
										Nome da Associação<span class="required-mark" aria-hidden="true">*</span>
									</label>
									<input
										class="form-control"
										data-input
										id="associationName"
										name="associationName"
										type="text"
										required
										maxlength="250"
										autocomplete="organization"
										bind:value={values.associationName}
										oninput={() => clearError('associationName')}
										aria-invalid={localErrors.associationName ? 'true' : undefined}
										aria-describedby={localErrors.associationName
											? 'associationName-error'
											: undefined}
									/>
									{#if localErrors.associationName}
										<p class="field-error" id="associationName-error" role="alert">
											{localErrors.associationName}
										</p>
									{/if}
								</div>

								<div class="field">
									<label class="input-label" for="associationNif">
										NIF da Associação<span class="required-mark" aria-hidden="true">*</span>
									</label>
									<input
										class="form-control"
										data-input
										id="associationNif"
										name="associationNif"
										type="text"
										required
										maxlength={ADHOC_MAX_NIF}
										inputmode="numeric"
										bind:value={values.associationNif}
										oninput={() => clearError('associationNif')}
										aria-invalid={localErrors.associationNif ? 'true' : undefined}
										aria-describedby={localErrors.associationNif ? 'associationNif-error' : undefined}
									/>
									{#if localErrors.associationNif}
										<p class="field-error" id="associationNif-error" role="alert">
											{localErrors.associationNif}
										</p>
									{/if}
								</div>
							</div>
						</div>
					</section>

					<section class="form-section" aria-labelledby="requester-title">
						<div class="vertical-align form-section-header">
							<User size={24} class="icon" aria-hidden="true" />
							<h2 id="requester-title" class="form-section-title margin-left-s">
								Detalhes do Requerente
							</h2>
						</div>
						<div class="form-section-body">
							<div class="field">
								<label class="input-label" for="requesterName">
									Nome Completo<span class="required-mark" aria-hidden="true">*</span>
								</label>
								<input
									class="form-control"
									data-input
									id="requesterName"
									name="requesterName"
									type="text"
									required
									maxlength="250"
									autocomplete="name"
									bind:value={values.requesterName}
									oninput={() => clearError('requesterName')}
									aria-invalid={localErrors.requesterName ? 'true' : undefined}
									aria-describedby={localErrors.requesterName ? 'requesterName-error' : undefined}
								/>
								{#if localErrors.requesterName}
									<p class="field-error" id="requesterName-error" role="alert">
										{localErrors.requesterName}
									</p>
								{/if}
							</div>

							<div class="field-grid">
								<div class="field">
									<label class="input-label" for="requesterEmail">
										E-mail de Contacto<span class="required-mark" aria-hidden="true">*</span>
									</label>
									<input
										class="form-control"
										data-input
										id="requesterEmail"
										name="requesterEmail"
										type="email"
										required
										maxlength={ADHOC_MAX_EMAIL}
										autocomplete="email"
										bind:value={values.requesterEmail}
										oninput={() => clearError('requesterEmail')}
										aria-invalid={localErrors.requesterEmail ? 'true' : undefined}
										aria-describedby={localErrors.requesterEmail ? 'requesterEmail-error' : undefined}
									/>
									{#if localErrors.requesterEmail}
										<p class="field-error" id="requesterEmail-error" role="alert">
											{localErrors.requesterEmail}
										</p>
									{/if}
								</div>

								<div class="field">
									<label class="input-label" for="requesterPhone">
										Telefone / Telemóvel<span class="required-mark" aria-hidden="true">*</span>
									</label>
									<input
										class="form-control"
										data-input
										id="requesterPhone"
										name="requesterPhone"
										type="tel"
										required
										maxlength={ADHOC_MAX_PHONE}
										autocomplete="tel"
										bind:value={values.requesterPhone}
										oninput={() => clearError('requesterPhone')}
										aria-invalid={localErrors.requesterPhone ? 'true' : undefined}
										aria-describedby={localErrors.requesterPhone ? 'requesterPhone-error' : undefined}
									/>
									{#if localErrors.requesterPhone}
										<p class="field-error" id="requesterPhone-error" role="alert">
											{localErrors.requesterPhone}
										</p>
									{/if}
								</div>
							</div>
						</div>
					</section>

					<section class="form-section" aria-labelledby="support-title">
						<div class="vertical-align form-section-header">
							<ListChecks size={24} class="icon" aria-hidden="true" />
							<h2 id="support-title" class="form-section-title margin-left-s">Apoio Solicitado</h2>
						</div>
						<div class="form-section-body">
							<div class="field">
								<label class="input-label" for="logisticSupportRequested">
									Apoio Logístico Solicitado<span class="required-mark" aria-hidden="true">*</span>
								</label>
								<textarea
									class="form-control"
									data-textarea
									id="logisticSupportRequested"
									name="logisticSupportRequested"
									rows="3"
									required
									maxlength={ADHOC_MAX_LOGISTIC}
									bind:value={values.logisticSupportRequested}
									oninput={() => clearError('logisticSupportRequested')}
									aria-invalid={localErrors.logisticSupportRequested ? 'true' : undefined}
									aria-describedby={localErrors.logisticSupportRequested
										? 'logisticSupportRequested-error'
										: undefined}
								></textarea>
								{#if localErrors.logisticSupportRequested}
									<p class="field-error" id="logisticSupportRequested-error" role="alert">
										{localErrors.logisticSupportRequested}
									</p>
								{/if}
							</div>

							<div class="field field-half">
								<label class="input-label" for="requestedAmount">
									Montante Solicitado<span class="required-mark" aria-hidden="true">*</span>
								</label>
								<input
									class="form-control"
									data-input
									id="requestedAmount"
									name="requestedAmount"
									type="number"
									step="any"
									required
									value={values.requestedAmount}
									oninput={(event) => {
										values.requestedAmount = event.currentTarget.value;
										clearError('requestedAmount');
									}}
									aria-invalid={localErrors.requestedAmount ? 'true' : undefined}
									aria-describedby={localErrors.requestedAmount ? 'requestedAmount-error' : undefined}
								/>
								{#if localErrors.requestedAmount}
									<p class="field-error" id="requestedAmount-error" role="alert">
										{localErrors.requestedAmount}
									</p>
								{/if}
							</div>
						</div>
					</section>

					<div class="turnstile-wrap pama-turnstile">
						<TurnstileWidget
							siteKey={data.turnstileSiteKey}
							bypass={data.turnstileBypass}
							action="AGL-LP-PAMA-AdHoc"
							{resetKey}
							onReady={(api) => (turnstileApi = api)}
						/>
					</div>

					<div class="pama-actions pama-actions-end">
						<button type="submit" class="btn btn-success" disabled={pending}>
							{#if pending}
								<span class="btn-spinner" aria-hidden="true"></span>
							{/if}
							Submeter
						</button>
					</div>
				</div>
			</form>
		{/if}
	</main>
</div>
