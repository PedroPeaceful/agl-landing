<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { onDestroy, onMount } from 'svelte';
	import {
		User,
		PawPrint,
		Syringe,
		Camera,
		CloudUpload,
		CircleCheck
	} from '@lucide/svelte';
	import type { PageProps } from './$types';
	import TurnstileWidget from '#lib/components/TurnstileWidget.svelte';
	import {
		EMPTY_PET_VALUES,
		MAX_FILE_BYTES,
		MESSAGES,
		PHOTO_TYPES,
		readFileMeta,
		readPetFormValues,
		validatePetFiles,
		validatePetValues,
		type PetFormErrors,
		type PetFormValues
	} from '#lib/pet-rules.js';

	let { data, form }: PageProps = $props();

	onMount(() => {
		document.documentElement.dataset.landingHydrated = 'true';
	});

	let pending = $state(false);
	let clientErrors = $state<PetFormErrors | null>(null);
	let dismissed = $state<Record<string, boolean>>({});
	let resetKey = $state(0);
	let turnstileApi = $state<{ reset: () => void } | null>(null);
	let photoPreview = $state<string | null>(null);
	let photoName = $state('');
	let certificateName = $state('');
	let certificateDrag = $state(false);
	let certificateInput = $state<HTMLInputElement | undefined>();

	const success = $derived(form?.success === true);
	const petName = $derived(form && form.success === true ? form.petName : '');
	const formValues = $derived<PetFormValues>({
		...EMPTY_PET_VALUES,
		...(form && form.success === false ? form.values : {})
	});
	const serverErrors = $derived<PetFormErrors>(
		form && form.success === false ? form.errors : {}
	);
	const activeErrors = $derived.by(() => {
		const source = clientErrors ?? serverErrors;
		const visible: PetFormErrors = {};
		for (const key of Object.keys(source) as Array<keyof PetFormErrors>) {
			if (!dismissed[key] && source[key]) visible[key] = source[key];
		}
		return visible;
	});

	function errorId(field: string) {
		return activeErrors[field as keyof PetFormErrors] ? `${field}-error` : undefined;
	}

	function clearError(field: keyof PetFormErrors) {
		dismissed = { ...dismissed, [field]: true };
		if (clientErrors && field in clientErrors) {
			const next = { ...clientErrors };
			delete next[field];
			clientErrors = Object.keys(next).length ? next : null;
		}
	}

	function revokePhotoPreview() {
		if (photoPreview) URL.revokeObjectURL(photoPreview);
		photoPreview = null;
	}
	onDestroy(revokePhotoPreview);

	function onPhotoChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0] ?? null;
		revokePhotoPreview();
		photoName = '';
		if (!file) return;
		if (file.size > MAX_FILE_BYTES) {
			clientErrors = { ...(clientErrors ?? {}), photo: MESSAGES.photoTooLarge(file.name) };
			input.value = '';
			return;
		}
		if (!PHOTO_TYPES.has(file.type)) {
			clientErrors = { ...(clientErrors ?? {}), photo: MESSAGES.generic };
			input.value = '';
			return;
		}
		photoPreview = URL.createObjectURL(file);
		photoName = file.name;
		clearError('photo');
	}

	function onCertificateChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		certificateName = input.files?.[0]?.name ?? '';
		clearError('certificate');
	}

	function onCertificateDrop(event: DragEvent) {
		event.preventDefault();
		certificateDrag = false;
		const files = event.dataTransfer?.files;
		if (!files || !files.length || !certificateInput) return;
		certificateInput.files = files;
		certificateName = files[0].name;
		clearError('certificate');
	}

	function resetTurnstile() {
		resetKey += 1;
		turnstileApi?.reset();
	}

	const submit: SubmitFunction = ({ formData, cancel }) => {
		if (pending) {
			cancel();
			return;
		}
		const values = readPetFormValues(formData);
		const errors: PetFormErrors = {
			...validatePetValues(values),
			...validatePetFiles(readFileMeta(formData, 'photo'), readFileMeta(formData, 'certificate'))
		};
		if (Object.keys(errors).length > 0) {
			clientErrors = errors;
			dismissed = {};
			cancel();
			return;
		}
		clientErrors = null;
		dismissed = {};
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
	<title>Registo de Animal</title>
</svelte:head>

<div class="site-shell">
	<header class="header">
		<div class="header-content">
			<h1 class="heading2">Registo de Animal</h1>
			<p class="heading5">{data.organizationName}</p>
			<p class="header-label">Preencha os dados do proprietário e do animal.</p>
		</div>
	</header>

	<main class="main-content" id="main">
		{#if success}
			<div class="form-card">
				<div class="success-panel">
					<div class="success-icon-box">
						<CircleCheck size={36} class="icon icon-green" aria-hidden="true" />
					</div>
					<h2 class="success-title">Submissão concluída!</h2>
					<p class="success-text">
						O registo de {petName} foi submetido com sucesso. Receberá atualizações de estado por
						e-mail.
					</p>
				</div>
			</div>
		{:else}
			<form
				method="POST"
				enctype="multipart/form-data"
				class="form-card form-default"
				use:enhance={submit}
				novalidate
				aria-busy={pending}
			>
				{#if activeErrors.form}
					<p class="form-alert" role="alert">{activeErrors.form}</p>
				{/if}

				<section class="form-section" aria-labelledby="owner-details-title">
					<div class="vertical-align form-section-header">
						<User size={20} class="icon" aria-hidden="true" />
						<h2 id="owner-details-title" class="form-section-title margin-left-s">
							Detalhes do proprietário
						</h2>
					</div>
					<div class="form-section-body">
						<div class="field">
							<label class="input-label" for="ownerName">
								Nome do proprietário<span class="required-mark" aria-hidden="true">*</span>
							</label>
							<input
								class="form-control"
								data-input
								id="ownerName"
								name="ownerName"
								type="text"
								autocomplete="name"
								required
								maxlength="250"
								placeholder="ex: Maria Silva"
								value={formValues.ownerName}
								aria-invalid={activeErrors.ownerName ? 'true' : undefined}
								aria-describedby={errorId('ownerName')}
								oninput={() => clearError('ownerName')}
							/>
							{#if activeErrors.ownerName}
								<p class="field-error" id="ownerName-error" role="alert">{activeErrors.ownerName}</p>
							{/if}
						</div>

						<div class="field-grid">
							<div class="field">
								<label class="input-label" for="ownerEmail">
									E-mail do proprietário<span class="required-mark" aria-hidden="true">*</span>
								</label>
								<input
									class="form-control"
									data-input
									id="ownerEmail"
									name="ownerEmail"
									type="email"
									autocomplete="email"
									required
									placeholder="ex: proprietario@exemplo.pt"
									value={formValues.ownerEmail}
									aria-invalid={activeErrors.ownerEmail ? 'true' : undefined}
									aria-describedby={errorId('ownerEmail')}
									oninput={() => clearError('ownerEmail')}
								/>
								{#if activeErrors.ownerEmail}
									<p class="field-error" id="ownerEmail-error" role="alert">{activeErrors.ownerEmail}</p>
								{/if}
							</div>
							<div class="field">
								<label class="input-label" for="ownerPhone">
									Telefone do proprietário<span class="required-mark" aria-hidden="true">*</span>
								</label>
								<input
									class="form-control"
									data-input
									id="ownerPhone"
									name="ownerPhone"
									type="tel"
									inputmode="tel"
									autocomplete="tel"
									required
									placeholder="ex: +351 912 345 678"
									value={formValues.ownerPhone}
									aria-invalid={activeErrors.ownerPhone ? 'true' : undefined}
									aria-describedby={errorId('ownerPhone')}
									oninput={() => clearError('ownerPhone')}
								/>
								{#if activeErrors.ownerPhone}
									<p class="field-error" id="ownerPhone-error" role="alert">{activeErrors.ownerPhone}</p>
								{/if}
							</div>
						</div>
					</div>
				</section>

				<section class="form-section" aria-labelledby="pet-details-title">
					<div class="vertical-align form-section-header">
						<PawPrint size={20} class="icon" aria-hidden="true" />
						<h2 id="pet-details-title" class="form-section-title margin-left-s">Detalhes do animal</h2>
					</div>
					<div class="form-section-body">
						{#if data.lookupFailed}
							<p class="form-alert" role="alert">
								Não foi possível carregar as listas de seleção. Atualize a página ou tente novamente
								mais tarde.
							</p>
						{:else}
							<div class="field-grid">
								<div class="field">
									<label class="input-label" for="petName">
										Nome do animal<span class="required-mark" aria-hidden="true">*</span>
									</label>
									<input
										class="form-control"
										data-input
										id="petName"
										name="petName"
										type="text"
										required
										maxlength="250"
										placeholder="ex: Rex"
										value={formValues.petName}
										aria-invalid={activeErrors.petName ? 'true' : undefined}
										aria-describedby={errorId('petName')}
										oninput={() => clearError('petName')}
									/>
									{#if activeErrors.petName}
										<p class="field-error" id="petName-error" role="alert">{activeErrors.petName}</p>
									{/if}
								</div>
								<div class="field">
									<label class="input-label" for="microchipNumber">
										Número do microchip<span class="required-mark" aria-hidden="true">*</span>
									</label>
									<input
										class="form-control"
										data-input
										id="microchipNumber"
										name="microchipNumber"
										type="text"
										required
										maxlength="50"
										placeholder="ex: 982 000 123 456 789"
										value={formValues.microchipNumber}
										aria-invalid={activeErrors.microchipNumber ? 'true' : undefined}
										aria-describedby={errorId('microchipNumber')}
										oninput={() => clearError('microchipNumber')}
									/>
									{#if activeErrors.microchipNumber}
										<p class="field-error" id="microchipNumber-error" role="alert">
											{activeErrors.microchipNumber}
										</p>
									{/if}
								</div>
							</div>

							<div class="field-grid">
								<div class="field">
									<label class="input-label" for="speciesId">
										Espécie<span class="required-mark" aria-hidden="true">*</span>
									</label>
									<select
										class="form-control"
										data-input
										id="speciesId"
										name="speciesId"
										required
										aria-invalid={activeErrors.speciesId ? 'true' : undefined}
										aria-describedby={errorId('speciesId')}
										onchange={() => clearError('speciesId')}
									>
										<option value="" disabled selected={formValues.speciesId === ''}>
											Selecione uma espécie
										</option>
										{#each data.species as item (item.id)}
											<option value={item.id} selected={formValues.speciesId === item.id}>
												{item.name}
											</option>
										{/each}
									</select>
									{#if activeErrors.speciesId}
										<p class="field-error" id="speciesId-error" role="alert">{activeErrors.speciesId}</p>
									{/if}
								</div>
								<div class="field">
									<label class="input-label" for="breedId">
										Raça<span class="required-mark" aria-hidden="true">*</span>
									</label>
									<select
										class="form-control"
										data-input
										id="breedId"
										name="breedId"
										required
										aria-invalid={activeErrors.breedId ? 'true' : undefined}
										aria-describedby={errorId('breedId')}
										onchange={() => clearError('breedId')}
									>
										<option value="" disabled selected={formValues.breedId === ''}>
											Selecione uma raça
										</option>
										{#each data.breeds as item (item.id)}
											<option value={item.id} selected={formValues.breedId === item.id}>
												{item.name}
											</option>
										{/each}
									</select>
									{#if activeErrors.breedId}
										<p class="field-error" id="breedId-error" role="alert">{activeErrors.breedId}</p>
									{/if}
								</div>
							</div>

							<div class="field-grid">
								<div class="field">
									<label class="input-label" for="dateOfBirth">Data de nascimento</label>
									<input
										class="form-control"
										data-input
										id="dateOfBirth"
										name="dateOfBirth"
										type="date"
										value={formValues.dateOfBirth}
										aria-invalid={activeErrors.dateOfBirth ? 'true' : undefined}
										aria-describedby={errorId('dateOfBirth')}
										oninput={() => clearError('dateOfBirth')}
									/>
									{#if activeErrors.dateOfBirth}
										<p class="field-error" id="dateOfBirth-error" role="alert">
											{activeErrors.dateOfBirth}
										</p>
									{/if}
								</div>
								<div class="field">
									<label class="input-label" for="sexId">Sexo</label>
									<select
										class="form-control"
										data-input
										id="sexId"
										name="sexId"
										aria-invalid={activeErrors.sexId ? 'true' : undefined}
										onchange={() => clearError('sexId')}
									>
										<option value="" selected={formValues.sexId === ''}>Selecione o sexo</option>
										{#each data.sexes as item (item.id)}
											<option value={item.id} selected={formValues.sexId === item.id}>
												{item.name}
											</option>
										{/each}
									</select>
									{#if activeErrors.sexId}
										<p class="field-error" role="alert">{activeErrors.sexId}</p>
									{/if}
								</div>
							</div>

							<div class="field-grid">
								<div class="field">
									<label class="input-label" for="colorAndMarkings">Cor e marcas</label>
									<input
										class="form-control"
										data-input
										id="colorAndMarkings"
										name="colorAndMarkings"
										type="text"
										maxlength="250"
										placeholder="ex: preto com uma mancha branca no peito"
										value={formValues.colorAndMarkings}
										aria-invalid={activeErrors.colorAndMarkings ? 'true' : undefined}
										aria-describedby={errorId('colorAndMarkings')}
										oninput={() => clearError('colorAndMarkings')}
									/>
									{#if activeErrors.colorAndMarkings}
										<p class="field-error" id="colorAndMarkings-error" role="alert">
											{activeErrors.colorAndMarkings}
										</p>
									{/if}
								</div>
								<div class="field">
									<label class="input-label" for="weightKg">Peso (Kg)</label>
									<input
										class="form-control"
										data-input
										id="weightKg"
										name="weightKg"
										type="number"
										step="0.01"
										min="0"
										inputmode="decimal"
										placeholder="ex: 4.5"
										value={formValues.weightKg}
										aria-invalid={activeErrors.weightKg ? 'true' : undefined}
										aria-describedby={errorId('weightKg')}
										oninput={() => clearError('weightKg')}
									/>
									{#if activeErrors.weightKg}
										<p class="field-error" id="weightKg-error" role="alert">{activeErrors.weightKg}</p>
									{/if}
								</div>
							</div>

							<div class="field">
								<span class="input-label" id="sterilized-label">Esterilizado</span>
								<div class="checkbox-field">
									<input
										class="checkbox"
										type="checkbox"
										id="sterilized"
										name="sterilized"
										aria-labelledby="sterilized-label"
										checked={formValues.sterilized}
									/>
								</div>
							</div>

							<div class="field">
								<label class="input-label" for="notes">Notas</label>
								<textarea
									class="form-control"
									data-textarea
									id="notes"
									name="notes"
									rows="3"
									maxlength="2000"
									placeholder="Adicione historial médico, notas comportamentais ou instruções de alimentação."
									value={formValues.notes}
									aria-invalid={activeErrors.notes ? 'true' : undefined}
									aria-describedby={errorId('notes')}
									oninput={() => clearError('notes')}
								></textarea>
								{#if activeErrors.notes}
									<p class="field-error" id="notes-error" role="alert">{activeErrors.notes}</p>
								{/if}
							</div>

							<div class="upload-field">
								<span class="input-label" id="photo-label">Fotografia do animal</span>
								<div class="upload-box" class:has-error={!!activeErrors.photo}>
									<input
										class="upload-input"
										type="file"
										name="photo"
										accept="image/png,image/jpeg"
										aria-labelledby="photo-label"
										onchange={onPhotoChange}
									/>
									{#if photoPreview}
										<img
											class="photo-preview"
											src={photoPreview}
											alt="Pré-visualização da fotografia do animal"
										/>
										<span class="upload-title">Clique para alterar a fotografia</span>
									{:else}
										<span class="upload-icon"><Camera size={24} aria-hidden="true" /></span>
										<span class="upload-title">Clique para escolher uma fotografia do animal</span>
									{/if}
									{#if photoPreview}
										<span class="upload-file">{photoName}</span>
									{:else}
										<span class="upload-hint">JPG ou PNG, máx. 5 MB</span>
									{/if}
								</div>
								{#if activeErrors.photo}
									<p class="field-error" role="alert">{activeErrors.photo}</p>
								{/if}
							</div>
						{/if}
					</div>
				</section>

				<section class="form-section" aria-labelledby="vaccination-details-title">
					<div class="vertical-align form-section-header">
						<Syringe size={20} class="icon" aria-hidden="true" />
						<h2 id="vaccination-details-title" class="form-section-title margin-left-s">Vacinação</h2>
					</div>
					<div class="form-section-body">
						<div class="field-grid">
							<div class="field">
								<label class="input-label" for="validUntil">
									Válido até<span class="required-mark" aria-hidden="true">*</span>
								</label>
								<input
									class="form-control"
									data-input
									id="validUntil"
									name="validUntil"
									type="date"
									required
									value={formValues.validUntil}
									aria-invalid={activeErrors.validUntil ? 'true' : undefined}
									aria-describedby={errorId('validUntil')}
									oninput={() => clearError('validUntil')}
								/>
								{#if activeErrors.validUntil}
									<p class="field-error" id="validUntil-error" role="alert">{activeErrors.validUntil}</p>
								{/if}
							</div>
							<div class="field">
								<label class="input-label" for="veterinarian">
									Veterinário<span class="required-mark" aria-hidden="true">*</span>
								</label>
								<input
									class="form-control"
									data-input
									id="veterinarian"
									name="veterinarian"
									type="text"
									required
									maxlength="250"
									placeholder="ex: Dr. Ana Costa"
									value={formValues.veterinarian}
									aria-invalid={activeErrors.veterinarian ? 'true' : undefined}
									aria-describedby={errorId('veterinarian')}
									oninput={() => clearError('veterinarian')}
								/>
								{#if activeErrors.veterinarian}
									<p class="field-error" id="veterinarian-error" role="alert">
										{activeErrors.veterinarian}
									</p>
								{/if}
							</div>
						</div>

						<div class="field">
							<label class="input-label" for="clinic">Clínica</label>
							<input
								class="form-control"
								data-input
								id="clinic"
								name="clinic"
								type="text"
								maxlength="250"
								placeholder="ex: Clinica Veterinaria Central"
								value={formValues.clinic}
								aria-invalid={activeErrors.clinic ? 'true' : undefined}
								aria-describedby={errorId('clinic')}
								oninput={() => clearError('clinic')}
							/>
							{#if activeErrors.clinic}
								<p class="field-error" id="clinic-error" role="alert">{activeErrors.clinic}</p>
							{/if}
						</div>

						<div class="upload-field">
							<label class="input-label" id="certificate-label" for="certificate">Documento de vacinação *</label>
							<div
								class="upload-box compact"
								class:has-error={!!activeErrors.certificate}
								class:is-dragging={certificateDrag}
								role="group"
								aria-labelledby="certificate-label"
								ondragover={(event) => {
									event.preventDefault();
									certificateDrag = true;
								}}
								ondragleave={() => (certificateDrag = false)}
								ondrop={onCertificateDrop}
							>
								<input
									class="upload-input"
									id="certificate"
									type="file"
									name="certificate"
									accept="application/pdf,image/jpeg,image/png"
									bind:this={certificateInput}
									onchange={onCertificateChange}
								/>
								<span class="upload-icon"><CloudUpload size={24} aria-hidden="true" /></span>
								<span class="upload-title">Arraste e largue o documento aqui, ou clique para procurar</span>
								{#if certificateName}
									<span class="upload-file">{certificateName}</span>
								{/if}
								<span class="upload-hint">PDF, JPG ou PNG · max 5 MB</span>
							</div>
							{#if activeErrors.certificate}
								<p class="field-error" role="alert">{activeErrors.certificate}</p>
							{/if}
						</div>
					</div>
				</section>

				<hr class="separator" />

				<TurnstileWidget
					siteKey={data.turnstileSiteKey}
					bypass={data.turnstileBypass}
					action="AGL-Canideos-Pet"
					{resetKey}
					onReady={(api) => (turnstileApi = api)}
				/>

				{#if activeErrors.turnstile}
					<p class="form-alert" role="alert">{activeErrors.turnstile}</p>
				{/if}

				<div class="submit-wrap">
					<button
						class="btn btn-success"
						type="submit"
						disabled={pending || data.lookupFailed}
						aria-busy={pending}
					>
						{#if pending}
							<span class="btn-spinner" aria-hidden="true"></span>
							<span class="sr-only">A submeter…</span>
						{:else}
							Submeter
						{/if}
					</button>
				</div>
			</form>
		{/if}
	</main>
</div>
