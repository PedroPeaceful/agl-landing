import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isValidGuid, PAGE_ROUTES } from '#lib/server/links.js';
import { logError } from '#lib/server/log.js';
import { isValidIsoDate } from '#lib/calendar-utils.js';

const ROUTE = PAGE_ROUTES.PAMA_CALENDARVIEW;

export const GET: RequestHandler = async ({ params, url, locals }) => {
	const guid = params.guid.trim().toLowerCase();
	if (!isValidGuid(guid))
		return json({ error: 'Organização inválida.' }, { status: 400 });

	const start = (url.searchParams.get('start') ?? '').trim();
	const end = (url.searchParams.get('end') ?? '').trim();
	if (!isValidIsoDate(start) || !isValidIsoDate(end) || start > end)
		return json({ error: 'Período inválido.' }, { status: 400 });

	const startTime = Date.parse(`${start}T00:00:00Z`);
	const endTime = Date.parse(`${end}T00:00:00Z`);
	if (endTime - startTime > 62 * 24 * 60 * 60 * 1000)
		return json({ error: 'Período inválido.' }, { status: 400 });

	try {
		const activities = await locals.creatio.listCalendarActivities(guid, start, end);
		return json({ activities });
	} catch (error) {
		logError('calendar.activities_failure', {
			route: ROUTE.token,
			guid,
			start,
			end,
			reason: error instanceof Error ? error.message : String(error)
		});
		return json({ error: 'Não foi possível carregar as atividades.' }, { status: 502 });
	}
};
