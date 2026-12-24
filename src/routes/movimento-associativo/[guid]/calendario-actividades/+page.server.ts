import type { PageServerLoad } from './$types';
import { isValidGuid, PAGE_ROUTES } from '#lib/server/links.js';
import { toErrorPage } from '#lib/server/errors.js';
import { currentMonthInLisbon, monthWindow } from '#lib/calendar-utils.js';

const ROUTE = PAGE_ROUTES.PAMA_CALENDARVIEW;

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

	const { year, monthIndex } = currentMonthInLisbon();
	const { startDate, endDate } = monthWindow(year, monthIndex);
	const publishedStatusGuids = locals.config.pamaAcceptedStatusGuids;
	let activities: Awaited<ReturnType<typeof locals.creatio.listCalendarActivities>>;
	try {
		activities = await locals.creatio.listCalendarActivities(guid, startDate, endDate);
	} catch (error) {
		toErrorPage(error, { route: ROUTE.token, step: 'calendar-activities' });
	}

	return {
		guid,
		organizationName,
		initialYear: year,
		initialMonth: monthIndex,
		activities,
		publishedStatusGuids
	};
};
