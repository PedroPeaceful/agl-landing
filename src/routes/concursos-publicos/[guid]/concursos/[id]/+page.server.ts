import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { isValidGuid, PAGE_ROUTES } from '#lib/server/links.js';
import { toErrorPage } from '#lib/server/errors.js';
import { verifyTurnstile } from '#lib/server/turnstile.js';
import { isTenderBidOpen } from '#lib/ptp-utils.js';
import { EMPTY_TENDER_BID_VALUES, PTP_BID_MESSAGES } from '#lib/ptp-bid-rules.js';
import { validateTenderBidSubmission } from '#lib/server/ptp-bid-validation.js';

const ROUTE = PAGE_ROUTES.PTP_TENDER;
const TURNSTILE_ACTION = 'AGL-LP-PTP-Tender';

function readParams(params: { guid: string; id: string }) {
	const guid = params.guid.trim().toLowerCase();
	const tenderId = params.id.trim().toLowerCase();
	if (!isValidGuid(guid))
		toErrorPage(new Error('Invalid organisation GUID'), { route: ROUTE.token, reason: 'guid' });
	if (!isValidGuid(tenderId))
		toErrorPage(new Error('Invalid tender identifier'), {
			route: ROUTE.token,
			reason: 'tender-id'
		});
	return { guid, tenderId };
}

async function resolveOrganization(locals: App.Locals, guid: string) {
	let organizationName: string | null;
	try {
		organizationName = await locals.creatio.getPamaOrganizationName(guid);
	} catch (error) {
		toErrorPage(error, { route: ROUTE.token, step: 'organization', guid });
	}
	if (!organizationName)
		toErrorPage(new Error('Organisation not resolved by Creatio'), {
			route: ROUTE.token,
			step: 'organization',
			guid
		});
	return organizationName;
}

async function fetchTender(locals: App.Locals, guid: string, tenderId: string) {
	let tender;
	try {
		tender = await locals.creatio.getTenderDetail(guid, tenderId);
	} catch (error) {
		toErrorPage(error, { route: ROUTE.token, step: 'tender-detail', guid, tenderId });
	}
	if (!tender)
		toErrorPage(new Error('Tender not found for this organisation'), {
			route: ROUTE.token,
			step: 'tender-detail',
			guid,
			tenderId
		});
	return tender;
}

export const load: PageServerLoad = async ({ params, locals }) => {
	const { guid, tenderId } = readParams(params);
	const organizationName = await resolveOrganization(locals, guid);
	const tender = await fetchTender(locals, guid, tenderId);
	const bidOpen = isTenderBidOpen(
		tender.statusId,
		tender.deadline,
		locals.config.ptpPublishedStatusGuid
	);
	return {
		guid,
		tenderId,
		organizationName,
		tender,
		bidOpen,
		turnstileSiteKey: locals.config.turnstileSiteKey,
		turnstileBypass: locals.config.turnstileBypass
	};
};

export const actions: Actions = {
	default: async ({ request, params, locals, getClientAddress }) => {
		const { guid, tenderId } = readParams(params);
		await resolveOrganization(locals, guid);
		const tender = await fetchTender(locals, guid, tenderId);

		// Re-check Published status and deadline on the server before reading or writing anything.
		if (!isTenderBidOpen(tender.statusId, tender.deadline, locals.config.ptpPublishedStatusGuid)) {
			return fail(409, {
				success: false as const,
				values: EMPTY_TENDER_BID_VALUES,
				errors: { form: PTP_BID_MESSAGES.tenderClosed },
				closed: true
			});
		}

		const formData = await request.formData();
		const validation = await validateTenderBidSubmission(formData, tender.requiredDocuments);
		if (!validation.ok) {
			return fail(400, {
				success: false as const,
				values: validation.values,
				errors: validation.errors as Record<string, string>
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
		const turnstile = await verifyTurnstile({
			config: locals.config,
			token,
			remoteIp,
			action: TURNSTILE_ACTION
		});
		if (!turnstile.ok) {
			return fail(400, {
				success: false as const,
				values: validation.data.values,
				errors: { turnstile: PTP_BID_MESSAGES.generic }
			});
		}

		let created: Awaited<ReturnType<typeof locals.creatio.createTenderResponse>>;
		try {
			created = await locals.creatio.createTenderResponse({
				organizationId: guid,
				tenderId: tender.id,
				companyName: validation.data.values.companyName,
				companyVat: validation.data.values.companyVat,
				contactName: validation.data.values.contactName,
				contactEmail: validation.data.values.contactEmail,
				bidPrice: validation.data.bidPrice,
				technicalProposal: validation.data.values.technicalProposal
			});
		} catch (error) {
			toErrorPage(error, {
				route: ROUTE.token,
				step: 'create-tender-response',
				guid,
				tenderId
			});
		}

		for (let index = 0; index < validation.data.files.length; index += 1) {
			const file = validation.data.files[index];
			let uploaded: { fileId: string };
			try {
				uploaded = await locals.creatio.uploadTenderSubmissionFile({
					responseId: created.createdResponseId,
					filename: file.filename,
					mimeType: file.mimeType,
					bytes: file.bytes
				});
			} catch (error) {
				toErrorPage(error, {
					route: ROUTE.token,
					step: 'upload-tender-submission-file',
					guid,
					tenderId,
					fileIndex: index
				});
			}
			if (!uploaded?.fileId)
				toErrorPage(new Error('Tender file upload returned no file identifier'), {
					route: ROUTE.token,
					step: 'upload-tender-submission-file',
					guid,
					tenderId,
					fileIndex: index
				});
			try {
				await locals.creatio.linkTenderSubmissionRequiredFile({
					requiredDocumentId: file.requiredDocument.id,
					fileId: uploaded.fileId
				});
			} catch (error) {
				toErrorPage(error, {
					route: ROUTE.token,
					step: 'link-tender-required-file',
					guid,
					tenderId,
					fileIndex: index
				});
			}
		}

		return {
			success: true as const,
			referenceNumber: tender.referenceNumber
		};
	}
};
