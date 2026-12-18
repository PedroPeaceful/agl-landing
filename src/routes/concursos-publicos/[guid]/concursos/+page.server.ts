import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { isValidGuid, PAGE_ROUTES } from '#lib/server/links.js';
import { toErrorPage } from '#lib/server/errors.js';
import { PTP_PAGE_SIZE, parseStartIndex, tenderPageHref } from '#lib/ptp-utils.js';

const ROUTE = PAGE_ROUTES.PTP_TENDERS;

export const load: PageServerLoad = async ({ params, url, locals }) => {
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

	const start = parseStartIndex(url.searchParams.get('start'));
	let result: Awaited<ReturnType<typeof locals.creatio.listTenders>>;
	try {
		result = await locals.creatio.listTenders(guid, start, PTP_PAGE_SIZE);
	} catch (error) {
		toErrorPage(error, { route: ROUTE.token, step: 'tenders', guid });
	}

	const basePath = `/concursos-publicos/${guid}/concursos`;
	if (result.totalCount > 0 && result.items.length === 0 && start > 0) {
		const lastPage = Math.ceil(result.totalCount / PTP_PAGE_SIZE);
		redirect(303, tenderPageHref(basePath, lastPage));
	}

	return {
		guid,
		organizationName,
		items: result.items,
		totalCount: result.totalCount,
		start,
		pageSize: PTP_PAGE_SIZE
	};
};
