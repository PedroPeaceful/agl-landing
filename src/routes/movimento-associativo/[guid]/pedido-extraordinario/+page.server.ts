import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { isValidGuid, PAGE_ROUTES } from '#lib/server/links.js';
import { toErrorPage } from '#lib/server/errors.js';
import { verifyTurnstile } from '#lib/server/turnstile.js';
import { ADHOC_MESSAGES } from '#lib/pama-adhoc-rules.js';
import { toAdhocInput, validateAdhocSubmission } from '#lib/server/adhoc-validation.js';

const ROUTE = PAGE_ROUTES.PAMA_ADHOCREQUEST;

export const load: PageServerLoad = async ({ params, locals }) => {
	const guid = params.guid.trim().toLowerCase();
	if (!isValidGuid(guid))
		toErrorPage(new Error('Invalid organisation GUID'), { route: ROUTE.token, reason: 'guid' });

	let organizationName: string | null;
	try {
		organizationName = await locals.creatio.getPamaOrganizationName(guid);
	} catch (error) {
		toErrorPage(error, { route: ROUTE.token, step: 'organization' });
	}
	if (!organizationName)
		toErrorPage(new Error('Organisation not resolved by Creatio'), {
			route: ROUTE.token,
			step: 'organization'
		});

	return {
		guid,
		organizationName,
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
		const validation = validateAdhocSubmission(formData);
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
		if (!turnstile.ok) {
			return fail(400, {
				success: false as const,
				values: validation.values,
				errors: { turnstile: ADHOC_MESSAGES.generic }
			});
		}

		try {
			await locals.creatio.createAdhocRequest(toAdhocInput(guid, validation.values));
		} catch (error) {
			toErrorPage(error, { route: ROUTE.token, step: 'create-adhoc-request', guid });
		}

		return {
			success: true as const,
			associationName: validation.values.associationName
		};
	}
};
