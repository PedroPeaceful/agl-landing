<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { onMount } from 'svelte';
	import {
		Newspaper,
		User,
		Paperclip,
		CloudUpload,
		ArrowRight,
		ArrowLeft,
		Plus,
		Pencil,
		Check,
		PlusCircle,
		Users,
		Banknote,
		Calendar,
		MapPin,
		Trash2,
		List,
		CircleCheck,
		CircleAlert,
		X
	} from '@lucide/svelte';
	import type { PageProps } from './$types';
	import TurnstileWidget from '#lib/components/TurnstileWidget.svelte';
	import {
		EMPTY_ACTIVITY_VALUES,
		EMPTY_HEADER_VALUES,
		PAMA_MESSAGES,
		formatActivityDate,
		validateActivity,
		validateActivities,
		validateAnnualPlanHeader,
		validateAttachments,
		hasHeaderErrors,
		type ActivityErrors,
		type ActivityValues,
		type AnnualPlanErrors,
		type AnnualPlanHeaderValues
	} from '#lib/pama-rules.js';

	type ActionFailure = {
		success: false;
		errors: AnnualPlanErrors;
		header: AnnualPlanHeaderValues;
		activities: ActivityValues[];
		attachmentNames: string[];
	};

	let { data, form }: PageProps = $props();

	onMount(() => {
		document.documentElement.dataset.landingHydrated = 'true';
	});

	const initialFailure = (() => {
		if (form && form.success === false) return form as ActionFailure;
		return null;
	})();

	let step = $state(0);
	let header = $state<AnnualPlanHeaderValues>({
		...EMPTY_HEADER_VALUES,
		...(initialFailure?.header ?? {})
	});
	let activities = $state<ActivityValues[]>(
		initialFailure?.activities ? initialFailure.activities.map((item) => ({ ...item })) : []
	);
	let files = $state<File[]>([]);
	let localErrors = $state<AnnualPlanErrors>(
		initialFailure?.errors ? { ...initialFailure.errors } : {}
	);
	let planFeedback = $state<string | null>(
		initialFailure ? PAMA_MESSAGES.fixErrors : null
	);
	let pending = $state(false);
	let resetKey = $state(0);
	let turnstileApi = $state<{ reset: () => void } | null>(null);
	let attachmentInput = $state<HTMLInputElement | undefined>();
	let dragging = $state(false);
	let editorOpen = $state(false);
	let editingIndex = $state(-1);
	let activityDraft = $state<ActivityValues>({ ...EMPTY_ACTIVITY_VALUES });
	let activityErrors = $state<ActivityErrors>({});
	let activityFeedback = $state<string | null>(null);

	const success = $derived(form?.success === true);
	const submittedAssociationName = $derived(
		form && form.success === true ? form.associationName : ''
	);
	const fileMetas = $derived(
		files.map((file) => ({ name: file.name, size: file.size, type: file.type }))
	);
	const feedback = $derived(planFeedback);

	$effect(() => {
		if (!form || form.success !== false) return;
		const failure = form as ActionFailure;
		localErrors = { ...failure.errors };
		if (hasHeaderErrors(failure.errors) || failure.errors.attachments) step = 0;
		else step = 1;
		planFeedback = failure.errors.turnstile ?? PAMA_MESSAGES.fixErrors;
	});

	function clearHeaderError(key: keyof AnnualPlanHeaderValues) {
		if (localErrors[key]) {
			const next = { ...localErrors };
			delete next[key];
			localErrors = next;
		}
		if (planFeedback === PAMA_MESSAGES.fixErrors) planFeedback = null;
	}

	function clearAttachmentError() {
		if (localErrors.attachments) {
			const next = { ...localErrors };
			delete next.attachments;
			localErrors = next;
		}
		if (planFeedback === PAMA_MESSAGES.fixErrors) planFeedback = null;
	}

	function scrollToForm() {
		if (typeof document === 'undefined') return;
		document.querySelector('.pama-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	function validateStep1() {
		const headerErrors = validateAnnualPlanHeader(header, data.planYears);
		const attachmentError = validateAttachments(fileMetas);
		const errors: AnnualPlanErrors = {
			...headerErrors,
			...(attachmentError ? { attachments: attachmentError } : {})
		};
		localErrors = errors;
		if (Object.keys(errors).length > 0) {
			planFeedback = PAMA_MESSAGES.fixErrors;
			return false;
		}
		return true;
	}

	function continueToStep2() {
		if (!validateStep1()) {
			scrollToForm();
			return;
		}
		localErrors = {};
		planFeedback = null;
		step = 1;
		scrollToForm();
	}

	function goBack() {
		step = 0;
		planFeedback = null;
		scrollToForm();
	}

	function addFiles(incoming: File[]) {
		if (incoming.length === 0) return;
		const proposed = [...files, ...incoming];
		const error = validateAttachments(
			proposed.map((file) => ({ name: file.name, size: file.size, type: file.type }))
		);
		if (error) {
			localErrors = { ...localErrors, attachments: error };
			return;
		}
		files = proposed;
		clearAttachmentError();
	}

	function onFilesSelected(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const selected = Array.from(input.files ?? []);
		addFiles(selected);
		input.value = '';
	}

	function onFilesDrop(event: DragEvent) {
		event.preventDefault();
		dragging = false;
		addFiles(Array.from(event.dataTransfer?.files ?? []));
	}

	function removeFile(index: number) {
		files = files.filter((_, itemIndex) => itemIndex !== index);
		clearAttachmentError();
	}

	function openNewActivity() {
		editingIndex = -1;
		activityDraft = { ...EMPTY_ACTIVITY_VALUES };
		activityErrors = {};
		activityFeedback = null;
		editorOpen = true;
		planFeedback = null;
	}

	function editActivity(index: number) {
		editingIndex = index;
		activityDraft = { ...activities[index] };
		activityErrors = {};
		activityFeedback = null;
		editorOpen = true;
		planFeedback = null;
		const next = { ...localErrors };
		delete next.activities;
		delete next.activityErrors;
		localErrors = next;
		requestAnimationFrame(() => {
			document.querySelector('.pama-accordion')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
		});
	}

	function cancelEditor() {
		editorOpen = false;
		editingIndex = -1;
		activityDraft = { ...EMPTY_ACTIVITY_VALUES };
		activityErrors = {};
		activityFeedback = null;
	}

	function toggleEditor() {
		if (editorOpen) cancelEditor();
		else openNewActivity();
	}

	function clearActivityError(key: keyof ActivityValues) {
		if (activityErrors[key]) {
			const next = { ...activityErrors };
			delete next[key];
			activityErrors = next;
		}
		activityFeedback = null;
	}

	function saveActivity() {
		const errors = validateActivity(activityDraft);
		if (Object.keys(errors).length > 0) {
			activityErrors = errors;
			activityFeedback = PAMA_MESSAGES.fixErrors;
			return;
		}
		const cleaned: ActivityValues = {
			title: activityDraft.title.trim(),
			description: activityDraft.description.trim(),
			location: activityDraft.location.trim(),
			plannedStartDate: activityDraft.plannedStartDate.trim(),
			plannedEndDate: activityDraft.plannedEndDate.trim(),
			requestedBudget: activityDraft.requestedBudget.trim(),
			expectedParticipants: activityDraft.expectedParticipants.trim(),
			requestedLogisticSupport: activityDraft.requestedLogisticSupport.trim()
		};
		if (editingIndex >= 0) {
			activities = activities.map((activity, index) =>
				index === editingIndex ? cleaned : activity
			);
		} else {
			activities = [...activities, cleaned];
		}
		const next = { ...localErrors };
		delete next.activities;
		if (next.activityErrors) {
			const nextActivityErrors = [...next.activityErrors];
			if (editingIndex >= 0) nextActivityErrors[editingIndex] = {};
			if (!nextActivityErrors.some((item) => item && Object.keys(item).length > 0))
				delete next.activityErrors;
			else next.activityErrors = nextActivityErrors;
		}
		localErrors = next;
		cancelEditor();
	}

	function removeActivity(index: number) {
		activities = activities.filter((_, itemIndex) => itemIndex !== index);
		if (editingIndex === index) cancelEditor();
		else if (editingIndex > index) editingIndex -= 1;
		const next = { ...localErrors };
		if (next.activityErrors) {
			const nextActivityErrors = next.activityErrors.filter((_, itemIndex) => itemIndex !== index);
			if (nextActivityErrors.some((item) => item && Object.keys(item).length > 0))
				next.activityErrors = nextActivityErrors;
			else delete next.activityErrors;
		}
		localErrors = next;
	}

	function resetTurnstile() {
		resetKey += 1;
		turnstileApi?.reset();
	}

	function truncatedDescription(value: string) {
		const trimmed = value.trim();
		return trimmed.length > 50 ? `${trimmed.slice(0, 50)}...` : trimmed;
	}

	const submit: SubmitFunction = ({ formData, cancel }) => {
		if (pending) {
			cancel();
			return;
		}
		if (editorOpen) {
			planFeedback =
				editingIndex >= 0 ? PAMA_MESSAGES.editingOpen : PAMA_MESSAGES.addingOpen;
			cancel();
			scrollToForm();
			return;
		}
		const headerErrors = validateAnnualPlanHeader(header, data.planYears);
		const attachmentError = validateAttachments(fileMetas);
		const activityResult = validateActivities(activities);
		const errors: AnnualPlanErrors = {
			...headerErrors,
			...(attachmentError ? { attachments: attachmentError } : {}),
			...(activityResult.activities ? { activities: activityResult.activities } : {}),
			...(activityResult.activityErrors?.some((item) => Object.keys(item).length > 0)
				? { activityErrors: activityResult.activityErrors }
				: {})
		};
		if (Object.keys(errors).length > 0) {
			localErrors = errors;
			if (hasHeaderErrors(errors) || errors.attachments) step = 0;
			else step = 1;
			planFeedback = PAMA_MESSAGES.fixErrors;
			cancel();
			scrollToForm();
			return;
		}
		localErrors = {};
		planFeedback = null;
		pending = true;
		formData.delete('attachments');
		for (const file of files) formData.append('attachments', file, file.name);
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
	<title>Plano Anual de Atividades</title>
</svelte:head>

<div class="site-shell">
	<header class="header">
		<div class="header-content">
			<h1 class="heading2">Plano Anual de Atividades</h1>
			<p class="heading5">{data.organizationName}</p>
			<p class="header-label">Registe o plano anual e as respetivas atividades</p>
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
						O plano anual da associação {submittedAssociationName} foi submetido com sucesso. As
						atualizações de estado serão enviadas por e-mail.
					</p>
				</div>
			</div>
		{:else}
			<form
				method="POST"
				enctype="multipart/form-data"
				class="form-card form-default pama-form"
				use:enhance={submit}
				novalidate
				aria-busy={pending}
			>
				{#if feedback}
					<div class="pama-feedback" role="alert">
						<CircleAlert size={18} class="pama-feedback-icon" aria-hidden="true" />
						<span>{feedback}</span>
					</div>
				{/if}

				<div class="wizard" aria-label="Passos do formulário">
					<div class="wizard-step {step === 0 ? 'is-active' : step > 0 ? 'is-done' : ''}">
						<div class="wizard-item-icon">1</div>
						<span class="wizard-item-label">Dados do Plano</span>
					</div>
					<div class="wizard-step {step === 1 ? 'is-active' : ''}">
						<div class="wizard-item-icon">2</div>
						<span class="wizard-item-label">Atividades do Plano</span>
					</div>
				</div>

				{#if step === 0}
					<div class="wizard-panel">
						<section class="form-section" aria-labelledby="plan-info-title">
							<div class="vertical-align form-section-header">
								<Newspaper size={24} class="icon" aria-hidden="true" />
								<h2 id="plan-info-title" class="form-section-title margin-left-s">
									Informação Geral do Plano
								</h2>
							</div>
							<div class="form-section-body">
								<div class="field-grid field-grid-3">
									<div class="field">
										<label class="input-label" for="associationName">
											Nome da associação<span class="required-mark" aria-hidden="true">*</span>
										</label>
										<input
											class="form-control"
											data-input
											id="associationName"
											name="associationName"
											type="text"
											maxlength="250"
											autocomplete="organization"
											bind:value={header.associationName}
											oninput={() => clearHeaderError('associationName')}
											aria-invalid={localErrors.associationName ? 'true' : undefined}
											aria-describedby={localErrors.associationName ? 'associationName-error' : undefined}
										/>
										{#if localErrors.associationName}
											<p class="field-error" id="associationName-error" role="alert">
												{localErrors.associationName}
											</p>
										{/if}
									</div>

									<div class="field">
										<label class="input-label" for="associationNif">
											NIF da associação<span class="required-mark" aria-hidden="true">*</span>
										</label>
										<input
											class="form-control"
											data-input
											id="associationNif"
											name="associationNif"
											type="text"
											required
											maxlength="9"
											inputmode="numeric"
											bind:value={header.associationNif}
											oninput={() => clearHeaderError('associationNif')}
											aria-invalid={localErrors.associationNif ? 'true' : undefined}
											aria-describedby={localErrors.associationNif ? 'associationNif-error' : undefined}
										/>
										{#if localErrors.associationNif}
											<p class="field-error" id="associationNif-error" role="alert">
												{localErrors.associationNif}
											</p>
										{/if}
									</div>

									<div class="field">
										<label class="input-label" for="planYear">
											Ano do plano<span class="required-mark" aria-hidden="true">*</span>
										</label>
										<select
											class="form-control"
											id="planYear"
											name="planYear"
											required
											bind:value={header.planYear}
											onchange={() => clearHeaderError('planYear')}
											aria-invalid={localErrors.planYear ? 'true' : undefined}
											aria-describedby={localErrors.planYear ? 'planYear-error' : undefined}
										>
											<option value="">Selecionar</option>
											{#each data.planYears as year}
												<option value={String(year)}>{year}</option>
											{/each}
										</select>
										{#if localErrors.planYear}
											<p class="field-error" id="planYear-error" role="alert">
												{localErrors.planYear}
											</p>
										{/if}
									</div>
								</div>

								<div class="field">
									<label class="input-label" for="planTitle">
										Título do plano<span class="required-mark" aria-hidden="true">*</span>
									</label>
									<input
										class="form-control"
										data-input
										id="planTitle"
										name="planTitle"
										type="text"
										required
										maxlength="250"
										bind:value={header.planTitle}
										oninput={() => clearHeaderError('planTitle')}
										aria-invalid={localErrors.planTitle ? 'true' : undefined}
										aria-describedby={localErrors.planTitle ? 'planTitle-error' : undefined}
									/>
									{#if localErrors.planTitle}
										<p class="field-error" id="planTitle-error" role="alert">
											{localErrors.planTitle}
										</p>
									{/if}
								</div>

								<div class="field">
									<label class="input-label" for="summary">
										Sumário do plano<span class="required-mark" aria-hidden="true">*</span>
									</label>
									<textarea
										class="form-control"
										data-textarea
										id="summary"
										name="summary"
										rows="3"
										required
										maxlength="2000"
										placeholder="Descreva brevemente os principais objetivos, impacto social e metas planeadas."
										bind:value={header.summary}
										oninput={() => clearHeaderError('summary')}
										aria-invalid={localErrors.summary ? 'true' : undefined}
										aria-describedby={localErrors.summary ? 'summary-error' : undefined}
									></textarea>
									{#if localErrors.summary}
										<p class="field-error" id="summary-error" role="alert">
											{localErrors.summary}
										</p>
									{/if}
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
										Nome completo<span class="required-mark" aria-hidden="true">*</span>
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
										bind:value={header.requesterName}
										oninput={() => clearHeaderError('requesterName')}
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
											autocomplete="tel"
											placeholder=""
											bind:value={header.requesterPhone}
											oninput={() => clearHeaderError('requesterPhone')}
											aria-invalid={localErrors.requesterPhone ? 'true' : undefined}
											aria-describedby={localErrors.requesterPhone ? 'requesterPhone-error' : undefined}
										/>
										{#if localErrors.requesterPhone}
											<p class="field-error" id="requesterPhone-error" role="alert">
												{localErrors.requesterPhone}
											</p>
										{/if}
									</div>

									<div class="field">
										<label class="input-label" for="requesterEmail">
											E-mail de contacto<span class="required-mark" aria-hidden="true">*</span>
										</label>
										<input
											class="form-control"
											data-input
											id="requesterEmail"
											name="requesterEmail"
											type="email"
											required
											maxlength="255"
											autocomplete="email"
											bind:value={header.requesterEmail}
											oninput={() => clearHeaderError('requesterEmail')}
											aria-invalid={localErrors.requesterEmail ? 'true' : undefined}
											aria-describedby={localErrors.requesterEmail ? 'requesterEmail-error' : undefined}
										/>
										{#if localErrors.requesterEmail}
											<p class="field-error" id="requesterEmail-error" role="alert">
												{localErrors.requesterEmail}
											</p>
										{/if}
									</div>
								</div>
							</div>
						</section>

						<section class="form-section" aria-labelledby="attachments-title">
							<div class="vertical-align form-section-header">
								<Paperclip size={24} class="icon" aria-hidden="true" />
								<h2 id="attachments-title" class="form-section-title margin-left-s">
									Anexos e Documentação
								</h2>
							</div>
							<div class="form-section-body">
								<div
									class="upload-box pama-upload"
									role="group"
									aria-labelledby="attachments-title"
									class:has-error={Boolean(localErrors.attachments)}
									class:is-dragging={dragging}
									ondragover={(event) => {
										event.preventDefault();
										dragging = true;
									}}
									ondragleave={() => (dragging = false)}
									ondrop={onFilesDrop}
								>
									<input
										bind:this={attachmentInput}
										class="upload-input"
										type="file"
										multiple
										accept=".pdf,.png,.jpg,.jpeg,.docx,application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
										aria-label="Anexar ficheiros"
										onchange={onFilesSelected}
									/>
									<span class="upload-icon">
										<CloudUpload size={36} aria-hidden="true" />
									</span>
									<span class="upload-title">Arraste e largue ficheiros ou clique para selecionar</span>
									<span class="upload-subtext">Formatos permitidos: PDF, PNG, JPG, DOCX (Máx 5 MB)</span>
								</div>

								{#if files.length > 0}
									<ul class="attachment-list">
										{#each files as file, index (file.name + '-' + index)}
											<li class="attachment-item">
												<span class="attachment-name">{file.name}</span>
												<button
													type="button"
													class="attachment-remove"
													aria-label={`Remover ${file.name}`}
													onclick={() => removeFile(index)}
												>
													<X size={16} aria-hidden="true" />
												</button>
											</li>
										{/each}
									</ul>
								{/if}

								{#if localErrors.attachments}
									<p class="field-error" role="alert">{localErrors.attachments}</p>
								{/if}
							</div>
						</section>

						<div class="pama-actions pama-actions-end">
							<button type="button" class="btn btn-primary" onclick={continueToStep2}>
								Continuar para passo 2
								<ArrowRight size={18} aria-hidden="true" />
							</button>
						</div>
					</div>
				{:else}
					<div class="wizard-panel">
						<input type="hidden" name="associationName" value={header.associationName} />
						<input type="hidden" name="associationNif" value={header.associationNif} />
						<input type="hidden" name="planYear" value={header.planYear} />
						<input type="hidden" name="planTitle" value={header.planTitle} />
						<input type="hidden" name="summary" value={header.summary} />
						<input type="hidden" name="requesterName" value={header.requesterName} />
						<input type="hidden" name="requesterPhone" value={header.requesterPhone} />
						<input type="hidden" name="requesterEmail" value={header.requesterEmail} />
						<input type="hidden" name="activities" value={JSON.stringify(activities)} />

						<p class="pama-intro">
							Adicione as atividades individuais que farão parte do plano anual desta associação. Pode
							adicionar tantas quantas julgar necessárias.
						</p>

						<div class="pama-accordion" class:is-open={editorOpen}>
							<button
								type="button"
								class="accordion-toggle"
								aria-expanded={editorOpen}
								aria-controls="activity-editor-panel"
								onclick={toggleEditor}
							>
								{#if editingIndex >= 0}
									<Pencil size={18} class="accordion-icon" aria-hidden="true" />
								{:else}
									<Plus size={18} class="accordion-icon" aria-hidden="true" />
								{/if}
								<span>
									{editorOpen
										? editingIndex >= 0
											? 'A Editar Atividade'
											: 'Detalhes da Nova Atividade'
										: editingIndex >= 0
											? 'A Editar Atividade'
											: 'Criar Nova Atividade'}
								</span>
							</button>

							{#if editorOpen}
								<div id="activity-editor-panel" class="activity-editor">
									{#if activityFeedback}
										<div class="pama-feedback pama-feedback-inline" role="alert">
											<CircleAlert size={18} class="pama-feedback-icon" aria-hidden="true" />
											<span>{activityFeedback}</span>
										</div>
									{/if}

									<div class="field">
										<label class="input-label" for="activityTitle">
											Nome da Atividade<span class="required-mark" aria-hidden="true">*</span>
										</label>
										<input
											class="form-control"
											data-input
											id="activityTitle"
											type="text"
											required
											maxlength="250"
											bind:value={activityDraft.title}
											oninput={() => clearActivityError('title')}
											aria-invalid={activityErrors.title ? 'true' : undefined}
											aria-describedby={activityErrors.title ? 'activityTitle-error' : undefined}
										/>
										{#if activityErrors.title}
											<p class="field-error" id="activityTitle-error" role="alert">
												{activityErrors.title}
											</p>
										{/if}
									</div>

									<div class="field">
										<label class="input-label" for="activityDescription">
											Descrição da Atividade<span class="required-mark" aria-hidden="true">*</span>
										</label>
										<textarea
											class="form-control"
											data-textarea
											id="activityDescription"
											rows="2"
											required
											maxlength="2000"
											placeholder="Descreva os objetivos, a dinâmica e o público-alvo desta atividade específica."
											bind:value={activityDraft.description}
											oninput={() => clearActivityError('description')}
											aria-invalid={activityErrors.description ? 'true' : undefined}
											aria-describedby={activityErrors.description ? 'activityDescription-error' : undefined}
										></textarea>
										{#if activityErrors.description}
											<p class="field-error" id="activityDescription-error" role="alert">
												{activityErrors.description}
											</p>
										{/if}
									</div>

									<div class="field">
										<label class="input-label" for="activityLocation">
											Localização da Atividade<span class="required-mark" aria-hidden="true">*</span>
										</label>
										<input
											class="form-control"
											data-input
											id="activityLocation"
											type="text"
											required
											maxlength="250"
											bind:value={activityDraft.location}
											oninput={() => clearActivityError('location')}
											aria-invalid={activityErrors.location ? 'true' : undefined}
											aria-describedby={activityErrors.location ? 'activityLocation-error' : undefined}
										/>
										{#if activityErrors.location}
											<p class="field-error" id="activityLocation-error" role="alert">
												{activityErrors.location}
											</p>
										{/if}
									</div>

									<div class="field-grid">
										<div class="field">
											<label class="input-label" for="activityStart">
												Data e hora de início de atividade<span class="required-mark" aria-hidden="true">*</span>
											</label>
											<input
												class="form-control"
												data-input
												id="activityStart"
												type="datetime-local"
												required
												bind:value={activityDraft.plannedStartDate}
												oninput={() => clearActivityError('plannedStartDate')}
												aria-invalid={activityErrors.plannedStartDate ? 'true' : undefined}
												aria-describedby={activityErrors.plannedStartDate ? 'activityStart-error' : undefined}
											/>
											{#if activityErrors.plannedStartDate}
												<p class="field-error" id="activityStart-error" role="alert">
													{activityErrors.plannedStartDate}
												</p>
											{/if}
										</div>

										<div class="field">
											<label class="input-label" for="activityEnd">
												Data e hora de fim da atividade<span class="required-mark" aria-hidden="true">*</span>
											</label>
											<input
												class="form-control"
												data-input
												id="activityEnd"
												type="datetime-local"
												required
												min={activityDraft.plannedStartDate || undefined}
												bind:value={activityDraft.plannedEndDate}
												oninput={() => clearActivityError('plannedEndDate')}
												aria-invalid={activityErrors.plannedEndDate ? 'true' : undefined}
												aria-describedby={activityErrors.plannedEndDate ? 'activityEnd-error' : undefined}
											/>
											{#if activityErrors.plannedEndDate}
												<p class="field-error" id="activityEnd-error" role="alert">
													{activityErrors.plannedEndDate}
												</p>
											{/if}
										</div>
									</div>

									<div class="field-grid">
										<div class="field">
											<label class="input-label" for="activityBudget">
												Montante Solicitado (€)<span class="required-mark" aria-hidden="true">*</span>
											</label>
											<input
												class="form-control"
												data-input
												id="activityBudget"
												type="number"
												step="any"
												required
												value={activityDraft.requestedBudget}
												oninput={(event) => {
													activityDraft.requestedBudget = event.currentTarget.value;
													clearActivityError('requestedBudget');
												}}
												aria-invalid={activityErrors.requestedBudget ? 'true' : undefined}
												aria-describedby={activityErrors.requestedBudget ? 'activityBudget-error' : undefined}
											/>
											{#if activityErrors.requestedBudget}
												<p class="field-error" id="activityBudget-error" role="alert">
													{activityErrors.requestedBudget}
												</p>
											{/if}
										</div>

										<div class="field">
											<label class="input-label" for="activityParticipants">
												N.º de Participantes Esperados<span class="required-mark" aria-hidden="true">*</span>
											</label>
											<input
												class="form-control"
												data-input
												id="activityParticipants"
												type="number"
												step="1"
												required
												value={activityDraft.expectedParticipants}
												oninput={(event) => {
													activityDraft.expectedParticipants = event.currentTarget.value;
													clearActivityError('expectedParticipants');
												}}
												aria-invalid={activityErrors.expectedParticipants ? 'true' : undefined}
												aria-describedby={activityErrors.expectedParticipants ? 'activityParticipants-error' : undefined}
											/>
											{#if activityErrors.expectedParticipants}
												<p class="field-error" id="activityParticipants-error" role="alert">
													{activityErrors.expectedParticipants}
												</p>
											{/if}
										</div>
									</div>

									<div class="field">
										<label class="input-label" for="activityLogisticSupport">
											Apoio Logístico Solicitado<span class="required-mark" aria-hidden="true">*</span>
										</label>
										<textarea
											class="form-control"
											data-textarea
											id="activityLogisticSupport"
											rows="3"
											required
											maxlength="2000"
											bind:value={activityDraft.requestedLogisticSupport}
											oninput={() => clearActivityError('requestedLogisticSupport')}
											aria-invalid={activityErrors.requestedLogisticSupport ? 'true' : undefined}
											aria-describedby={activityErrors.requestedLogisticSupport ? 'activityLogisticSupport-error' : undefined}
										></textarea>
										{#if activityErrors.requestedLogisticSupport}
											<p class="field-error" id="activityLogisticSupport-error" role="alert">
												{activityErrors.requestedLogisticSupport}
											</p>
										{/if}
									</div>

									<div class="activity-editor-footer">
										<button type="button" class="btn btn-outline" onclick={cancelEditor}>
											{editingIndex >= 0 ? 'Cancelar Edição' : 'Cancelar'}
										</button>
										<button type="button" class="btn btn-primary" onclick={saveActivity}>
											{#if editingIndex >= 0}
												<Check size={18} aria-hidden="true" />
												Concluir Alterações
											{:else}
												<PlusCircle size={18} aria-hidden="true" />
												Adicionar Atividade ao Plano
											{/if}
										</button>
									</div>
								</div>
							{/if}
						</div>

						<section class="form-section" aria-labelledby="activities-list-title">
							<div class="vertical-align form-section-header">
								<List size={24} class="icon" aria-hidden="true" />
								<h2 id="activities-list-title" class="form-section-title margin-left-s">
									Lista de Atividades
								</h2>
							</div>
							<div class="form-section-body">
								{#if activities.length === 0}
									<p class="empty-text" class:has-error={Boolean(localErrors.activities)}>
										Nenhuma atividade adicionada a este plano. Adicione pelo menos uma atividade.
									</p>
								{:else}
									<div class="activity-list">
										{#each activities as activity, index (index)}
											<article class="activity-list-item">
												<div class="activity-card-content">
													<h3 class="activity-card-title">{activity.title}</h3>
													<div class="activity-meta-grid">
														<span class="activity-meta-item">
															<Users size={16} aria-hidden="true" />
															{activity.expectedParticipants} participantes
														</span>
														<span class="activity-meta-item">
															<Banknote size={16} aria-hidden="true" />
															{activity.requestedBudget} €
														</span>
														<span class="activity-meta-item">
															<Calendar size={16} aria-hidden="true" />
															{formatActivityDate(activity.plannedStartDate)} a
															{formatActivityDate(activity.plannedEndDate)}
														</span>
														<span class="activity-meta-item">
															<MapPin size={16} aria-hidden="true" />
															{activity.location}
														</span>
													</div>
													{#if activity.description.trim()}
														<p class="activity-description">
															{truncatedDescription(activity.description)}
														</p>
													{/if}
													{#if localErrors.activityErrors?.[index] && Object.keys(localErrors.activityErrors[index]).length > 0}
														<p class="field-error" role="alert">
															{Object.values(localErrors.activityErrors[index]).join(' ')}
														</p>
													{/if}
												</div>
												<div class="activity-actions">
													<button
														type="button"
														class="btn btn-primary btn-sm"
														onclick={() => editActivity(index)}
													>
														<Pencil size={14} aria-hidden="true" />
														Editar
													</button>
													<button
														type="button"
														class="btn btn-error btn-sm"
														onclick={() => removeActivity(index)}
													>
														<Trash2 size={14} aria-hidden="true" />
														Apagar
													</button>
												</div>
											</article>
										{/each}
									</div>
								{/if}
							</div>
						</section>

						<div class="turnstile-wrap pama-turnstile">
							<TurnstileWidget
								siteKey={data.turnstileSiteKey}
								bypass={data.turnstileBypass}
								action="AGL-LP-PAMA-Activities"
								{resetKey}
								onReady={(api) => (turnstileApi = api)}
							/>
						</div>

						<div class="pama-actions pama-actions-between">
							<button type="button" class="btn btn-outline" onclick={goBack}>
								<ArrowLeft size={18} aria-hidden="true" />
								Voltar ao Passo 1
							</button>
							<button type="submit" class="btn btn-success" disabled={pending}>
								{#if pending}
									<span class="btn-spinner" aria-hidden="true"></span>
								{:else}
									<CloudUpload size={18} aria-hidden="true" />
								{/if}
								Finalizar e Submeter Plano
							</button>
						</div>
					</div>
				{/if}
			</form>
		{/if}
	</main>
</div>
