import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { isValidGuid, PAGE_ROUTES } from '#lib/server/links.js';
import { toErrorPage } from '#lib/server/errors.js';
import { verifyTurnstile } from '#lib/server/turnstile.js';
import { PAMA_MESSAGES } from '#lib/pama-rules.js';
import {
	toAnnualPlanInput,
	validateAnnualPlanSubmission
} from '#lib/server/pama-validation.js';

const ROUTE = PAGE_ROUTES.PAMA_ACTIVITIES;

function planYearsForNow() {
	const year = new Date().getFullYear();
	return [year, year + 1];
}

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
		planYears: planYearsForNow(),
		turnstileSiteKey: locals.config.turnstileSiteKey,
		turnstileBypass: locals.config.turnstileBypass
	};
};

export const actions: Actions = {
	default: async ({ request, params, locals, getClientAddress }) => {
		const guid = params.guid.trim().toLowerCase();
		if (!isValidGuid(guid))
			toErrorPage(new Error('Invalid organisation GUID'), { route: ROUTE.token, reason: 'guid' });

		const planYears = planYearsForNow();
		const formData = await request.formData();
		const validation = await validateAnnualPlanSubmission(formData, planYears);

		if (!validation.ok) {
			return fail(400, {
				success: false as const,
				errors: validation.errors,
				header: validation.header,
				activities: validation.activities,
				attachmentNames: validation.attachmentNames
			});
		}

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
				errors: { turnstile: PAMA_MESSAGES.generic },
				header: validation.data.header,
				activities: validation.data.activities,
				attachmentNames: validation.data.attachments.map((file) => file.filename)
			});
		}

		let created: Awaited<ReturnType<typeof locals.creatio.createAnnualPlan>>;
		try {
			created = await locals.creatio.createAnnualPlan(
				toAnnualPlanInput(guid, validation.data)
			);
		} catch (error) {
			toErrorPage(error, { route: ROUTE.token, step: 'create-annual-plan', guid });
		}

		for (let index = 0; index < validation.data.attachments.length; index += 1) {
			const file = validation.data.attachments[index];
			try {
				await locals.creatio.uploadAnnualPlanFile({
					planId: created.createdPlan,
					filename: file.filename,
					mimeType: file.mimeType,
					bytes: file.bytes
				});
			} catch (error) {
				toErrorPage(error, {
					route: ROUTE.token,
					step: 'upload-annual-plan-file',
					guid,
					fileIndex: index
				});
			}
		}

		return {
			success: true as const,
			associationName: validation.data.header.associationName
		};
	}
};
