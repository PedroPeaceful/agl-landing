import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { isValidGuid, PAGE_ROUTES } from '#lib/server/links.js';
import { toErrorPage } from '#lib/server/errors.js';
import { logError } from '#lib/server/log.js';
import { verifyTurnstile } from '#lib/server/turnstile.js';
import {
	MESSAGES,
	normalizeWeight,
	validatePetSubmission,
	bytesToBase64
} from '#lib/server/validation.js';

const ROUTE = PAGE_ROUTES.CANIDEOS_PETCREATE;

export const load: PageServerLoad = async ({ params, locals }) => {
	const guid = params.guid.trim().toLowerCase();
	if (!isValidGuid(guid))
		toErrorPage(new Error('Invalid organisation GUID'), { route: ROUTE.token, reason: 'guid' });

	let organizationName: string | null;
	try {
		organizationName = await locals.creatio.getOrganizationName(guid);
	} catch (error) {
		toErrorPage(error, { route: ROUTE.token, step: 'organization' });
	}
	if (!organizationName)
		toErrorPage(new Error('Organisation not resolved by Creatio'), {
			route: ROUTE.token,
			step: 'organization'
		});

	let species: Awaited<ReturnType<typeof locals.creatio.listSpecies>> = [];
	let breeds: Awaited<ReturnType<typeof locals.creatio.listBreeds>> = [];
	let sexes: Awaited<ReturnType<typeof locals.creatio.listSexes>> = [];
	let lookupFailed = false;
	try {
		[species, breeds, sexes] = await Promise.all([
			locals.creatio.listSpecies(),
			locals.creatio.listBreeds(),
			locals.creatio.listSexes()
		]);
	} catch (error) {
		lookupFailed = true;
		logError('pet.lookup_failure', {
			route: ROUTE.token,
			reason: error instanceof Error ? error.message : String(error)
		});
	}

	return {
		guid,
		organizationName,
		species: lookupFailed ? [] : species,
		breeds: lookupFailed ? [] : breeds,
		sexes: lookupFailed ? [] : sexes,
		lookupFailed,
		turnstileSiteKey: locals.config.turnstileSiteKey,
		turnstileBypass: locals.config.turnstileBypass
	};
};

export const actions: Actions = {
	default: async ({ request, params, locals, getClientAddress }) => {
		const guid = params.guid.trim().toLowerCase();
		if (!isValidGuid(guid))
			toErrorPage(new Error('Invalid organisation GUID'), { route: ROUTE.token, reason: 'guid' });

		const formData = await request.formData();
		const validation = await validatePetSubmission(formData);
		if (!validation.ok)
			return fail(400, {
				success: false as const,
				values: validation.values,
				errors: validation.errors
			});

		const tokenValue = formData.get('cf-turnstile-response');
		const token = typeof tokenValue === 'string' ? tokenValue : '';
		let remoteIp: string | null = null;
		try {
			remoteIp = getClientAddress();
		} catch {
			remoteIp = null;
		}
		const turnstile = await verifyTurnstile({ config: locals.config, token, remoteIp });
		if (!turnstile.ok)
			return fail(400, {
				success: false as const,
				values: validation.data.values,
				errors: { turnstile: MESSAGES.generic }
			});

		const { values, photo, certificate } = validation.data;
		let created: Awaited<ReturnType<typeof locals.creatio.createPet>>;
		try {
			created = await locals.creatio.createPet(guid, {
				ownerName: values.ownerName,
				ownerEmail: values.ownerEmail,
				ownerPhone: values.ownerPhone,
				petName: values.petName,
				microchipNumber: values.microchipNumber,
				speciesId: values.speciesId,
				breedId: values.breedId,
				dateOfBirth: values.dateOfBirth,
				sexId: values.sexId,
				colorAndMarkings: values.colorAndMarkings,
				weightKg: normalizeWeight(values.weightKg),
				sterilized: values.sterilized,
				notes: values.notes,
				validUntil: values.validUntil,
				veterinarian: values.veterinarian,
				clinic: values.clinic,
				photo: photo
					? {
							filename: photo.filename,
							mimeType: photo.mimeType,
							base64: bytesToBase64(photo.bytes)
						}
					: null
			});
		} catch (error) {
			toErrorPage(error, { route: ROUTE.token, step: 'create-pet', guid });
		}

		try {
			await locals.creatio.uploadVaccinationFile({
				vaccinationId: created.createdVaccination,
				filename: certificate.filename,
				mimeType: certificate.mimeType,
				bytes: certificate.bytes
			});
		} catch (error) {
			toErrorPage(error, { route: ROUTE.token, step: 'upload-vaccination', guid });
		}

		return {
			success: true as const,
			petName: values.petName
		};
	}
};
